# v75 · Pedidos de solo muestras y ajuste de bodega al cambiar un pedido

## Qué cambió

**Un pedido de solo muestras no pasa por facturación**
- Si todas las líneas de un pedido están marcadas como muestra, va directo a **«Por despachar»**, como las tareas, y en el panel se ve como entrega sin cobro.
- Basta un producto vendido para que el pedido vaya a **«Por facturar»**. Un mismo pedido puede tener productos vendidos y muestras.
- Al entregarlo, se descuenta de bodega sin pedir factura, cada línea con el motivo «Muestra».
- En el portal del bodeguero, un pedido de solo muestras queda «entregado» al volver, no «entregado sin facturar».

**Cambiar un pedido ya descontado ajusta la bodega al instante**
- Se pueden sumar o quitar productos en cualquier momento.
- Mientras el pedido va en ruta todavía no se ha descontado nada: al marcarlo Entregado se descuenta lo que diga en ese momento.
- Si el pedido ya descontó bodega, al guardar la tarjeta se anota sola la diferencia, sin botón:
  - Lo que se suma sale de la bodega elegida para ese producto, como venta (con la factura del pedido) o como muestra.
  - Lo que se quita vuelve a la bodega de donde salió, con el motivo «Devolución de ruta».
- Si un pedido ya entregado nunca se había descontado, al cambiarlo se descuenta entero.
- Igual que el descuento al entregar, va todo o nada: si un producto no calza con bodega o falta la factura para lo que se suma como venta, no se anota nada y un aviso dice por qué.

No cambian la base ni el Worker.

## Instalación

1. En GitHub, sube y reemplaza `admin.html` y `bodeguero.html`. Sube también `CAMBIOS-v75.md` y la carpeta `pruebas/`.
2. Abre el panel con recarga forzada (Ctrl+Shift+R).

## Probar

1. Crea un pedido con «Nuevo pedido» que tenga solo muestras: debe aparecer en «Por despachar», sin pasar por «Por facturar».
2. Abre un pedido ya entregado, súmale o quítale un producto y guarda: en Bodega › Movimientos deben aparecer la salida o la devolución de ese pedido.

## Pruebas

- `npm test`: 117 pruebas del Worker (sin cambios).
- `npm run test:pantallas`: 208 pruebas en navegador. Las nuevas revisan que un pedido de solo muestras vaya a «Por despachar» y uno con un producto vendido a «Por facturar», que el de solo muestras se descuente sin factura como muestra, que al cambiar un pedido entregado desde su tarjeta se anoten solas la salida de lo sumado y la devolución de lo quitado (a la bodega de donde salió) y que el bodeguero no lo deje «sin facturar».
