-- ══════════════════════════════════════════════════════════════
--  v85 · Nosotros, con el equipo adentro
--
--  Se corre después de la v82 y se puede repetir.
--  Supabase → SQL Editor → New query → pega todo → Run.
--  No cambia ningún pedido.
--
--   1. «Nosotros» queda siempre disponible para asignarle pedidos.
--   2. Deja en la lista a Álvaro, Michael y Martín, que son los que ya salían
--      en las rutas. Son de los nuestros: salen de nuestra bodega.
--   3. Las rutas donde su nombre se escribió a mano («Alvaro», «ALVARO»…) pasan
--      a ser suyas.
--
--  A quien se quite de la lista en el panel no se le vuelve a agregar: queda
--  desactivado, y este SQL no lo toca.
-- ══════════════════════════════════════════════════════════════

begin;

update repartos set activo = true where propio and activo is distinct from true;

insert into repartos (codigo, encargado, propio, bodega_id, camion)
select replace(gen_random_uuid()::text, '-', ''), e.nombre, false, null, e.camion
  from (values ('Álvaro', 'camion-1'), ('Michael', 'camion-2'), ('Martín', 'camion-2')) as e(nombre, camion)
 where not exists (select 1 from repartos r where nombre_simple(r.encargado) = nombre_simple(e.nombre));

update bod_rutas b set chofer_id = r.id
  from repartos r
 where b.chofer_id is null and not r.propio and r.activo and r.bodega_id is null
   and nombre_simple(b.chofer) = nombre_simple(r.encargado);

commit;

-- ── Revisión ─────────────────────────────────────────────────
select case when r.propio then '1 · Nosotros' when r.bodega_id is null then '2 · Alguien de nosotros' else '3 · Con su propia bodega' end as grupo,
       r.encargado as nombre,
       concat_ws(' · ', case r.camion when 'camion-1' then 'Camión 1' when 'camion-2' then 'Camión 2' end, b.nombre,
         case when not r.activo then 'desactivado' end,
         (select count(*) from bod_rutas x where x.chofer_id = r.id) || ' rutas') as detalle
  from repartos r left join bod_bodegas b on b.id = r.bodega_id
 order by 1, 2;
