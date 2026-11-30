# v74 · Agregar del catálogo en el pedido, códigos de cualquier tipo y sin Aprobaciones

Tres cambios que se adelantan al rediseño (ver el brief para Claude Design), porque no dependen de él.

## Qué cambió

**Panel › tarjeta del pedido: agregar un producto del catálogo**
- Debajo de los productos del pedido hay un botón **➕ Agregar producto del catálogo**: buscas el producto, pones la cantidad (en cajas o unidades si viene por caja) y marcas **Es muestra** si corresponde. La línea se suma al pedido con el formato de siempre y se guarda al guardar la tarjeta.
- Se ofrecen los productos visibles en la lista «Pedidos a mano».
- Las muestras se ven marcadas «🎁 muestra» en la tarjeta, en «Por facturar» y en «Por despachar».
- **Arreglo:** hasta ahora una línea marcada «[muestra]» no se reconocía al descontar bodega, así que un pedido con muestras quedaba sin descontar. Ahora se reconoce: al marcar el pedido Entregado, las muestras salen con el motivo «Muestra» (o el primero sin venta que no sea pérdida) y el resto como venta.

**Bodega › Productos: códigos de barras de cualquier tipo**
- Los códigos de la unidad y de la caja aceptan cualquier código (EAN-13, EAN-8, UPC o uno interno más corto, también con letras). Se guardan sin espacios y en mayúsculas.
- La lista de productos tiene una columna **Códigos** con un botón por código: un clic lo copia.
- El portal del bodeguero reconoce cualquier código al escribirlo o leerlo.
- Se mantiene una sola regla: la caja y la unidad no pueden tener el mismo código.

**Aprobaciones se elimina**
- Sale de la barra lateral de todas las pantallas, y del panel su pestaña, su página y su código. Estaba vacía desde la v64.

## Instalación, paso a paso

**1. Base de datos (Supabase):** SQL Editor → New query → pega `sql/v74-codigos-libres.sql` → Run. Abajo no debe aparecer ninguna regla. Sin este paso, la base sigue rechazando los códigos que no son EAN-13.

**2. Pantallas (GitHub):** sube y reemplaza `admin.html`, `bodega.html`, `bodeguero.html`, `compras.html`, `kpi.html`, `maquinas.html` y `planner.html` (los últimos cuatro, porque Aprobaciones sale de su barra lateral). Sube también `CAMBIOS-v74.md`, `sql/v74-codigos-libres.sql` y la carpeta `pruebas/`. Abre el panel con recarga forzada (Ctrl+Shift+R).

No cambia el Worker.

**3. Probar**
1. Abre un pedido, aprieta «➕ Agregar producto del catálogo», agrega uno como muestra y guarda.
2. En Bodega › Configuración › Productos, ponle a un producto un código corto y cópialo desde la lista.
3. Revisa que «Aprobaciones» ya no esté en la barra lateral.

## Pruebas

- `npm test`: 117 pruebas del Worker (sin cambios).
- `npm run test:pantallas`: 200 pruebas en navegador. Las nuevas revisan agregar un producto como muestra desde la tarjeta (formato de la línea, cajas o unidades, la marca en la lista), el descuento de un pedido con muestra (cada línea con su motivo), que Aprobaciones ya no exista, los códigos cortos y con letras, copiarlos con un clic, guardarlos sin EAN-13 y que el bodeguero los reconozca.
