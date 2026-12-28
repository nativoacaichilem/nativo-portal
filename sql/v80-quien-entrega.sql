-- ══════════════════════════════════════════════════════════════
--  v80 · Quién entrega se elige en cada pedido, no por la zona
--
--  SOLO AGREGA. Se corre después de la v79 y se puede repetir.
--  Supabase → SQL Editor → New query → pega todo → Run.
--
--   1. `pedidos.reparto_id`: la persona que lo entrega. Vacío: nosotros.
--      Todos los pedidos que ya existen parten vacíos.
--   2. `portal_links.bodega_id`: qué stock se mira al editar el catálogo de
--      ese link. Parte con la bodega que ya se estaba usando.
--
--  `repartos.zonas` queda guardada, pero ya no se usa.
-- ══════════════════════════════════════════════════════════════

begin;

alter table pedidos add column if not exists reparto_id bigint;
comment on column pedidos.reparto_id is 'v80 · quién lo entrega, elegido a mano por la oficina. Vacío: Nativo.';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pedidos_reparto_id_fkey') then
    alter table pedidos add constraint pedidos_reparto_id_fkey
      foreign key (reparto_id) references repartos(id) on delete set null;
  end if;

  -- Solo la primera vez: después manda lo que se elija en el panel.
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'portal_links' and column_name = 'bodega_id') then
    alter table portal_links add column bodega_id bigint;
    update portal_links l set bodega_id = r.bodega_id
      from repartos r where not r.propio and l.zona <> '' and l.zona = any(r.zonas);
  end if;
end $$;
create index if not exists pedidos_reparto_idx on pedidos (reparto_id, estado) where reparto_id is not null;
comment on column portal_links.bodega_id is 'v80 · bodega cuyo stock se ve como referencia al editar el catálogo. Vacío: la del camión.';

commit;

notify pgrst, 'reload schema';

-- ── Revisión ─────────────────────────────────────────────────
select 'Reparto' as que, r.encargado as nombre,
       case when r.propio then 'todo lo que no tenga a otra persona'
            else (select count(*) from pedidos p where p.reparto_id = r.id)::text || ' pedidos asignados' end as detalle
from repartos r
union all
select 'Link de compra', l.nombre || case when l.atiende <> '' then ' · ' || l.atiende else '' end,
       'stock de referencia: ' || coalesce((select b.nombre from bod_bodegas b where b.id = l.bodega_id), 'bodega del camión')
from portal_links l
order by 1 desc, 2;
