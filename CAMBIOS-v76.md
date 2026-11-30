# v76 · Ventanas que cierran, dirección y quién recibe en la tarjeta, y teléfono en la ruta

## Qué cambió

**El panel «Agregar producto del catálogo» se cierra**
- El botón «Cerrar» no lo cerraba: el estilo del panel le ganaba a la orden de ocultarse. Ya se cierra.
- Se agregó en las 9 pantallas una regla general: lo que el código oculta queda oculto siempre, aunque su estilo diga otra cosa. Así ninguna ventana o panel puede quedar abierto sin poder cerrarse.

**Revisión de todos los botones**
- Se revisaron automáticamente los 694 botones y campos con acción de las 9 pantallas: todos llaman a una función que existe.
- Se buscó en todas las pantallas el mismo problema del panel que no cerraba: era el único caso.

**La tarjeta del pedido muestra arriba a dónde va y quién recibe**
- Lo primero que se ve al abrir un pedido es la **dirección de despacho** y **quién recibe con su teléfono**, cada uno con su botón Copiar.
- Si el pedido no trae teléfono, se usa el de la ficha del cliente en el portal (por su perfil o por su RUT).
- Se actualiza al corregir la dirección, el contacto o el teléfono en la tarjeta.
- Si falta la dirección o el contacto, lo dice en rojo.

**El texto para que Claude arme la ruta**
- Cada pedido lleva su **dirección de despacho** y **quién recibe con su teléfono** (el del pedido o, si no trae, el de la ficha del cliente).
- Cada parada que devuelve Claude incluye la línea «📞 Recibe: nombre · teléfono».
- La lista de pedidos para armar la ruta muestra también el teléfono de la ficha cuando el pedido no lo trae.

No cambian la base ni el Worker.

## Instalación

1. En GitHub, sube y reemplaza las 9 pantallas: `index.html`, `admin.html`, `bodega.html`, `bodeguero.html`, `produccion.html`, `compras.html`, `kpi.html`, `maquinas.html` y `planner.html`. Sube también `CAMBIOS-v76.md` y la carpeta `pruebas/`.
2. Abre el panel con recarga forzada (Ctrl+Shift+R).

## Probar

1. Abre un pedido, aprieta «➕ Agregar producto del catálogo» y después «Cerrar»: el panel se cierra.
2. Arriba de la tarjeta deben verse la dirección de despacho y quién recibe con su teléfono.
3. En Rutas, genera el texto para Claude: cada pedido debe traer «Dirección de despacho» y «Recibe: nombre · Teléfono».

## Pruebas

- `npm test`: 117 pruebas del Worker (sin cambios).
- `npm run test:pantallas`: 223 pruebas en navegador. Las nuevas revisan que «Cerrar» cierre el panel de agregar, la dirección y quién recibe arriba de la tarjeta (con el teléfono de la ficha cuando el pedido no lo trae), la dirección y el teléfono en el texto de la ruta, y que la regla general de ocultar esté en las 9 pantallas.
