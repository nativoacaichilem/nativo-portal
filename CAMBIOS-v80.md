# v80 · Quién entrega se elige en cada pedido

## Qué cambió

- **Quién entrega se elige a mano**, pedido por pedido: Nosotros, Gabriela, Jessie, Toño o quien se cree en Repartos. Antes salía de la zona.
- Se elige en la fila (Por documentar y Por despachar), en la tarjeta del pedido o para varios a la vez con la barra de seleccionados.
- Si no se elige a nadie, lo entregan ustedes. **Todos los pedidos que ya existían parten así.**
- Cada persona ve en su link solo lo que le asignaron. Lo que entra por el link de Jessie o de Gabriela dice por dónde entró, pero no queda asignado solo.
- Pasarle a alguien un pedido que va en un camión nuestro pregunta primero y lo saca del camión.
- Los traslados, la producción y las mermas siempre los mueven ustedes.
- La **zona** queda solo para armar las rutas. Se sigue poniendo sola según la comuna y se puede corregir.
- Repartos ya no pide zonas ni avisa de pedidos «en otra zona».
- Cada link de compra elige qué bodega mira como stock de referencia. Parte con la misma que tenía.

## Instalación, en este orden

1. **SQL (Supabase):** `sql/v80-quien-entrega.sql`. Agrega una columna a los pedidos y otra a los links. Se corre después del de la v79.
2. **Worker (Cloudflare):** `worker.js`. `/salud` debe decir `v80`.
3. **Pantallas (GitHub):** `admin.html`, `repartos.html`, `bodega.html`, `compras.html`, `kpi.html`, `maquinas.html` y `planner.html`.

## Si algo sale mal

Vuelve a poner el Worker y las pantallas de la v79. El SQL no hay que deshacerlo: las zonas de cada reparto siguen guardadas en `repartos.zonas`.

## Pruebas hechas

- SQL en PostgreSQL 16, dos corridas seguidas, sin pisar cambios.
- Worker: 75 pruebas. Pantallas en Chrome, a 390, 950 y 1360 px: 178 pruebas. Con datos inventados.
