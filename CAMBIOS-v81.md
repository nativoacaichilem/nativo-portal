# v81 · Anular pedidos con su razón, y el stock que se mueve solo

## Anular

- La ficha de un pedido ya no dice «Eliminar»: dice **✕ Anular**. Pide la razón (obligatoria) y permite agregar un detalle, quién lo anula y el N° de la nota de crédito.
- Si el pedido ya había descontado stock, **se revierte cada movimiento** en la misma operación: vuelve a la bodega de donde salió. Si no había descontado, no se mueve nada.
- Los anulados quedan en la pestaña nueva **Anulados**: razón, quién, cuándo, y un resumen de por qué se anula. Se descargan en Excel como los entregados.
- Los que tenían factura aparecen primero como **«Falta la nota de crédito»** hasta que se escribe el número (o «No lleva»).
- Un anulado no cuenta en rutas, avisos, traslados ni indicadores.
- **Reactivar** lo devuelve a la lista. Si su factura ya tiene nota de crédito, vuelve a Por documentar para emitir una nueva. Lo que pasó queda en la nota interna.
- Solo un pedido ya anulado se puede eliminar para siempre.
- Si estaba asignado a alguien que reparte, en su link aparece «Pedido anulado: no lo entregues» durante tres días. No ve la razón.
- «Anular» en Devueltos ahora también guarda la razón, en vez de borrar el pedido.

## Stock

- Un pedido **descuenta su stock solo al pasar a En ruta o a Entregado**, una sola vez. Antes, solo al marcarlo Entregado desde el panel.
- Da lo mismo quién lo mueva: la oficina, el encargado de bodega («Salió») o quien reparte desde su link.
- Sale de la bodega elegida para cada producto en Por despachar. Sin elegir, de la de quien lo entrega; si no tiene, de la del camión.
- Si vuelve a una etapa anterior, el stock vuelve. Si se cambia quién lo entrega con el pedido ya afuera, sale de la otra bodega.
- **No se descuenta** una venta sin factura (se descuenta al escribirla) ni un pedido con un producto que no existe en Bodega. El pedido se mueve igual y queda con su botón 📦.
- Los traslados siguen registrándose al recibirlos en Bodega › Traslados, y las tareas no mueven stock.
- Corregido: los avisos de «no se descontó bodega» salían en la pestaña Clientes y no se veían desde Pedidos.

## Instalación, en este orden

1. **SQL (Supabase):** `sql/v81-anular-y-stock.sql`, después del de la v80. No cambia pedidos ni saldos.
2. **Worker (Cloudflare):** `worker.js`. `/salud` debe decir `v81`.
3. **Pantallas (GitHub):** `admin.html`, `bodega.html`, `bodeguero.html`, `kpi.html` y `repartos.html`.

Todo el equipo debe recargar con Ctrl+Shift+R. Una página abierta desde antes no puede descontar dos veces ni revivir un anulado: la base y el Worker lo rechazan.

## Si algo sale mal

Vuelve a poner el Worker y las pantallas de la v80. El SQL no hay que deshacerlo. Ojo: la v80 no conoce los anulados y los mostraría en Por documentar.

## Pruebas hechas

- SQL en PostgreSQL 16: 30 pruebas, repetido tres veces, y seis personas marcando el mismo pedido a la vez.
- Worker: 123 pruebas. Pantallas en Chrome, a 390, 950 y 1360 px: 225 pruebas. Con datos inventados.
