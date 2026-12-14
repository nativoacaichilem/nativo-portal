# v78 · Nombres oficiales de Bsale y unión con bodega por SKU

## Qué cambió

**El catálogo del portal usa los nombres oficiales de Bsale**
- Los 84 productos del catálogo (en `index.html` y `admin.html`) pasan al nombre de Bsale: «Balde Açaí Nativo 3,6 L», «Crumble Clásico 3,5 kg», «Vaso PET Nativo 9 oz (Go)»…
- Las barras y los alfajores van con el tamaño de la caja: «Cereal Almendra Barra 45 gr – Caja x16», «Raw Blanco Alfajor 80 gr – Caja x8».
- Los 4 vasos PET Blue Monkey no tienen SKU (no existen en Bsale). Quedan con el nombre del Excel, que es el que ya tienen en bodega.
- Si el nombre ya trae el tamaño, el portal no lo repite debajo («Miel 1 kg» ya no dice «1 kg» otra vez).
- Los precios y las marcas agotado/oculto se mantienen: el SQL las copia al nombre nuevo.

**Pedido y bodega se unen por el SKU, no por el nombre**
- Antes, renombrar un producto en Bodega hacía que dejara de descontarse al marcar Entregado, y que el portal dejara de mostrar su stock de referencia.
- Ahora la unión es: línea del pedido → nombre → SKU → producto de bodega con ese SKU. El diccionario nombre → SKU (Portal de clientes › Qué se puede pedir) conoce el nombre actual y los anteriores, así que los pedidos ya guardados, con el nombre viejo, también se encuentran.
- Usan la unión por SKU: el descuento al marcar Entregado, el ajuste de un pedido ya descontado, el 📦 Descargar bodega, la bodega por producto de «Por despachar», el stock de referencia y sus reservas (Worker), la carga del camión del bodeguero, y el aviso «No está en bodega».
- Un producto sin SKU se sigue buscando por nombre, como antes. Única excepción: un pedido hecho antes de la v78 con uno de los 4 vasos PET Blue Monkey sale «no calza» en la carga del bodeguero (es solo informativo). El descuento al entregar sí lo encuentra.
- El historial no cambia: los movimientos y saldos siempre fueron por id del producto.

**Bodega › Productos: campo SKU de Bsale**
- En «Editar producto» hay un campo **SKU de Bsale**, aparte de los códigos de barras (que siguen con su regla). No se puede repetir entre productos.
- La lista muestra el SKU (🏷️) con botón para copiarlo, y el buscador lo encuentra.
- Cambiar el SKU o el nombre en Bodega actualiza el diccionario del portal. Cambiar el SKU en Qué se puede pedir lo pone también en Bodega.
- «Traer del catálogo» ya no ofrece crear un producto que existe en bodega con otro nombre pero el mismo SKU.

## Instalación, en este orden

**0. Respaldo:** Bodegas y productos › Respaldo › Descargar respaldo.

**1. SQL v78a (Supabase):** SQL Editor → New query → pega `sql/v78a-sku-bsale.sql` → Run. La tabla «revisión» debe decir OK en todas las filas. Solo agrega: las pantallas publicadas siguen funcionando igual.

**2. Worker (Cloudflare):** Workers & Pages → `nativo-proxy` → Edit code → reemplaza todo por `worker.js` → Deploy. `https://nativo-proxy.mkitzing.workers.dev/salud` debe decir `v78 · unión con bodega por SKU de Bsale`. Funciona también con las pantallas actuales.

**3. Probar sin tocar lo publicado:** sube la carpeta `prueba-v78/` a GitHub y prueba en `https://nativoacaichilem.github.io/nativo-portal/prueba-v78/admin.html` (ver «Lista para verificar»). Usa la misma base y el mismo Worker.

**4. Publicar:** sube y reemplaza `index.html`, `admin.html`, `bodega.html` y `bodeguero.html`, más `CAMBIOS-v78.md` y la carpeta `sql/`. Borra la carpeta `prueba-v78/`. Recarga forzada (Ctrl+Shift+R).

**5. SQL v78b (Supabase):** recién ahora, `sql/v78b-nombres-bodega.sql`. Renombra los productos de bodega y los 4 creados desde el panel al nombre oficial. No toca #489 «Balde Acai 40%  Blue Monkey.», #222 «Producto de pruebas» ni los inactivos.

**6. Pedidos entregados sin descontar:** los que se entregaron mientras los nombres no calzaban quedaron sin descargo. En Pedidos › Entregados tienen el botón amarillo 📦: ahora sí encuentra los productos.

## Lista para verificar

1. **Stock visible en el portal:** Portal de clientes › Qué se puede pedir. Cada producto muestra su stock de referencia (antes de la v78 salía «—» en los renombrados).
2. **Descuento al marcar Entregado:** un pedido de prueba con un producto renombrado (por ejemplo, Balde Açaí Nativo 3,6 L) y uno sin cambios. Al marcarlo Entregado debe salir «bodega descontada». En Bodega › Movimientos aparecen las salidas con «Pedido #…». Para deshacer la prueba, quita los productos del pedido: vuelven con «Devolución de ruta».
3. **Bodega por producto en Por despachar:** en un pedido con dos productos, elige otra bodega para uno. Al entregarlo, ese producto sale de la bodega elegida y el otro de la del camión.
4. **Nombres que ve el cliente:** abre el portal (prueba-v78/index.html): nombres oficiales, barras con «– Caja xN», precios y agotados como antes.
5. **Un pedido viejo:** abre uno con nombres antiguos (por ejemplo, «Balde Acai Nativo»): en Por facturar muestra su SKU, y el 📦 encuentra todos sus productos.

## Si algo sale mal

- Las pantallas: vuelve a subir las de la v77 (GitHub › History de cada archivo).
- v78a no hay que deshacerla: solo agrega. Si hiciera falta, los ajustes originales quedaron en `bod_config` como `respaldo_v78_*`.
- v78b: los nombres anteriores quedaron en `bod_config`, clave `respaldo_v78b_nombres` (id → nombre).

## Cómo se agrega un producto nuevo de ahora en adelante

- Desde el panel: Qué se puede pedir › + Crear producto, y ponle su SKU de Bsale en la misma fila. Queda en Bodega con ese SKU.
- Si se renombra un producto del catálogo en el código, ver el comentario sobre `CATS` en `index.html`.

## Pruebas hechas

- Los dos SQL, corridos dos veces seguidas sobre una copia de la base (los 93 productos y los ajustes reales de la consulta del 14-dic): todo OK, sin duplicar nada. Un SKU repetido lo rechaza la base.
- Unión pedido → bodega, con los 88 productos escritos de tres formas (nombre anterior del portal, nombre nuevo, nombre actual de bodega), más los «(caja)» antiguos y las muestras: 266 de 266 calzan después de v78a, y 266 de 266 después de v78b.
- Worker: el stock de referencia resta las reservas escritas con el nombre anterior y con el nuevo, en cajas y unidades.
- Portal: los 84 productos visibles con su nombre nuevo, sus precios (44) y sus agotados.
- No se pudieron correr las 230 pruebas en navegador ni las 117 del Worker: la carpeta `pruebas/` no está en el repositorio.
