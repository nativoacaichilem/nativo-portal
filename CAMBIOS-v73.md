# v73 · Productos creados, pedidos a mano y descuento de bodega al entregar

## Qué cambió

**Panel › Portal de clientes › 🛍️ Qué se puede pedir**
- Hay una **tercera lista, «Pedidos a mano»**, junto al portal general y los links de Pichilemu. Decide qué productos aparecen cuando creas o editas un pedido desde el panel. Ahí cada producto está **Disponible** u **Oculto** (no hay «agotado»). Lo que ya está en un pedido se sigue viendo en ese pedido aunque lo ocultes.
- **+ Crear producto:** nombre, formato, unidades por caja (opcional) y categoría. El producto **nace oculto en las tres listas**, así no se filtra a ningún cliente al crearlo. Después lo activas lista por lista, y le pones precio y SKU como a cualquier otro.
- Los productos creados se marcan «creado» y se pueden **Quitar** del catálogo (los pedidos que ya los tienen no cambian).
- Para que un producto creado se descuente de bodega, tiene que existir en Bodega con el mismo nombre.

**Panel › Pedidos › Por despachar: de qué bodega sale cada producto**
- Antes de subir el camión, cada producto del pedido muestra **de qué bodega sale**. Parte en la bodega del camión (la Oficina) y lo cambias solo en el producto que salga de otra. Se guarda al tiro.

**Descuento de bodega automático al entregar**
- Cuando marcas un pedido como **Entregado** (desde su tarjeta, al facturar uno que ya se había entregado, o en el cambio masivo), la bodega **se descuenta sola**, con la bodega que definiste para cada producto. Ya no aparece la ventana «Descargar bodega» al despachar.
- **Todo o nada:** si un producto no calza con ninguno de bodega, si es una venta sin factura o si falta el motivo, no se descuenta nada y el pedido queda con su botón **📦 Descargar bodega** para hacerlo a mano. Un aviso dice por qué.
- Pasar un pedido a «En ruta» ya no mueve stock.

**Portal del bodeguero**
- Al marcar **«Salió»** ya no se descuenta stock: queda anotado lo que subió y los pedidos pasan a ruta. El stock lo descuenta la oficina al marcar cada pedido entregado. Así se mueve en un solo momento y lo decide la oficina.

**Portal de clientes y Worker**
- El portal muestra los productos creados que la oficina activó en su lista, en su categoría. Al portal le llegan solo esos: un producto oculto ni siquiera viaja en la respuesta.

## Instalación, paso a paso

**1. Base de datos (Supabase):** SQL Editor → New query → pega `sql/v73-salida-por-producto.sql` → Run. Debe aparecer la columna `salida_bodegas`.

**2. Worker (Cloudflare):** Edit code → reemplaza todo por `worker.js` → Deploy. `/salud` debe decir `v73 · productos creados y descuento de bodega al entregar`.

**3. Pantallas (GitHub):** sube y reemplaza `admin.html`, `index.html`, `bodeguero.html` y `bodega.html`. Sube también `CAMBIOS-v73.md`, `package.json`, `sql/v73-salida-por-producto.sql` y la carpeta `pruebas/`. Abre el panel con recarga forzada (Ctrl+Shift+R).

**4. Probar**
1. Portal de clientes › Qué se puede pedir › **Pedidos a mano**: oculta un producto y revisa que no aparezca al crear un pedido desde el panel.
2. **+ Crear producto** con uno de prueba: debe quedar oculto en las tres listas. Quítalo al terminar.
3. En «Por despachar», cambia la bodega de un producto y vuelve a dejarla.
4. Marca un pedido facturado como Entregado: debe aparecer «bodega descontada» y, en Bodega › Movimientos, las salidas de ese pedido.

## Pruebas

- `npm test`: 117 pruebas del Worker (las 9 nuevas: los productos creados llegan al portal solo si están visibles en su lista, limpios).
- `npm run test:pantallas`: 184 pruebas en navegador. Las nuevas revisan la bodega por producto en «Por despachar», el descuento automático (cada producto de su bodega, como venta con factura, todo o nada, sin factura no, sin descontar dos veces), la lista «Pedidos a mano», crear un producto que nace oculto en las tres listas, que no se repitan nombres, el catálogo del pedido a mano, el producto creado en el portal y que el bodeguero ya no descuente al salir.
