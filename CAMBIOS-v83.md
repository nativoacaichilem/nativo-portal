# v83 · Jessie maneja su bodega, y lo que entra por un link queda asignado

## Lo que se pide en un link queda a nombre de su encargado

- Cada link de compra tiene **Quién entrega**. El pedido llega ya asignado a esa persona: le aparece al tiro en su ventana y sale de su bodega.
- El link de Pichilemu queda con Jessie y el de San Vicente con Gabriela. En un link nuevo se elige al crearlo.
- Se puede cambiar a mano en cada pedido, como siempre. Si el encargado está desactivado, el pedido entra sin nadie y la oficina lo elige.
- El portal general no asigna a nadie.
- **Retiros:** lo que el cliente va a buscar donde Jessie aparece en la tarjeta de Jessie y se descuenta de su bodega. Antes salía en «Retiros en oficina» y se descontaba de la nuestra. No se puede subir a un camión, y en su ventana el botón es «Ya lo retiró».

Lo que sigue es solo para Jessie. Gabriela, Toño y los choferes no ven nada nuevo en su ventana.

## En el link de reparto de Jessie: «Mi bodega»

Su ventana ahora tiene dos secciones: **Pedidos** (la de siempre) y **Mi bodega**.

- **Lo que hay:** cada producto con su stock, cuánto está comprometido en pedidos que no salen y cuánto queda libre. Lo que está por acabarse va primero. Si le falta producto para sus pedidos, lo dice.
- **Tomar inventario:** escribe lo que contó y ve la diferencia al tiro. Lo que viene en caja se cuenta en cajas y sueltas. Lo que deja en blanco no cambia. Antes de guardar muestra un resumen.
  - Parte con lo que se vende en su link más lo que tiene o ha tenido. Lo demás lo agrega con un buscador.
  - Si se cierra o se recarga la página, sigue donde iba.
  - Si mientras cuenta sale o llega producto, no guarda nada y pide contar de nuevo solo lo que se movió.
  - Queda en Bodega › Conteos como «Inventario PICHILEMU …», a su nombre, con el antes y el después.
- **Alertas:** elige con cuánto avisar en cada producto. Son los mismos mínimos de Bodega › Mínimos y alertas: lo que cambia uno lo ve el otro. La alerta se ve al abrir la página; no manda mensajes.

## En el link de compra de Jessie

- Cada producto dice «Quedan 14», «Quedan 2 cajas» o «Sin stock por ahora».
- El número es lo que hay en su bodega menos lo ya pedido y todavía no despachado. Un pedido que entra por su link cuenta desde que llega.
- **No es un tope.** Si el cliente pide más, se le avisa que Jessie le confirma el resto, y el pedido entra igual.
- Aparece después del primer inventario. Antes, su bodega está en cero y diría «sin stock» en todo.
- «Agotado» y «Oculto» del catálogo siguen mandando.

## En el panel

- **Choferes › Editar:** casilla «Maneja el stock de su bodega». En la lista dice cuándo tomó su último inventario.
- **Portal de clientes › Links de compra › Editar datos:** «Quién entrega» y la casilla «El cliente ve cuánto queda de cada producto».
- Las dos casillas piden una bodega propia y vienen encendidas solo para Jessie.
- Corregido: el aviso «Falta cargar el stock de partida» no aparecía nunca, y «Ocultar lo que su bodega no tiene» no encontraba nada que ocultar.

## Quién puede qué

El link de Jessie ahora también cambia su stock. Solo toca su bodega: cuál es lo decide el panel, no la página. Si el link se filtra, se cambia en Choferes › Cambiar link.

## Instalación, en este orden

1. **SQL (Supabase):** `sql/v83-bodega-propia.sql`, después del de la v82. No cambia pedidos ni saldos.
2. **Worker (Cloudflare):** `worker.js`. `/salud` debe decir `v83`.
3. **Pantallas (GitHub):** `admin.html`, `index.html` y `repartos.html`.

## Si algo sale mal

Apaga las dos casillas y deja «Quién entrega» en blanco: todo queda como en la v82. O vuelve a poner el Worker y las pantallas de la v82; el SQL no hay que deshacerlo.

## Pruebas hechas

- SQL en PostgreSQL 16: 24 pruebas, repetido tres veces.
- Worker: 187 pruebas. Pantallas en Chrome, a 390, 950 y 1360 px: 358 pruebas. Con datos inventados.
