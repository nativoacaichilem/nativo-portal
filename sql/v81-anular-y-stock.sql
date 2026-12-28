-- ══════════════════════════════════════════════════════════════
--  v81 · Anular pedidos con su razón, y el stock que se mueve solo
--
--  Se corre después de la v80 y se puede repetir.
--  Supabase → SQL Editor → New query → pega todo → Run.
--  No cambia ningún pedido ni ningún saldo.
--
--   1. `pedidos`: columnas para guardar por qué, quién y cuándo se anuló, y
--      el número de la nota de crédito. La base no deja anular sin razón.
--   2. Tres funciones que mueven el stock de un pedido, cada una en una sola
--      operación:
--        pedido_stock_salir   descuenta, si no estaba descontado
--        pedido_stock_volver  devuelve lo que salió, con la misma «reversa»
--                             del botón Revertir de Bodega › Movimientos
--        pedido_anular        devuelve el stock y anula, o ninguna de las dos
--      Trabajan con el pedido tomado: si dos personas lo marcan a la vez, se
--      descuenta una sola vez.
--   3. Un pedido anulado no vuelve al flujo por accidente (por ejemplo,
--      desde una página que quedó abierta): hay que reactivarlo.
--   4. Las reversas hechas a mano en Bodega quedan unidas a su pedido. Solo
--      se completa ese dato: las cantidades no se tocan.
-- ══════════════════════════════════════════════════════════════

begin;

-- ── 1. Por qué se anuló ──────────────────────────────────────
alter table pedidos add column if not exists anulado_en      timestamptz;
alter table pedidos add column if not exists anulado_por     text;
alter table pedidos add column if not exists anulado_razon   text;
alter table pedidos add column if not exists anulado_detalle text;
alter table pedidos add column if not exists anulado_desde   text;
alter table pedidos add column if not exists nota_credito    text;
comment on column pedidos.anulado_razon is 'v81 · por qué se anuló. Obligatoria cuando estado = anulado.';
comment on column pedidos.anulado_desde is 'v81 · en qué estado estaba al anularlo.';
comment on column pedidos.nota_credito  is 'v81 · N° de la nota de crédito, si el pedido anulado tenía factura.';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pedidos_anulado_con_razon') then
    alter table pedidos add constraint pedidos_anulado_con_razon
      check (estado is distinct from 'anulado' or (coalesce(btrim(anulado_razon), '') <> '' and anulado_en is not null));
  end if;
end $$;
create index if not exists pedidos_anulado_idx on pedidos (anulado_en desc) where estado = 'anulado';

-- ── 4. Las reversas a mano, unidas a su pedido ───────────────
update bod_movimientos r
   set pedido_id = m.pedido_id
  from bod_movimientos m
 where r.revierte_a = m.id and r.pedido_id is null and m.pedido_id is not null;

-- ── 2. El stock de un pedido ─────────────────────────────────
-- Los movimientos de un pedido que siguen valiendo. Uno revertido no vale; si
-- alguien revirtió también la reversa, vale de nuevo (nivel par).
create or replace function pedido_stock_vigente(p_id bigint)
returns setof bod_movimientos
language sql stable set search_path = public as $$
  with recursive cadena(id, nivel) as (
    select id, 0 from bod_movimientos where pedido_id = p_id and revierte_a is null
    union all
    select r.id, c.nivel + 1 from bod_movimientos r join cadena c on r.revierte_a = c.id
  )
  select m.* from bod_movimientos m join cadena c on c.id = m.id
   where c.nivel % 2 = 0 and not exists (select 1 from bod_movimientos r where r.revierte_a = m.id);
$$;

-- ¿Hay producto de este pedido fuera de la bodega?
create or replace function pedido_stock_fuera(p_id bigint)
returns boolean
language sql stable set search_path = public as $$
  select exists (select 1 from pedido_stock_vigente(p_id) v where v.tipo = 'traslado')
      or exists (select 1 from pedido_stock_vigente(p_id) v
                  where v.tipo in ('entrada', 'salida')
                  group by v.bodega_id, v.producto_id, v.medida
                 having sum(case v.tipo when 'salida' then v.cantidad else -v.cantidad end) > 0.0001);
$$;

-- Descuenta un pedido. `p_filas` son las salidas ya armadas por el Worker.
-- Devuelve cuántos movimientos anotó: 0 si ya estaba descontado.
create or replace function pedido_stock_salir(p_id bigint, p_filas jsonb)
returns integer
language plpgsql set search_path = public as $$
declare e text; n integer;
begin
  select coalesce(estado, 'pendiente') into e from pedidos where id = p_id for update;
  if not found then raise exception 'Ese pedido ya no existe.'; end if;
  if e not in ('en-ruta', 'entregado', 'entregado-sin-facturar') then return 0; end if;
  if pedido_stock_fuera(p_id) then return 0; end if;
  insert into bod_movimientos (fecha, tipo, producto_id, bodega_id, cantidad, medida, motivo_id, doc, nota, usuario, pedido_id)
  select f.fecha, 'salida', f.producto_id, f.bodega_id, f.cantidad, f.medida, f.motivo_id, f.doc, f.nota, f.usuario, p_id
    from jsonb_to_recordset(p_filas) as f(fecha date, producto_id bigint, bodega_id bigint, cantidad numeric,
                                          medida text, motivo_id bigint, doc text, nota text, usuario text);
  get diagnostics n = row_count;
  return n;
end $$;

-- Devuelve a la bodega lo que salió por un pedido: anota la reversa de cada
-- movimiento vigente. Los originales no se borran. Devuelve cuántos anotó.
create or replace function pedido_stock_volver(p_id bigint, p_nota text, p_quien text)
returns integer
language plpgsql set search_path = public as $$
declare n integer;
begin
  perform 1 from pedidos where id = p_id for update;
  if not found then raise exception 'Ese pedido ya no existe.'; end if;
  if not pedido_stock_fuera(p_id) then return 0; end if;
  insert into bod_movimientos (fecha, tipo, producto_id, bodega_id, bodega_destino_id, cantidad, medida,
                               motivo_id, doc, nota, usuario, pedido_id, revierte_a)
  select (now() at time zone 'America/Santiago')::date,
         case v.tipo when 'salida' then 'entrada' when 'entrada' then 'salida' else v.tipo end,
         v.producto_id,
         case v.tipo when 'traslado' then v.bodega_destino_id else v.bodega_id end,
         case v.tipo when 'traslado' then v.bodega_id end,
         v.cantidad, v.medida, v.motivo_id, v.doc,
         left('Reverso: ' || coalesce(nullif(btrim(p_nota), ''), 'pedido #' || p_id), 400),
         coalesce(nullif(btrim(p_quien), ''), 'panel'), p_id, v.id
    from pedido_stock_vigente(p_id) v
   where v.tipo in ('entrada', 'salida', 'traslado')
   order by v.id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Anula un pedido: devuelve el stock y guarda la razón, todo o nada.
-- Devuelve cuántos movimientos de bodega revirtió.
create or replace function pedido_anular(p_id bigint, p_razon text, p_detalle text, p_quien text, p_nota_credito text)
returns integer
language plpgsql set search_path = public as $$
declare e text; f text; n integer; r text := btrim(coalesce(p_razon, ''));
begin
  if r = '' then raise exception 'Falta la razón de la anulación.'; end if;
  select coalesce(estado, 'pendiente'), nullif(btrim(folio), '') into e, f from pedidos where id = p_id for update;
  if not found then raise exception 'Ese pedido ya no existe.'; end if;
  if e = 'anulado' then raise exception 'Este pedido ya estaba anulado. Recarga la página.'; end if;
  n := pedido_stock_volver(p_id, 'pedido #' || p_id || coalesce(' · ' || f, '') || ' anulado · ' || r, p_quien);
  -- El retiro de un lote anulado deja al lote sin viaje, igual que al borrarlo.
  update prod_lotes set pedido_id = null where pedido_id = p_id;
  update pedidos set
    estado = 'anulado', anulado_desde = e, anulado_en = now(),
    anulado_por = coalesce(nullif(btrim(p_quien), ''), 'panel'),
    anulado_razon = r, anulado_detalle = nullif(btrim(coalesce(p_detalle, '')), ''),
    nota_credito = nullif(btrim(coalesce(p_nota_credito, '')), ''),
    -- Sale del camión y de Devueltos: ya no hay nada que hacer con él.
    ruta_id = null, carga = null, cargado_en = null,
    devuelto_tipo = null, devuelto_motivo = null, devuelto_en = null
  where id = p_id;
  return n;
end $$;

-- ── 3. Lo anulado no vuelve por accidente ────────────────────
create or replace function pedido_cuidar_anulado()
returns trigger language plpgsql as $$
begin
  if old.estado = 'anulado' and new.estado is distinct from 'anulado' and new.anulado_en is not null then
    raise exception 'Este pedido está anulado. Recarga la página; para retomarlo, reactívalo en la pestaña Anulados.';
  end if;
  return new;
end $$;
drop trigger if exists pedidos_cuidar_anulado on pedidos;
create trigger pedidos_cuidar_anulado before update of estado on pedidos
  for each row execute function pedido_cuidar_anulado();

-- Las funciones corren con los permisos de quien las llama (no saltan los de
-- las tablas). Las usa solo el Worker.
revoke execute on function pedido_stock_salir(bigint, jsonb)                from public;
revoke execute on function pedido_stock_volver(bigint, text, text)          from public;
revoke execute on function pedido_anular(bigint, text, text, text, text)    from public;
grant  execute on function pedido_stock_salir(bigint, jsonb)                to anon, authenticated, service_role;
grant  execute on function pedido_stock_volver(bigint, text, text)          to anon, authenticated, service_role;
grant  execute on function pedido_anular(bigint, text, text, text, text)    to anon, authenticated, service_role;

commit;

notify pgrst, 'reload schema';

-- ── Revisión ─────────────────────────────────────────────────
select 'Pedidos anulados' as que, count(*)::text as cuantos from pedidos where estado = 'anulado'
union all
select 'En ruta sin descontar bodega', count(*)::text from pedidos
 where estado = 'en-ruta' and coalesce(tipo, 'venta') not in ('tarea', 'traslado') and not pedido_stock_fuera(id)
union all
select 'Funciones instaladas', count(*)::text from pg_proc
 where proname in ('pedido_stock_vigente', 'pedido_stock_fuera', 'pedido_stock_salir', 'pedido_stock_volver', 'pedido_anular', 'pedido_cuidar_anulado');
