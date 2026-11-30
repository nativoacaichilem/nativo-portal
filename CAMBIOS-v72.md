# v72 · SKU para facturar

## Qué cambió

**Panel (admin.html) › Pedidos › Por facturar**
- Cada pedido muestra sus productos **uno debajo del otro**, con la cantidad a la izquierda y, al lado de cada producto, su **SKU**.
- **Un clic en el SKU lo copia**: el botón dice «✓ Copiado» un momento, y queda listo para pegarlo en el sistema donde se factura. Copiar no abre la tarjeta del pedido.
- Si un producto todavía no tiene SKU, dice «sin SKU».

**Panel (admin.html) › Portal de clientes › 🛍️ Qué se puede pedir**
- Junto al precio neto de cada producto hay una columna **SKU**. Lo escribes y se guarda al salir del campo (o con Enter). Vacío: sin SKU.
- El SKU lo ve solo la oficina: no aparece en el portal de los clientes.

No cambian la base ni el Worker: los SKU se guardan en la tabla de ajustes que ya existe.

## Instalación

1. En GitHub, sube y reemplaza `admin.html`. Sube también `CAMBIOS-v72.md` y la carpeta `pruebas/`.
2. Abre el panel con recarga forzada (Ctrl+Shift+R).
3. Ve a Portal de clientes › Qué se puede pedir y escribe el SKU de cada producto.
4. En «Por facturar», revisa que aparezca al lado de cada producto y que se copie con un clic.

## Pruebas

- `npm run test:pantallas`: 161 pruebas en navegador. Las nuevas revisan un producto por fila con su SKU, el aviso «sin SKU», que un clic copie el SKU sin abrir el pedido, el SKU de productos con paréntesis en el nombre (como los vasos) y la columna SKU del panel.
