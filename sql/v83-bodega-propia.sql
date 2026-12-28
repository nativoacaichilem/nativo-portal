-- ══════════════════════════════════════════════════════════════
--  v83 · Quien reparte maneja el stock de su bodega, y lo que se pide en su
--  link queda a su nombre
--
--  Se corre después de la v82 y se puede repetir.
--  Supabase → SQL Editor → New query → pega todo → Run.
--  No cambia ningún pedido ni ningún saldo.
--
--   1. `repartos.maneja_stock`: desde su link ve su bodega, toma inventario y
--      fija sus alertas. Queda encendido solo para Jessie.
--      `repartos.inventario_en`: cuándo tomó el último inventario.
--   2. `portal_links.stock_visible`: en ese link de compra el cliente ve
--      cuánto queda. Queda encendido solo en el de Jessie.
--      `portal_links.reparto_id`: quién entrega lo que entra por ese link. El
--      pedido llega ya asignado a esa persona. Cada link de hoy queda con
--      quien tiene la misma bodega (el de Jessie, Jessie; el de Gabriela,
--      Gabriela). Los pedidos que ya entraron no cambian.
--   3. Dos funciones, las usa solo el Worker:
--        reparto_inventario  guarda un conteo completo, o nada. Queda en
--                            Bodega › Conteos como cualquier otro.
--        reparto_alertas     pone, cambia o quita mínimos de su bodega. Son
--                            los mismos de Bodega › Mínimos.
-- ══════════════════════════════════════════════════════════════

begin;

-- ── 1 y 2. Los interruptores ─────────────────────────────────
-- Jessie se enciende una sola vez, al crear la columna: si después se apaga
-- en el panel, volver a correr esto no la enciende.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'repartos' and column_name = 'maneja_stock') then
    alter table repartos add column maneja_stock boolean not null default false;
    update repartos set maneja_stock = true
     where not propio and bodega_id is not null and lower(btrim(encargado)) like 'jessi%';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'portal_links' and column_name = 'stock_visible') then
    alter table portal_links add column stock_visible boolean not null default false;
    update portal_links set stock_visible = true
     where bodega_id in (select bodega_id from repartos where maneja_stock);
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'portal_links' and column_name = 'reparto_id') then
    alter table portal_links add column reparto_id bigint references repartos(id) on delete set null;
    update portal_links l set reparto_id = r.id
      from repartos r
     where not r.propio and r.activo and r.bodega_id = l.bodega_id
       and 1 = (select count(*) from repartos x where not x.propio and x.activo and x.bodega_id = l.bodega_id);
  end if;
end $$;
alter table repartos add column if not exists inventario_en timestamptz;
comment on column repartos.maneja_stock      is 'v83 · ve y cuenta su bodega (bodega_id) y fija sus alertas desde su link.';
comment on column repartos.inventario_en     is 'v83 · cuándo tomó su último inventario.';
comment on column portal_links.reparto_id    is 'v83 · a quién se le asigna lo que entra por este link. Vacío: lo elige la oficina.';
comment on column portal_links.stock_visible is 'v83 · el cliente ve cuánto queda en la bodega de este link.';

-- ── 3. Tomar inventario ──────────────────────────────────────
-- `p_lineas`: [{ id, contado, visto }], en unidades. `visto` es el saldo que
-- mostraba la pantalla al contar ese producto. Si cambió entremedio (salió un
-- pedido, llegó mercadería), no se guarda nada y se devuelve cuáles hay que
-- contar de nuevo: guardar ese conteo borraría el movimiento.
create or replace function reparto_inventario(p_reparto bigint, p_lineas jsonb, p_quien text)
returns jsonb
language plpgsql set search_path = public as $$
declare
  r record; n integer; total integer; movidos jsonb;
  ahora timestamp := now() at time zone 'America/Santiago';
begin
  -- Tomar la fila deja en cola un segundo envío del mismo inventario.
  select x.bodega_id, x.maneja_stock, b.nombre into r
    from repartos x left join bod_bodegas b on b.id = x.bodega_id
   where x.id = p_reparto for update of x;
  if not found or not r.maneja_stock or r.bodega_id is null then
    raise exception 'Este link no maneja el stock de una bodega.';
  end if;

  select count(*) into total from jsonb_to_recordset(p_lineas) as l(id bigint);
  if total = 0 then raise exception 'No hay ningún producto contado.'; end if;
  if exists (select 1 from jsonb_to_recordset(p_lineas) as l(id bigint, contado numeric, visto numeric)
               left join bod_productos p on p.id = l.id
              where p.id is null or l.contado is null or l.visto is null or l.contado < 0)
     or total <> (select count(distinct l.id) from jsonb_to_recordset(p_lineas) as l(id bigint)) then
    raise exception 'Hay un producto o una cantidad que no se entiende. Recarga la página y vuelve a contar.';
  end if;

  select jsonb_agg(l.id) into movidos
    from jsonb_to_recordset(p_lineas) as l(id bigint, contado numeric, visto numeric)
    left join bod_saldos s on s.bodega_id = r.bodega_id and s.producto_id = l.id
   where abs(coalesce(s.saldo, 0) - l.visto) > 0.0005;
  if movidos is not null then return jsonb_build_object('ok', false, 'movidos', movidos); end if;

  -- Mismo formato que Bodega › Conteos: así aparece ahí con su antes y después.
  insert into bod_movimientos (fecha, tipo, producto_id, bodega_id, cantidad, medida, doc, nota, usuario)
  select ahora::date, 'ajuste', l.id, r.bodega_id, round(l.contado - l.visto, 3), 'unidad',
         'Inventario ' || coalesce(r.nombre, 'bodega') || ' ' || to_char(ahora, 'DD-MM-YYYY HH24:MI'),
         'antes ' || replace(trim_scale(round(l.visto, 3))::text, '.', ',') ||
         ' → contado ' || replace(trim_scale(round(l.contado, 3))::text, '.', ','),
         coalesce(nullif(btrim(p_quien), ''), 'reparto')
    from jsonb_to_recordset(p_lineas) as l(id bigint, contado numeric, visto numeric)
   where round(l.contado - l.visto, 3) <> 0
   order by l.id;
  get diagnostics n = row_count;
  update repartos set inventario_en = now() where id = p_reparto;
  return jsonb_build_object('ok', true, 'contados', total, 'cambios', n);
end $$;

-- ── 3. Fijar alertas ─────────────────────────────────────────
-- `p_filas`: [{ id, minimo }]. Sin mínimo, o en cero, la alerta se quita. Va
-- en cajas para lo que viene en caja, igual que en Bodega › Mínimos.
-- Devuelve cuántas alertas quedan puestas en la bodega.
create or replace function reparto_alertas(p_reparto bigint, p_filas jsonb)
returns integer
language plpgsql set search_path = public as $$
declare b bigint;
begin
  select bodega_id into b from repartos where id = p_reparto and maneja_stock and bodega_id is not null for update;
  if not found then raise exception 'Este link no maneja el stock de una bodega.'; end if;
  if exists (select 1 from jsonb_to_recordset(p_filas) as f(id bigint, minimo numeric)
               left join bod_productos p on p.id = f.id where p.id is null or f.minimo < 0) then
    raise exception 'Hay un producto o una cantidad que no se entiende. Recarga la página.';
  end if;
  delete from bod_minimos m using jsonb_to_recordset(p_filas) as f(id bigint, minimo numeric)
   where m.bodega_id = b and m.producto_id = f.id and coalesce(f.minimo, 0) = 0;
  insert into bod_minimos (bodega_id, producto_id, minimo)
  select distinct on (f.id) b, f.id, round(f.minimo, 3)
    from jsonb_to_recordset(p_filas) as f(id bigint, minimo numeric) where f.minimo > 0 order by f.id
  on conflict (bodega_id, producto_id) do update set minimo = excluded.minimo;
  return (select count(*) from bod_minimos where bodega_id = b and minimo > 0);
end $$;

revoke execute on function reparto_inventario(bigint, jsonb, text) from public;
revoke execute on function reparto_alertas(bigint, jsonb)          from public;
grant  execute on function reparto_inventario(bigint, jsonb, text) to anon, authenticated, service_role;
grant  execute on function reparto_alertas(bigint, jsonb)          to anon, authenticated, service_role;

commit;

notify pgrst, 'reload schema';

-- ── Revisión ─────────────────────────────────────────────────
select 'Maneja su stock' as que, r.encargado as nombre, coalesce(b.nombre, 'SIN BODEGA') as detalle
  from repartos r left join bod_bodegas b on b.id = r.bodega_id where r.maneja_stock
union all
select 'El cliente ve el stock', l.nombre, coalesce(b.nombre, 'SIN BODEGA')
  from portal_links l left join bod_bodegas b on b.id = l.bodega_id where l.stock_visible
union all
select 'Lo que entra por el link', l.nombre, coalesce('queda asignado a ' || r.encargado, 'lo asigna la oficina')
  from portal_links l left join repartos r on r.id = l.reparto_id
union all
select 'Funciones instaladas', count(*)::text, 'de 2' from pg_proc where proname in ('reparto_inventario', 'reparto_alertas')
order by 1, 2;
