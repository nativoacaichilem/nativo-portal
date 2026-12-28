-- ══════════════════════════════════════════════════════════════
--  v82 · Choferes
--
--  Se corre después de la v81 y se puede repetir.
--  Supabase → SQL Editor → New query → pega todo → Run.
--  No cambia ningún pedido.
--
--  Hasta ahora «quién lo lleva» estaba en dos partes: el nombre escrito a
--  mano en la ruta de cada camión («Alvaro», «ALVARO», «Álvaro»…) y las
--  personas de Repartos. Desde acá es una sola lista, `repartos`.
--
--   1. `repartos.camion`: en qué camión sale normalmente. Vacío: en su
--      propio vehículo.
--   2. `bod_rutas.chofer_id`: qué chofer de la lista lleva esa ruta. El
--      nombre escrito se conserva, porque es lo que ve bodega.
--   3. Una regla que los mantiene iguales: si alguien cambia el nombre a mano,
--      la ruta pasa a ser del chofer que se llama así (sin importar tildes ni
--      mayúsculas), o de ninguno.
-- ══════════════════════════════════════════════════════════════

begin;

alter table repartos add column if not exists camion text;
comment on column repartos.camion is 'v82 · camión en que sale normalmente. Vacío: su propio vehículo.';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'repartos_camion_valido') then
    alter table repartos add constraint repartos_camion_valido check (camion is null or camion in ('camion-1', 'camion-2'));
  end if;
end $$;

alter table bod_rutas add column if not exists chofer_id bigint;
comment on column bod_rutas.chofer_id is 'v82 · el chofer de esta ruta (repartos.id). El nombre queda además en `chofer`.';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bod_rutas_chofer_id_fkey') then
    alter table bod_rutas add constraint bod_rutas_chofer_id_fkey
      foreign key (chofer_id) references repartos(id) on delete set null;
  end if;
end $$;
create index if not exists bod_rutas_chofer_idx on bod_rutas (chofer_id, fecha) where chofer_id is not null;

-- El nombre sin mayúsculas, tildes ni espacios de más: «ALVARO » = «Álvaro».
create or replace function nombre_simple(t text)
returns text language sql immutable as $$
  select regexp_replace(translate(lower(btrim(coalesce(t, ''))), 'áéíóúüñ', 'aeiouun'), '\s+', ' ', 'g');
$$;

create or replace function ruta_chofer_al_dia()
returns trigger language plpgsql set search_path = public as $$
begin
  if nombre_simple(new.chofer) = '' then
    new.chofer_id := null;
  elsif (tg_op = 'INSERT' and new.chofer_id is null)
     or (tg_op = 'UPDATE' and nombre_simple(new.chofer) <> nombre_simple(old.chofer)
         and new.chofer_id is not distinct from old.chofer_id) then
    select r.id into new.chofer_id from repartos r
     where r.activo and not r.propio and nombre_simple(r.encargado) = nombre_simple(new.chofer)
     order by r.id limit 1;
  end if;
  return new;
end $$;
drop trigger if exists bod_rutas_chofer_al_dia on bod_rutas;
create trigger bod_rutas_chofer_al_dia before insert or update of chofer, chofer_id on bod_rutas
  for each row execute function ruta_chofer_al_dia();

commit;

notify pgrst, 'reload schema';

-- ── Revisión ─────────────────────────────────────────────────
select 'Quién lleva pedidos' as que, encargado as nombre,
       coalesce(case camion when 'camion-1' then 'Camión 1' when 'camion-2' then 'Camión 2' end, 'su vehículo') as sale_en
  from repartos where not propio and activo
union all
select 'Rutas desde ayer con chofer de la lista', count(*) filter (where chofer_id is not null)::text, 'de ' || count(*)::text
  from bod_rutas where fecha >= current_date - 1
order by 1, 2;
