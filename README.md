# Plataforma Nativo Açaí

| Archivo | Quién lo usa | Para qué |
| --- | --- | --- |
| index.html | Clientes | Portal de pedidos: cliente nuevo o «ya tengo mis datos» (RUT), perfil con direcciones de despacho. Con `?l=<código>`, un link de compra con su propio catálogo (los antiguos `?pichilemu=<código>` siguen sirviendo) |
| repartos.html | Choferes y quien reparte | Los pedidos que le asignó la oficina, desde el celular: en ruta, entregado y de vuelta. Se abre con su link privado, `repartos.html#<código>`. Quien tiene `maneja_stock` (hoy, Jessie) ve además su bodega, toma inventario y fija sus alertas |
| admin.html | Oficina | Pedidos, rutas, clientes, producción, qué se puede pedir en cada link (Portal) y choferes |
| bodega.html | Oficina | Stock, movimientos, conteos y configuración (incluido el portal de clientes) |
| compras.html, maquinas.html, kpi.html, planner.html | Oficina | Compras, máquinas, indicadores, planificador |
| bodeguero.html | Encargado de bodega | Rutas y stock desde el celular. Carga solo lo que tiene factura o guía |
| produccion.html | Sala de producción | Lotes y materia prima |
| worker.js | Cloudflare | La única puerta a Supabase: permisos de cada clave y stock del portal |
| sql/ | Supabase | Cambios a la base, en orden de versión |
| pruebas/ | — | `npm run test:v79` (Worker) y `npm run test:pantallas-v79` (navegador, requiere Playwright). Usan una base inventada: no tocan la real |

El menú lateral es el mismo bloque en las seis pantallas de oficina (entre «MENÚ COMÚN» y «fin del menú común»): si cambias uno, cópialo a todos. `node pruebas/prueba_menu.mjs` avisa si quedó distinto.

Un pedido avanza por **documentar → asignar → asignados → en ruta → entregado**. «Asignado» es tener día y quién entrega, que queda en el pedido (`reparto_id`): Nosotros (la fila `propio` de `repartos`), alguien del equipo (sin `bodega_id`) o quien tiene su propia bodega. Si además se elige un camión, el pedido entra a la ruta de ese camión ese día (`bod_rutas`) y quien maneja va en la ruta.

El stock de un pedido lo mueve siempre el Worker (`stockDePedido`), lo cambie quien lo cambie: sale al pasar a En ruta o Entregado y vuelve si se devuelve o se anula. Las funciones de la base están en `sql/v81-anular-y-stock.sql`.

El stock que ve un cliente (links con `stock_visible`) es el saldo de la bodega del link menos lo comprometido (`productosDeBodega`), y solo si esa bodega ya se contó. Tomar inventario y fijar alertas desde un link pasa por `reparto_inventario` y `reparto_alertas` (`sql/v83-bodega-propia.sql`).

Un pedido que entra por un link queda asignado a `portal_links.reparto_id`. Un retiro asignado a alguien con bodega propia se retira con esa persona (`retiraCon`); los demás, en la oficina.

En un link con `por_unidad`, lo que viene en caja se pide por unidad o por caja. En el detalle va escrito `x3 un` o `x2 cajas`; sin medida son cajas. El saldo de bodega siempre está en unidades (`bod_productos.unidades_caja`).

Los cambios de cada versión están en `CAMBIOS-vNN.md`.
