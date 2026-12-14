-- ══════════════════════════════════════════════════════════════
--  v78b · Nombres oficiales de Bsale en bodega
--
--  CORRER SOLO DESPUÉS de publicar las pantallas de la v78 y verificar que
--  el descuento al marcar Entregado funciona. Con las pantallas antiguas,
--  renombrar bodega rompe el descuento (fue lo que pasó al probar).
--
--  Antes: Bodegas y productos › Respaldo › Descargar respaldo.
--  Supabase → SQL Editor → New query → pega todo → Run.
--
--  Qué hace:
--   0. Guarda en bod_config (respaldo_v78b_nombres) el nombre que tenía
--      cada producto, por si hay que volver atrás.
--   1. Renombra 59 productos de bodega al nombre oficial. Solo si el
--      producto tiene el SKU esperado (o, en los 4 vasos sin SKU, el nombre
--      esperado): si alguien lo cambió entremedio, no se toca.
--   2. Renombra los 4 productos creados desde el panel (productos_extra).
--
--  No toca el historial: los movimientos y los saldos van por id, no por
--  nombre. No toca #489 «Balde Acai 40%  Blue Monkey.», #222 «Producto de
--  pruebas» ni los inactivos.
-- ══════════════════════════════════════════════════════════════

begin;

create temp table v78b_nombres (id bigint, sku text, antes text, despues text) on commit drop;
insert into v78b_nombres (id, sku, antes, despues) values
  (4, '753182613574', 'Balde Açaí Nativo', 'Balde Açaí Nativo 3,6 L'),
  (5, '77185192252870', 'Balde Pitaya Blue Monkey', 'Balde Pitaya Blue Monkey 3,6 L'),
  (214, '78889174255406', 'Balde Pitaya Zero Blue Monkey', 'Balde Pitaya Zero Blue Monkey 5 L'),
  (221, '79267383929831', 'Pulpa Açaí Blue Monkey', 'Pulpa Açaí Blue Monkey 60x100 g (6 kg)'),
  (220, '79267375140470', 'Pulpa Pitaya Blue Monkey', 'Pulpa Pitaya Blue Monkey 60x100 g (6 kg)'),
  (6, '77185184848623', 'Balde Açaí Blue Monkey', 'Balde Açaí Blue Monkey 3,6 L'),
  (215, '78889170602440', 'Balde Açaí Zero Blue Monkey', 'Balde Açaí Zero Blue Monkey 5 L'),
  (7, '77187895687359', 'Balde Pistacho Soft Blue Monkey', 'Balde Pistacho Soft Blue Monkey 5 L'),
  (218, '79192310078930', 'Balde Mango Soft Blue Monkey', 'Balde Mango Soft Blue Monkey 5 L'),
  (219, '79379831276254', 'Balde Maracuyá Soft Blue Monkey', 'Balde Maracuyá Soft Blue Monkey 5 L'),
  (8, '77859363243058', 'Balde Açaí Riva', 'Balde Açaí Riva 3,6 L'),
  (9, '77271366374927', 'Balde Yoghurt Griego Soft Blue Monkey', 'Balde Yoghurt Griego Soft Blue Monkey 5 L'),
  (487, '78611745890964', 'Balde Açaí Blue Monkey – Cencosud', 'Balde Açaí Blue Monkey 3,6 L – Cencosud'),
  (488, 'BM-BAL-ACC-5', 'Balde Açaí Concentrado Blue Monkey', 'Balde Açaí Concentrado Blue Monkey 5 L'),
  (223, 'BM-BAL-ACA-5-CL', 'Balde Acai 40% Blue Monkey', 'Balde Açaí Blue Monkey 5 L Chile'),
  (490, '79434036764170', 'Balde Acai Blue Monkey.', 'Balde Açaí Blue Monkey 5 L'),
  (10, '75318261300', 'Scoopable Açaí Nativo', 'Scoopable Açaí Nativo 500 ml'),
  (11, '753182613500', 'Açaí Fused Nativo', 'Açaí Fused Nativo 4x100 g'),
  (12, '73318016222811', 'Açaí Puro Nativo', 'Açaí Puro Nativo 4x100 g'),
  (13, '76183445494648', 'Cacao Nibs', 'Cacao Nibs 100 g'),
  (14, '76962404243857', 'Castañas de Cajú', 'Castañas de Cajú 2 kg'),
  (15, '76962408964632', 'Avellana Europea Tostada', 'Avellana Europea Tostada 2 kg'),
  (16, '76962412999364', 'Nueces Cuarto', 'Nueces Cuarto 2 kg'),
  (17, '1769611391867', 'Almendra Laminada', 'Almendra Laminada 2 kg'),
  (18, '76183445575191', 'Oreo Molidas', 'Oreo Molidas 4 kg'),
  (19, '76962416669959', 'Avena Integral', 'Avena Integral 2 kg'),
  (20, '76962419282784', 'Chía', 'Chía 2 kg'),
  (21, '76962422322411', 'Coco Laminado', 'Coco Laminado 2 kg'),
  (22, '76962425081499', 'Coco Rallado', 'Coco Rallado 2 kg'),
  (23, '76183445557867', 'Colágeno Hidrolizado Puro', 'Colágeno Hidrolizado Puro 1 kg'),
  (24, '76183445558844', 'Proteína Vegana de Arveja', 'Proteína Vegana de Arveja 1 kg'),
  (25, '76183445570717', 'Proteína Normal sin Sabor', 'Proteína Normal sin Sabor 660 g'),
  (26, '77032158117140', 'Chips de Chocolate 60%', 'Chips de Chocolate 60% 250 g'),
  (27, '76962428107550', 'Maní', 'Maní 2 kg'),
  (28, '76962132255976', 'Paçoquita', 'Paçoquita 100 un'),
  (29, '76183445614907', 'Leche Nido Entera', 'Leche Nido Entera 1,1 kg'),
  (30, '76962167595721', 'Mantequilla de Almendra', 'Mantequilla de Almendra 1 kg'),
  (31, '76183445513201', 'Mantequilla de Maní', 'Mantequilla de Maní 1 kg'),
  (32, '76962172751049', 'Mantequilla de Pistacho', 'Mantequilla de Pistacho 1 kg'),
  (33, '76183445529932', 'Nutella', 'Nutella 3 kg'),
  (34, '76183445533349', 'Miel', 'Miel 1 kg'),
  (35, '76183445611368', 'Leche Condensada', 'Leche Condensada 6 kg'),
  (36, '77401205626659', 'Salsa Oreo Zero', 'Salsa Oreo Zero 3 kg'),
  (37, '77223177751343', 'Crumble Clásico', 'Crumble Clásico 3,5 kg'),
  (38, '76183445578692', 'Granola Avena Miel', 'Granola Avena Miel 2 kg'),
  (39, '76183445586508', 'Granola Cacao Dulce', 'Granola Cacao Dulce 2 kg'),
  (40, '77223105198511', 'Granola Zero', 'Granola Zero 1 kg'),
  (41, '77223238555743', 'Té Matcha', 'Té Matcha 1 kg'),
  (69, '77997756318717', 'Cuchara Plástica Té/Café', 'Cuchara Plástica Té/Café 100 un'),
  (72, '78371548535068', 'Barra Cereal Almendra (1 caja)', 'Cereal Almendra Barra 45 gr – Caja x16'),
  (73, '78371575855156', 'Barra Cereal Arándano (1 caja)', 'Cereal Arándano Barra 45 gr – Caja x16'),
  (74, '78371585954544', 'Barra Cereal Chocolate (1 caja)', 'Cereal Chocolate Barra 45 gr – Caja x16'),
  (75, '78371641606237', 'Barra Strong Chocolate (1 caja)', 'Strong Chocolate Barra 40 gr – Caja x12'),
  (76, '78371652815595', 'Barra Strong Clasica (1 caja)', 'Strong Clasica Barra 40 gr – Caja x12'),
  (77, '78371780664333', 'Barra Best Caramelo (1 caja)', 'Best Caramelo Barra 60 gr – Caja x10'),
  (78, '78371793356015', 'Barra Best Frutos Rojos (1 caja)', 'Best Frutos Rojos Barra 60 gr – Caja x10'),
  (79, '78371666038364', 'Alfajor Granola Blanco (1 caja)', 'Granola Blanco Alfajor 60 gr – Caja x8'),
  (80, '78371745510492', 'Alfajor Raw Blanco (1 caja)', 'Raw Blanco Alfajor 80 gr – Caja x8'),
  (81, '78371768406432', 'Alfajor Raw Negro (1 caja)', 'Raw Negro Alfajor 80 gr – Caja x8');

-- ── 0. Respaldo de los nombres ───────────────────────────────
insert into bod_config (clave, valor, quien)
select 'respaldo_v78b_nombres',
       (select jsonb_object_agg(p.id::text, p.nombre) from bod_productos p where p.id in (select id from v78b_nombres))::text,
       'SQL v78b · nombres antes de renombrar'
where not exists (select 1 from bod_config where clave = 'respaldo_v78b_nombres');

-- ── 1. Renombrar en bodega ───────────────────────────────────
update bod_productos p
set nombre = n.despues
from v78b_nombres n
where p.id = n.id
  and p.nombre is distinct from n.despues
  and ((n.sku is not null and p.sku = n.sku) or (n.sku is null and p.nombre = n.antes));

-- ── 2. Los productos creados desde el panel ──────────────────
update bod_config
set valor = (
      select coalesce(jsonb_agg(case
        when e ? 'n' then jsonb_set(e, '{n}', to_jsonb(case e->>'n'
      when 'Acai Blue Monkey CENCOSUD' then 'Balde Açaí Blue Monkey 3,6 L – Cencosud'
      when 'Balde Acai Concentrado Blue Monkey' then 'Balde Açaí Concentrado Blue Monkey 5 L'
      when 'Balde Acai 40% Blue Monkey' then 'Balde Açaí Blue Monkey 5 L Chile'
      when 'Balde Acai Blue Monkey.' then 'Balde Açaí Blue Monkey 5 L'
          else e->>'n' end))
        else e end), '[]'::jsonb)
      from jsonb_array_elements(valor::jsonb) e)::text,
    quien = 'SQL v78b · nombres oficiales'
where clave = 'productos_extra';

-- ── Revisión ─────────────────────────────────────────────────
select 'Productos con el nombre oficial' as revision,
       (select count(*) from v78b_nombres n join bod_productos p on p.id = n.id and p.nombre = n.despues)::text || ' de 59' as resultado,
       case when (select count(*) from v78b_nombres n join bod_productos p on p.id = n.id and p.nombre = n.despues) = 59 then 'OK' else 'REVISAR' end as estado
union all
select 'Los que no se renombraron (nombre o SKU cambiado entremedio)',
       coalesce((select string_agg(n.id::text || ' «' || p.nombre || '»', ', ')
                 from v78b_nombres n join bod_productos p on p.id = n.id where p.nombre <> n.despues), 'ninguno'),
       case when exists (select 1 from v78b_nombres n join bod_productos p on p.id = n.id where p.nombre <> n.despues) then 'REVISAR' else 'OK' end
union all
select 'Productos creados desde el panel',
       (select string_agg(e->>'n', ' · ')
          from jsonb_array_elements((select valor::jsonb from bod_config where clave = 'productos_extra')) e),
       'mirar';

commit;
