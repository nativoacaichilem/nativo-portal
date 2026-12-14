-- ══════════════════════════════════════════════════════════════
--  v78a · SKU de Bsale en bodega y nombres nuevos del catálogo
--
--  SOLO AGREGA. Las pantallas que están publicadas hoy siguen funcionando
--  igual después de correr esto: no se renombra nada ni se borra nada.
--
--  Antes: Bodegas y productos › Respaldo › Descargar respaldo.
--  Supabase → SQL Editor → New query → pega todo → Run.
--  Al final sale una tabla «revisión»: todas las filas deben decir OK.
--
--  Qué hace:
--   0. Copia de respaldo, dentro de bod_config, de los cuatro ajustes que
--      toca (respaldo_v78_*). El botón Respaldo de bodega no los incluye.
--   1. Columna `sku` en bod_productos: texto libre (acepta letras, guiones
--      y cualquier largo hasta 40), sin las reglas de código de barras, y
--      sin repetirse entre productos. Vacío = sin SKU.
--   2. El SKU de Bsale en cada producto de bodega (84; los 4 vasos PET
--      Blue Monkey quedan sin SKU porque no existen en Bsale).
--   3. El diccionario nombre → SKU (productos_sku) aprende los nombres
--      nuevos y el nombre que hoy tiene cada producto en bodega. Los nombres
--      anteriores se quedan: los pedidos ya guardados los usan.
--   4. Los precios y las marcas agotado/oculto se copian al nombre nuevo.
--      La copia con el nombre anterior se queda hasta verificar.
--
--  Se puede correr más de una vez: no duplica nada.
-- ══════════════════════════════════════════════════════════════

begin;

-- ── 0. Respaldo de los ajustes ───────────────────────────────
insert into bod_config (clave, valor, quien)
select 'respaldo_v78_' || c.clave, c.valor, 'SQL v78a · respaldo antes de los nombres nuevos'
from bod_config c
where c.clave in ('productos_sku', 'portal_precios', 'portal_disponibilidad', 'productos_extra')
  and not exists (select 1 from bod_config r where r.clave = 'respaldo_v78_' || c.clave);

-- ── 1. Columna SKU ───────────────────────────────────────────
alter table bod_productos add column if not exists sku text;
update bod_productos set sku = null where sku is not null and btrim(sku) = '';
update bod_productos set sku = btrim(sku) where sku is not null and sku <> btrim(sku);
alter table bod_productos drop constraint if exists bod_prod_sku_limpio;
alter table bod_productos add constraint bod_prod_sku_limpio
  check (sku is null or (sku = btrim(sku) and sku <> '' and length(sku) <= 40));
create unique index if not exists bod_productos_sku_unico on bod_productos (sku) where sku is not null;
comment on column bod_productos.sku is 'SKU de Bsale. Une el producto de bodega con el catálogo del portal (v78).';

-- ── La tabla de trabajo: cada producto del catálogo ──────────
create temp table v78_mapa (
  bodega_id   bigint,
  sku         text,
  viejo       text,   -- nombre en el portal hasta hoy, en minúsculas
  nuevo       text,   -- nombre oficial, en minúsculas
  en_bodega   text    -- nombre que tiene hoy en bodega, tal cual
) on commit drop;

insert into v78_mapa (bodega_id, sku, viejo, nuevo, en_bodega) values
  (4, '753182613574', 'balde acai nativo', 'balde açaí nativo 3,6 l', 'Balde Açaí Nativo'),
  (5, '77185192252870', 'balde pitaya blue monkey', 'balde pitaya blue monkey 3,6 l', 'Balde Pitaya Blue Monkey'),
  (214, '78889174255406', 'balde pitaya zero blue monkey', 'balde pitaya zero blue monkey 5 l', 'Balde Pitaya Zero Blue Monkey'),
  (221, '79267383929831', 'acai puro blue monkey', 'pulpa açaí blue monkey 60x100 g (6 kg)', 'Pulpa Açaí Blue Monkey'),
  (220, '79267375140470', 'pitaya puro blue monkey', 'pulpa pitaya blue monkey 60x100 g (6 kg)', 'Pulpa Pitaya Blue Monkey'),
  (6, '77185184848623', 'balde acai blue monkey', 'balde açaí blue monkey 3,6 l', 'Balde Açaí Blue Monkey'),
  (215, '78889170602440', 'balde acai zero blue monkey', 'balde açaí zero blue monkey 5 l', 'Balde Açaí Zero Blue Monkey'),
  (7, '77187895687359', 'balde pistacho soft blue monkey', 'balde pistacho soft blue monkey 5 l', 'Balde Pistacho Soft Blue Monkey'),
  (218, '79192310078930', 'balde mango soft blue monkey', 'balde mango soft blue monkey 5 l', 'Balde Mango Soft Blue Monkey'),
  (219, '79379831276254', 'balde maracuya soft blue monkey', 'balde maracuyá soft blue monkey 5 l', 'Balde Maracuyá Soft Blue Monkey'),
  (8, '77859363243058', 'balde acai riva', 'balde açaí riva 3,6 l', 'Balde Açaí Riva'),
  (9, '77271366374927', 'balde yoghurt griego soft blue monkey', 'balde yoghurt griego soft blue monkey 5 l', 'Balde Yoghurt Griego Soft Blue Monkey'),
  (487, '78611745890964', 'acai blue monkey cencosud', 'balde açaí blue monkey 3,6 l – cencosud', 'Balde Açaí Blue Monkey – Cencosud'),
  (488, 'BM-BAL-ACC-5', 'balde acai concentrado blue monkey', 'balde açaí concentrado blue monkey 5 l', 'Balde Açaí Concentrado Blue Monkey'),
  (223, 'BM-BAL-ACA-5-CL', 'balde acai 40% blue monkey', 'balde açaí blue monkey 5 l chile', 'Balde Acai 40% Blue Monkey'),
  (490, '79434036764170', 'balde acai blue monkey.', 'balde açaí blue monkey 5 l', 'Balde Acai Blue Monkey.'),
  (10, '75318261300', 'scoopable acai', 'scoopable açaí nativo 500 ml', 'Scoopable Açaí Nativo'),
  (11, '753182613500', 'acai fused', 'açaí fused nativo 4x100 g', 'Açaí Fused Nativo'),
  (12, '73318016222811', 'acai puro', 'açaí puro nativo 4x100 g', 'Açaí Puro Nativo'),
  (13, '76183445494648', 'cacao nibs', 'cacao nibs 100 g', 'Cacao Nibs'),
  (14, '76962404243857', 'castañas de caju', 'castañas de cajú 2 kg', 'Castañas de Cajú'),
  (15, '76962408964632', 'avellana europea tostada', 'avellana europea tostada 2 kg', 'Avellana Europea Tostada'),
  (16, '76962412999364', 'nueces cuarto', 'nueces cuarto 2 kg', 'Nueces Cuarto'),
  (17, '1769611391867', 'almendra laminada', 'almendra laminada 2 kg', 'Almendra Laminada'),
  (18, '76183445575191', 'oreo molidas', 'oreo molidas 4 kg', 'Oreo Molidas'),
  (19, '76962416669959', 'avena integral', 'avena integral 2 kg', 'Avena Integral'),
  (20, '76962419282784', 'chia', 'chía 2 kg', 'Chía'),
  (21, '76962422322411', 'coco laminado', 'coco laminado 2 kg', 'Coco Laminado'),
  (22, '76962425081499', 'coco rallado', 'coco rallado 2 kg', 'Coco Rallado'),
  (23, '76183445557867', 'colageno hidrolizado puro', 'colágeno hidrolizado puro 1 kg', 'Colágeno Hidrolizado Puro'),
  (24, '76183445558844', 'proteina vegana (arveja)', 'proteína vegana de arveja 1 kg', 'Proteína Vegana de Arveja'),
  (25, '76183445570717', 'proteina normal (sin sabor)', 'proteína normal sin sabor 660 g', 'Proteína Normal sin Sabor'),
  (26, '77032158117140', 'chip de chocolate 60%', 'chips de chocolate 60% 250 g', 'Chips de Chocolate 60%'),
  (27, '76962428107550', 'maní', 'maní 2 kg', 'Maní'),
  (28, '76962132255976', 'pacoquita', 'paçoquita 100 un', 'Paçoquita'),
  (29, '76183445614907', 'leche nido entera', 'leche nido entera 1,1 kg', 'Leche Nido Entera'),
  (30, '76962167595721', 'mantequilla de almendra', 'mantequilla de almendra 1 kg', 'Mantequilla de Almendra'),
  (31, '76183445513201', 'mantequilla de mani', 'mantequilla de maní 1 kg', 'Mantequilla de Maní'),
  (32, '76962172751049', 'mantequilla de pistachos', 'mantequilla de pistacho 1 kg', 'Mantequilla de Pistacho'),
  (33, '76183445529932', 'nutella', 'nutella 3 kg', 'Nutella'),
  (34, '76183445533349', 'miel', 'miel 1 kg', 'Miel'),
  (35, '76183445611368', 'leche condensada', 'leche condensada 6 kg', 'Leche Condensada'),
  (36, '77401205626659', 'crema oreo zero', 'salsa oreo zero 3 kg', 'Salsa Oreo Zero'),
  (37, '77223177751343', 'crumbole clásico', 'crumble clásico 3,5 kg', 'Crumble Clásico'),
  (38, '76183445578692', 'granola avena miel', 'granola avena miel 2 kg', 'Granola Avena Miel'),
  (39, '76183445586508', 'granola cacao dulce', 'granola cacao dulce 2 kg', 'Granola Cacao Dulce'),
  (40, '77223105198511', 'granola zero', 'granola zero 1 kg', 'Granola Zero'),
  (41, '77223238555743', 'te matcha', 'té matcha 1 kg', 'Té Matcha'),
  (42, '77997841310148', 'pote blanco 8 oz con impresion 360° modelo: blue monkey', 'pote blanco 8 oz impreso blue monkey (griego)', 'Pote Blanco 8 oz Impreso Blue Monkey (Griego)'),
  (43, '77997843742332', 'pote blanco 8 oz con impresion 360° modelo: nativo', 'pote blanco 8 oz impreso nativo (griego)', 'Pote Blanco 8 oz Impreso Nativo (Griego)'),
  (44, '76416887448572', 'vaso go nativo (9 oz)', 'vaso pet nativo 9 oz (go)', 'Vaso PET Nativo 9 oz (Go)'),
  (45, '76416887470421', 'vaso classic nativo (12 oz)', 'vaso pet nativo 12 oz (classic)', 'Vaso PET Nativo 12 oz (Classic)'),
  (46, '76416887475110', 'vaso power nativo (16 oz)', 'vaso pet nativo 16 oz (power)', 'Vaso PET Nativo 16 oz (Power)'),
  (47, '76416887489382', 'vaso full nativo (24 oz)', 'vaso pet nativo 24 oz (full)', 'Vaso PET Nativo 24 oz (Full)'),
  (48, null, 'vaso go blue monkey (9 oz)', 'vaso pet blue monkey 9 oz (go)', 'Vaso PET Blue Monkey 9 oz (Go)'),
  (49, null, 'vaso classic blue monkey (12 oz)', 'vaso pet blue monkey 12 oz (classic)', 'Vaso PET Blue Monkey 12 oz (Classic)'),
  (50, null, 'vaso power blue monkey (16 oz)', 'vaso pet blue monkey 16 oz (power)', 'Vaso PET Blue Monkey 16 oz (Power)'),
  (51, null, 'vaso full blue monkey (24 oz)', 'vaso pet blue monkey 24 oz (full)', 'Vaso PET Blue Monkey 24 oz (Full)'),
  (52, '76425488564095', 'vaso compostable (8 oz del dia)', 'vaso pet con logo 8 oz (aplastado)', 'Vaso PET con Logo 8 oz (aplastado)'),
  (53, '76416887457460', 'tapa plana vaso 9 oz', 'tapa plana vaso pet 9 oz', 'Tapa Plana Vaso PET 9 oz'),
  (54, '76416887474058', 'tapa plana vaso 12 oz', 'tapa plana vaso pet 12 oz', 'Tapa Plana Vaso PET 12 oz'),
  (55, '76416887487227', 'tapa plana vaso 16 oz', 'tapa plana vaso pet 16 oz', 'Tapa Plana Vaso PET 16 oz'),
  (56, '76416887489834', 'tapa plana vaso 24 oz', 'tapa plana vaso pet 24 oz', 'Tapa Plana Vaso PET 24 oz'),
  (57, 'PKG-TAP-DOM-9OZ', 'tapa domo vaso 9 oz', 'tapa domo vaso pet 9 oz', 'Tapa Domo Vaso PET 9 oz'),
  (58, 'PKG-TAP-DOM-12OZ', 'tapa domo vaso 12 oz', 'tapa domo vaso pet 12 oz', 'Tapa Domo Vaso PET 12 oz'),
  (59, 'PKG-TAP-DOM-16OZ', 'tapa domo vaso 16 oz', 'tapa domo vaso pet 16 oz', 'Tapa Domo Vaso PET 16 oz'),
  (60, 'PKG-TAP-DOM-24OZ', 'tapa domo vaso 24 oz', 'tapa domo vaso pet 24 oz', 'Tapa Domo Vaso PET 24 oz'),
  (61, '77678476438134', 'vaso sellable 250 ml', 'vaso sellable con tapa 250 ml (a-8)', 'Vaso Sellable con Tapa 250 ml (A-8)'),
  (62, '77678526930159', 'vaso sellable 330 ml', 'vaso sellable con tapa 330 ml (a-9)', 'Vaso Sellable con Tapa 330 ml (A-9)'),
  (63, '77678537250679', 'vaso sellable 500 ml', 'vaso sellable con tapa 500 ml (a-2)', 'Vaso Sellable con Tapa 500 ml (A-2)'),
  (64, '77678541118531', 'vaso sellable 650 ml', 'vaso sellable con tapa 650 ml (a-6)', 'Vaso Sellable con Tapa 650 ml (A-6)'),
  (65, '77997738872086', 'vaso kraft doble capa liso 8 oz', 'vaso kraft doble capa liso 8 oz (café)', 'Vaso Kraft Doble Capa Liso 8 oz (café)'),
  (66, '77997741954622', 'vaso kraft doble capa liso 12 oz', 'vaso kraft doble capa liso 12 oz (café)', 'Vaso Kraft Doble Capa Liso 12 oz (café)'),
  (67, '77790752418529', 'vaso negro ripple 8 oz', 'vaso negro ripple 8 oz (café)', 'Vaso Negro Ripple 8 oz (café)'),
  (68, '77997728236633', 'vaso negro ripple 12 oz', 'vaso negro ripple 12 oz (café)', 'Vaso Negro Ripple 12 oz (café)'),
  (69, '77997756318717', 'cuchara plastica desechable te/café', 'cuchara plástica té/café 100 un', 'Cuchara Plástica Té/Café'),
  (70, '77997746754465', 'tapa ps 80 mm para vasos 8 oz (te/café)', 'tapa ps 80 mm para vaso 8 oz', 'Tapa PS 80 mm para Vaso 8 oz'),
  (71, '77997751462381', 'tapa ps 90 mm para vasos 12 oz (te/café)', 'tapa ps 90 mm para vaso 12 oz', 'Tapa PS 90 mm para Vaso 12 oz'),
  (72, '78371548535068', 'barra cereal almendra (1 caja)', 'cereal almendra barra 45 gr – caja x16', 'Barra Cereal Almendra (1 caja)'),
  (73, '78371575855156', 'barra cereal arándano (1 caja)', 'cereal arándano barra 45 gr – caja x16', 'Barra Cereal Arándano (1 caja)'),
  (74, '78371585954544', 'barra cereal chocolate (1 caja)', 'cereal chocolate barra 45 gr – caja x16', 'Barra Cereal Chocolate (1 caja)'),
  (75, '78371641606237', 'barra strong chocolate (1 caja)', 'strong chocolate barra 40 gr – caja x12', 'Barra Strong Chocolate (1 caja)'),
  (76, '78371652815595', 'barra strong clasica (1 caja)', 'strong clasica barra 40 gr – caja x12', 'Barra Strong Clasica (1 caja)'),
  (77, '78371780664333', 'barra best caramelo (1 caja)', 'best caramelo barra 60 gr – caja x10', 'Barra Best Caramelo (1 caja)'),
  (78, '78371793356015', 'barra best frutos rojos (1 caja)', 'best frutos rojos barra 60 gr – caja x10', 'Barra Best Frutos Rojos (1 caja)'),
  (79, '78371666038364', 'alfajor granola blanco (1 caja)', 'granola blanco alfajor 60 gr – caja x8', 'Alfajor Granola Blanco (1 caja)'),
  (80, '78371745510492', 'alfajor raw blanco (1 caja)', 'raw blanco alfajor 80 gr – caja x8', 'Alfajor Raw Blanco (1 caja)'),
  (81, '78371768406432', 'alfajor raw negro (1 caja)', 'raw negro alfajor 80 gr – caja x8', 'Alfajor Raw Negro (1 caja)');

create temp table v78_dic (clave text primary key, sku text not null) on commit drop;
-- 196 nombres: el nuevo, el anterior del portal, el que tiene hoy en bodega
-- y los tres antiguos «(caja)».
insert into v78_dic (clave, sku) values
  ('balde açaí nativo 3,6 l', '753182613574'),
  ('balde acai nativo', '753182613574'),
  ('balde açaí nativo', '753182613574'),
  ('balde pitaya blue monkey 3,6 l', '77185192252870'),
  ('balde pitaya blue monkey', '77185192252870'),
  ('balde pitaya zero blue monkey 5 l', '78889174255406'),
  ('balde pitaya zero blue monkey', '78889174255406'),
  ('pulpa açaí blue monkey 60x100 g (6 kg)', '79267383929831'),
  ('acai puro blue monkey', '79267383929831'),
  ('pulpa açaí blue monkey', '79267383929831'),
  ('pulpa pitaya blue monkey 60x100 g (6 kg)', '79267375140470'),
  ('pitaya puro blue monkey', '79267375140470'),
  ('pulpa pitaya blue monkey', '79267375140470'),
  ('balde açaí blue monkey 3,6 l', '77185184848623'),
  ('balde acai blue monkey', '77185184848623'),
  ('balde açaí blue monkey', '77185184848623'),
  ('balde açaí zero blue monkey 5 l', '78889170602440'),
  ('balde acai zero blue monkey', '78889170602440'),
  ('balde açaí zero blue monkey', '78889170602440'),
  ('balde pistacho soft blue monkey 5 l', '77187895687359'),
  ('balde pistacho soft blue monkey', '77187895687359'),
  ('balde mango soft blue monkey 5 l', '79192310078930'),
  ('balde mango soft blue monkey', '79192310078930'),
  ('balde maracuyá soft blue monkey 5 l', '79379831276254'),
  ('balde maracuya soft blue monkey', '79379831276254'),
  ('balde maracuyá soft blue monkey', '79379831276254'),
  ('balde açaí riva 3,6 l', '77859363243058'),
  ('balde acai riva', '77859363243058'),
  ('balde açaí riva', '77859363243058'),
  ('balde yoghurt griego soft blue monkey 5 l', '77271366374927'),
  ('balde yoghurt griego soft blue monkey', '77271366374927'),
  ('balde açaí blue monkey 3,6 l – cencosud', '78611745890964'),
  ('acai blue monkey cencosud', '78611745890964'),
  ('balde açaí blue monkey – cencosud', '78611745890964'),
  ('balde açaí concentrado blue monkey 5 l', 'BM-BAL-ACC-5'),
  ('balde acai concentrado blue monkey', 'BM-BAL-ACC-5'),
  ('balde açaí concentrado blue monkey', 'BM-BAL-ACC-5'),
  ('balde açaí blue monkey 5 l chile', 'BM-BAL-ACA-5-CL'),
  ('balde acai 40% blue monkey', 'BM-BAL-ACA-5-CL'),
  ('balde açaí blue monkey 5 l', '79434036764170'),
  ('balde acai blue monkey.', '79434036764170'),
  ('scoopable açaí nativo 500 ml', '75318261300'),
  ('scoopable acai', '75318261300'),
  ('scoopable açaí nativo', '75318261300'),
  ('açaí fused nativo 4x100 g', '753182613500'),
  ('acai fused', '753182613500'),
  ('açaí fused nativo', '753182613500'),
  ('açaí puro nativo 4x100 g', '73318016222811'),
  ('acai puro', '73318016222811'),
  ('açaí puro nativo', '73318016222811'),
  ('cacao nibs 100 g', '76183445494648'),
  ('cacao nibs', '76183445494648'),
  ('castañas de cajú 2 kg', '76962404243857'),
  ('castañas de caju', '76962404243857'),
  ('castañas de cajú', '76962404243857'),
  ('avellana europea tostada 2 kg', '76962408964632'),
  ('avellana europea tostada', '76962408964632'),
  ('nueces cuarto 2 kg', '76962412999364'),
  ('nueces cuarto', '76962412999364'),
  ('almendra laminada 2 kg', '1769611391867'),
  ('almendra laminada', '1769611391867'),
  ('oreo molidas 4 kg', '76183445575191'),
  ('oreo molidas', '76183445575191'),
  ('avena integral 2 kg', '76962416669959'),
  ('avena integral', '76962416669959'),
  ('chía 2 kg', '76962419282784'),
  ('chia', '76962419282784'),
  ('chía', '76962419282784'),
  ('coco laminado 2 kg', '76962422322411'),
  ('coco laminado', '76962422322411'),
  ('coco rallado 2 kg', '76962425081499'),
  ('coco rallado', '76962425081499'),
  ('colágeno hidrolizado puro 1 kg', '76183445557867'),
  ('colageno hidrolizado puro', '76183445557867'),
  ('colágeno hidrolizado puro', '76183445557867'),
  ('proteína vegana de arveja 1 kg', '76183445558844'),
  ('proteina vegana (arveja)', '76183445558844'),
  ('proteína vegana de arveja', '76183445558844'),
  ('proteína normal sin sabor 660 g', '76183445570717'),
  ('proteina normal (sin sabor)', '76183445570717'),
  ('proteína normal sin sabor', '76183445570717'),
  ('chips de chocolate 60% 250 g', '77032158117140'),
  ('chip de chocolate 60%', '77032158117140'),
  ('chips de chocolate 60%', '77032158117140'),
  ('maní 2 kg', '76962428107550'),
  ('maní', '76962428107550'),
  ('paçoquita 100 un', '76962132255976'),
  ('pacoquita', '76962132255976'),
  ('paçoquita', '76962132255976'),
  ('leche nido entera 1,1 kg', '76183445614907'),
  ('leche nido entera', '76183445614907'),
  ('mantequilla de almendra 1 kg', '76962167595721'),
  ('mantequilla de almendra', '76962167595721'),
  ('mantequilla de maní 1 kg', '76183445513201'),
  ('mantequilla de mani', '76183445513201'),
  ('mantequilla de maní', '76183445513201'),
  ('mantequilla de pistacho 1 kg', '76962172751049'),
  ('mantequilla de pistachos', '76962172751049'),
  ('mantequilla de pistacho', '76962172751049'),
  ('nutella 3 kg', '76183445529932'),
  ('nutella', '76183445529932'),
  ('miel 1 kg', '76183445533349'),
  ('miel', '76183445533349'),
  ('leche condensada 6 kg', '76183445611368'),
  ('leche condensada', '76183445611368'),
  ('salsa oreo zero 3 kg', '77401205626659'),
  ('crema oreo zero', '77401205626659'),
  ('salsa oreo zero', '77401205626659'),
  ('crumble clásico 3,5 kg', '77223177751343'),
  ('crumbole clásico', '77223177751343'),
  ('crumble clásico', '77223177751343'),
  ('granola avena miel 2 kg', '76183445578692'),
  ('granola avena miel', '76183445578692'),
  ('granola cacao dulce 2 kg', '76183445586508'),
  ('granola cacao dulce', '76183445586508'),
  ('granola zero 1 kg', '77223105198511'),
  ('granola zero', '77223105198511'),
  ('té matcha 1 kg', '77223238555743'),
  ('te matcha', '77223238555743'),
  ('té matcha', '77223238555743'),
  ('pote blanco 8 oz impreso blue monkey (griego)', '77997841310148'),
  ('pote blanco 8 oz con impresion 360° modelo: blue monkey', '77997841310148'),
  ('pote blanco 8 oz impreso nativo (griego)', '77997843742332'),
  ('pote blanco 8 oz con impresion 360° modelo: nativo', '77997843742332'),
  ('vaso pet nativo 9 oz (go)', '76416887448572'),
  ('vaso go nativo (9 oz)', '76416887448572'),
  ('vaso pet nativo 12 oz (classic)', '76416887470421'),
  ('vaso classic nativo (12 oz)', '76416887470421'),
  ('vaso pet nativo 16 oz (power)', '76416887475110'),
  ('vaso power nativo (16 oz)', '76416887475110'),
  ('vaso pet nativo 24 oz (full)', '76416887489382'),
  ('vaso full nativo (24 oz)', '76416887489382'),
  ('vaso pet con logo 8 oz (aplastado)', '76425488564095'),
  ('vaso compostable (8 oz del dia)', '76425488564095'),
  ('tapa plana vaso pet 9 oz', '76416887457460'),
  ('tapa plana vaso 9 oz', '76416887457460'),
  ('tapa plana vaso pet 12 oz', '76416887474058'),
  ('tapa plana vaso 12 oz', '76416887474058'),
  ('tapa plana vaso pet 16 oz', '76416887487227'),
  ('tapa plana vaso 16 oz', '76416887487227'),
  ('tapa plana vaso pet 24 oz', '76416887489834'),
  ('tapa plana vaso 24 oz', '76416887489834'),
  ('tapa domo vaso pet 9 oz', 'PKG-TAP-DOM-9OZ'),
  ('tapa domo vaso 9 oz', 'PKG-TAP-DOM-9OZ'),
  ('tapa domo vaso pet 12 oz', 'PKG-TAP-DOM-12OZ'),
  ('tapa domo vaso 12 oz', 'PKG-TAP-DOM-12OZ'),
  ('tapa domo vaso pet 16 oz', 'PKG-TAP-DOM-16OZ'),
  ('tapa domo vaso 16 oz', 'PKG-TAP-DOM-16OZ'),
  ('tapa domo vaso pet 24 oz', 'PKG-TAP-DOM-24OZ'),
  ('tapa domo vaso 24 oz', 'PKG-TAP-DOM-24OZ'),
  ('vaso sellable con tapa 250 ml (a-8)', '77678476438134'),
  ('vaso sellable 250 ml', '77678476438134'),
  ('vaso sellable con tapa 330 ml (a-9)', '77678526930159'),
  ('vaso sellable 330 ml', '77678526930159'),
  ('vaso sellable con tapa 500 ml (a-2)', '77678537250679'),
  ('vaso sellable 500 ml', '77678537250679'),
  ('vaso sellable con tapa 650 ml (a-6)', '77678541118531'),
  ('vaso sellable 650 ml', '77678541118531'),
  ('vaso kraft doble capa liso 8 oz (café)', '77997738872086'),
  ('vaso kraft doble capa liso 8 oz', '77997738872086'),
  ('vaso kraft doble capa liso 12 oz (café)', '77997741954622'),
  ('vaso kraft doble capa liso 12 oz', '77997741954622'),
  ('vaso negro ripple 8 oz (café)', '77790752418529'),
  ('vaso negro ripple 8 oz', '77790752418529'),
  ('vaso negro ripple 12 oz (café)', '77997728236633'),
  ('vaso negro ripple 12 oz', '77997728236633'),
  ('cuchara plástica té/café 100 un', '77997756318717'),
  ('cuchara plastica desechable te/café', '77997756318717'),
  ('cuchara plástica té/café', '77997756318717'),
  ('tapa ps 80 mm para vaso 8 oz', '77997746754465'),
  ('tapa ps 80 mm para vasos 8 oz (te/café)', '77997746754465'),
  ('tapa ps 90 mm para vaso 12 oz', '77997751462381'),
  ('tapa ps 90 mm para vasos 12 oz (te/café)', '77997751462381'),
  ('cereal almendra barra 45 gr – caja x16', '78371548535068'),
  ('barra cereal almendra (1 caja)', '78371548535068'),
  ('cereal arándano barra 45 gr – caja x16', '78371575855156'),
  ('barra cereal arándano (1 caja)', '78371575855156'),
  ('cereal chocolate barra 45 gr – caja x16', '78371585954544'),
  ('barra cereal chocolate (1 caja)', '78371585954544'),
  ('strong chocolate barra 40 gr – caja x12', '78371641606237'),
  ('barra strong chocolate (1 caja)', '78371641606237'),
  ('strong clasica barra 40 gr – caja x12', '78371652815595'),
  ('barra strong clasica (1 caja)', '78371652815595'),
  ('best caramelo barra 60 gr – caja x10', '78371780664333'),
  ('barra best caramelo (1 caja)', '78371780664333'),
  ('best frutos rojos barra 60 gr – caja x10', '78371793356015'),
  ('barra best frutos rojos (1 caja)', '78371793356015'),
  ('granola blanco alfajor 60 gr – caja x8', '78371666038364'),
  ('alfajor granola blanco (1 caja)', '78371666038364'),
  ('raw blanco alfajor 80 gr – caja x8', '78371745510492'),
  ('alfajor raw blanco (1 caja)', '78371745510492'),
  ('raw negro alfajor 80 gr – caja x8', '78371768406432'),
  ('alfajor raw negro (1 caja)', '78371768406432'),
  ('scoopable acai (caja)', '75318261300'),
  ('acai fused (caja)', '753182613500'),
  ('acai puro (caja)', '73318016222811');

-- ── 2. El SKU en cada producto de bodega ─────────────────────
-- Por id. Si un SKU ya está en otro producto, la base lo rechaza y no se
-- guarda nada de este archivo.
update bod_productos p
set sku = m.sku
from v78_mapa m
where p.id = m.bodega_id and m.sku is not null and p.sku is distinct from m.sku;

-- ── 3. Diccionario nombre → SKU ──────────────────────────────
-- Solo agrega los nombres que faltan; no cambia ninguno que ya esté.
update bod_config b
set valor = (b.valor::jsonb || coalesce((
      select jsonb_object_agg(d.clave, d.sku) from v78_dic d
      where not (b.valor::jsonb ? d.clave)), '{}'::jsonb))::text,
    quien = 'SQL v78a · nombres nuevos'
where b.clave = 'productos_sku';

-- ── 4. Precios y agotado/oculto, también con el nombre nuevo ──
update bod_config b
set valor = (b.valor::jsonb || coalesce((
      select jsonb_object_agg(m.nuevo, b.valor::jsonb -> m.viejo) from v78_mapa m
      where m.viejo <> m.nuevo and b.valor::jsonb ? m.viejo and not (b.valor::jsonb ? m.nuevo)), '{}'::jsonb))::text,
    quien = 'SQL v78a · nombres nuevos'
where b.clave = 'portal_precios';

-- Por portal: general, pichilemu y los pedidos a mano (panel).
update bod_config b
set valor = (
      select coalesce(jsonb_object_agg(e.canal,
        case when jsonb_typeof(e.mapa) = 'object' then
          e.mapa || coalesce((
            select jsonb_object_agg(m.nuevo, e.mapa -> m.viejo) from v78_mapa m
            where m.viejo <> m.nuevo and e.mapa ? m.viejo and not (e.mapa ? m.nuevo)), '{}'::jsonb)
        else e.mapa end), '{}'::jsonb)
      from jsonb_each(b.valor::jsonb) as e(canal, mapa))::text,
    quien = 'SQL v78a · nombres nuevos'
where b.clave = 'portal_disponibilidad';

-- ── Revisión ─────────────────────────────────────────────────
-- Todas las filas deben decir OK. Si alguna dice REVISAR, el resto se
-- guardó igual; mándame esta tabla.
with
esperado as (select * from v78_mapa),
prod as (select id, nombre, sku from bod_productos),
-- Solo los tres ajustes en JSON: otros (como la fecha de corte) son texto.
cfg as (select clave, valor::jsonb as v from bod_config
        where clave in ('productos_sku', 'portal_precios', 'portal_disponibilidad'))
select 'SKU cargados en bodega' as revision,
       (select count(*) from esperado e join prod p on p.id = e.bodega_id and p.sku = e.sku)::text || ' de 84' as resultado,
       case when (select count(*) from esperado e join prod p on p.id = e.bodega_id and p.sku = e.sku) = 84 then 'OK' else 'REVISAR' end as estado
union all
select 'Productos de la lista que no existen en bodega',
       coalesce((select string_agg(e.bodega_id::text, ', ') from esperado e where not exists (select 1 from prod p where p.id = e.bodega_id)), 'ninguno'),
       case when exists (select 1 from esperado e where not exists (select 1 from prod p where p.id = e.bodega_id)) then 'REVISAR' else 'OK' end
union all
select 'Nombre en bodega distinto al de la consulta previa',
       coalesce((select string_agg(e.bodega_id::text || ' «' || p.nombre || '»', ', ') from esperado e join prod p on p.id = e.bodega_id where p.nombre <> e.en_bodega), 'ninguno'),
       case when exists (select 1 from esperado e join prod p on p.id = e.bodega_id where p.nombre <> e.en_bodega) then 'REVISAR' else 'OK' end
union all
select 'Diccionario de SKU: nombres',
       (select count(*) from jsonb_object_keys((select v from cfg where clave = 'productos_sku')))::text,
       case when (select count(*) from v78_dic d where (select v from cfg where clave = 'productos_sku') ->> d.clave = d.sku) = 196 then 'OK' else 'REVISAR' end
union all
select 'Precios con el nombre nuevo',
       (select count(*) from esperado e where (select v from cfg where clave = 'portal_precios') ? e.nuevo)::text,
       case when not exists (select 1 from esperado e where (select v from cfg where clave = 'portal_precios') ? e.viejo
                                                      and not ((select v from cfg where clave = 'portal_precios') ? e.nuevo)) then 'OK' else 'REVISAR' end
union all
select 'Agotado/oculto con el nombre nuevo',
       (select count(*) from esperado e, jsonb_each((select v from cfg where clave = 'portal_disponibilidad')) c(canal, mapa)
          where jsonb_typeof(c.mapa) = 'object' and c.mapa ? e.nuevo)::text,
       case when not exists (select 1 from esperado e, jsonb_each((select v from cfg where clave = 'portal_disponibilidad')) c(canal, mapa)
                             where jsonb_typeof(c.mapa) = 'object' and c.mapa ? e.viejo and not (c.mapa ? e.nuevo)) then 'OK' else 'REVISAR' end
union all
select 'Respaldos guardados (respaldo_v78_*)',
       (select count(*) from bod_config where clave like 'respaldo\_v78\_%')::text || ' de 4',
       case when (select count(*) from bod_config where clave like 'respaldo\_v78\_%') = 4 then 'OK' else 'REVISAR' end;

commit;
