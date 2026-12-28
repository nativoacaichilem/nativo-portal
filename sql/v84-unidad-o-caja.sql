-- ══════════════════════════════════════════════════════════════
--  v84 · Comprar por unidad o por caja en un link
--
--  Se corre después de la v83 y se puede repetir.
--  Supabase → SQL Editor → New query → pega todo → Run.
--  No cambia ningún pedido.
--
--   1. `portal_links.por_unidad`: en ese link de compra, lo que viene en caja
--      se puede pedir por unidad o por caja. Queda encendido solo en el de
--      Jessie.
--   2. Las barras y los alfajores pasan a llevarse en unidades, como el
--      Scoopable o el Açaí Puro. Hasta hoy «1» era la caja completa, y una
--      barra suelta habría descontado una caja entera.
--      La cantidad de cajas de cada bodega queda igual: si algo no cuadra,
--      no se guarda nada.
-- ══════════════════════════════════════════════════════════════

begin;

-- ── 1. El interruptor del link ───────────────────────────────
-- Se enciende una sola vez, al crear la columna: si después se apaga en el
-- panel, volver a correr esto no lo enciende.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'portal_links' and column_name = 'por_unidad') then
    alter table portal_links add column por_unidad boolean not null default false;
    update portal_links l set por_unidad = true
      from repartos r where r.id = l.reparto_id and r.maneja_stock;
  end if;
end $$;
comment on column portal_links.por_unidad is 'v84 · en este link, lo que viene en caja se puede pedir por unidad o por caja.';

-- ── 2. Barras y alfajores, en unidades ───────────────────────
-- Solo los que dicen «– Caja xN» en el nombre y siguen con 1 por caja. Lo
-- anotado hasta hoy eran cajas, también lo que quedó como «unidad» en un
-- conteo: se marca como caja antes de decir cuántas unidades trae cada una.
do $$
declare
  malas integer; t text;
begin
  create temp table _barras on commit drop as
    select p.id, (regexp_match(p.nombre, 'Caja x(\d+)\s*$'))[1]::integer as n
      from bod_productos p
     where p.unidades_caja = 1 and p.nombre ~ 'Caja x\d+\s*$'
       and (regexp_match(p.nombre, 'Caja x(\d+)\s*$'))[1]::integer between 2 and 1000;
  if not exists (select 1 from _barras) then return; end if;
  -- Nadie anota un movimiento de estos productos mientras se convierte.
  perform 1 from bod_productos where id in (select id from _barras) for update;
  lock table bod_movimientos in share row exclusive mode;

  create temp table _cajas on commit drop as
    select s.bodega_id, s.producto_id, s.saldo as cajas from bod_saldos s where s.producto_id in (select id from _barras);

  foreach t in array array['bod_movimientos', 'bod_propuestas', 'pedido_lineas', 'com_solicitudes', 'prod_lotes'] loop
    if to_regclass('public.' || t) is not null then
      execute format('update %I set medida = ''caja'' where medida = ''unidad'' and producto_id in (select id from _barras)', t);
    end if;
  end loop;
  -- El costo es por unidad: el de la caja se reparte.
  update bod_productos p
     set unidades_caja = b.n, unidad = 'un',
         costo = case when p.costo is null then null else round(p.costo / b.n, 2) end
    from _barras b where b.id = p.id;

  select count(*) into malas
    from _cajas c join _barras b on b.id = c.producto_id
    join bod_saldos s on s.bodega_id = c.bodega_id and s.producto_id = c.producto_id
   where abs(s.saldo - c.cajas * b.n) > 0.001;
  if malas > 0 then raise exception 'Hay % saldos de barras que no cuadran. No se cambió nada.', malas; end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- ── Revisión ─────────────────────────────────────────────────
select 'Unidad o caja en el link' as que, l.nombre, case when l.por_unidad then 'SÍ' else 'no' end as detalle from portal_links l
union all
select 'Viene en caja', p.nombre, p.unidades_caja || ' por caja' ||
       coalesce(' · ' || (select string_agg(b.nombre || ': ' || trim_scale(round(s.saldo / p.unidades_caja, 2)) || ' cajas', ', ' order by b.nombre)
                            from bod_saldos s join bod_bodegas b on b.id = s.bodega_id
                           where s.producto_id = p.id and s.saldo <> 0), '')
  from bod_productos p where p.nombre ~ 'Caja x\d+\s*$'
order by 1, 2;
