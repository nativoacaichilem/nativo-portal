# v77 · Los productos creados en el panel también quedan en Bodega

Incluye todo lo de la v76.

## Qué cambió

**Panel › Portal de clientes › 🛍️ Qué se puede pedir**
- Al crear un producto con **+ Crear producto**, se crea también en **Bodega › Productos**, con el mismo nombre, formato, unidades por caja y la categoría como familia. Así se le puede dar stock en cualquier bodega y se descuenta al entregar.
- El costo, los códigos de barras y si va en frío se completan después en Bodega.
- Si ya existe en Bodega un producto con ese nombre, no se duplica.
- **Para los productos creados antes**, que no están en Bodega, su fila muestra **«⚠️ No está en bodega · Crear en bodega»**. Un clic lo crea y el aviso desaparece.
- Quitar un producto del catálogo no lo borra de Bodega, porque puede tener stock y movimientos. Si ya no se usa, se marca inactivo en Bodega.

No cambian la base ni el Worker.

## Instalación

1. En GitHub, sube y reemplaza las 9 pantallas del zip (las de la v76 más este `admin.html`): `index.html`, `admin.html`, `bodega.html`, `bodeguero.html`, `produccion.html`, `compras.html`, `kpi.html`, `maquinas.html` y `planner.html`. Sube también `CAMBIOS-v76.md`, `CAMBIOS-v77.md` y la carpeta `pruebas/`.
2. Abre el panel con recarga forzada (Ctrl+Shift+R).

## Para el producto que ya creaste

1. Panel › Portal de clientes › Qué se puede pedir.
2. En la fila del producto, aprieta **«⚠️ No está en bodega · Crear en bodega»**.
3. En Bodega › Configuración › Productos ya aparece: completa su costo y códigos, y dale stock desde Movimientos.

## Pruebas

- `npm test`: 117 pruebas del Worker (sin cambios).
- `npm run test:pantallas`: 228 pruebas en navegador. Las nuevas revisan que crear un producto lo cree también en Bodega (nombre, formato, unidades por caja), que no pida crearlo de nuevo, y que un producto creado antes muestre el aviso, se cree en Bodega con un clic y el aviso desaparezca.
