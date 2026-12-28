# v84 · Unidad o caja en el link de Jessie

## En el link de compra de Jessie

- Lo que viene en caja trae un botón para elegir **Unidad** o **Caja**: Scoopable, Açaí Fused, Açaí Puro, barras y alfajores. Los baldes siguen igual.
- Parte en caja, como siempre, y dice a cuánto equivale: «2 cajas = 24 unidades».
- «Quedan…» cambia con lo elegido: «Quedan 2 cajas» o «Quedan 30 unidades». Si no hay una caja completa, lo dice y muestra las unidades.
- Se elige una medida por producto en cada pedido. Una caja y tres sueltas se piden como 15 unidades.
- La orden y la confirmación dicen «5 unidades» o «1 caja».
- Un precio publicado es el de la caja. Por unidad no se muestra precio: se confirma en la factura.

Los otros links y el portal general siguen solo por caja. Se enciende en Portal de clientes › Links de compra › Editar datos, «El cliente elige entre unidad y caja».

## En el panel y en la ventana de Jessie

- La cantidad va con su medida: **«5 un.»** destacado, o «1 caja». Antes el panel mostraba solo el número y un pedido en unidades se leía como cajas.
- También en la ficha, en «Copiar para facturar» y en las tarjetas de Asignados y En ruta.
- Una barra suelta no dice «Caja x12» en el nombre.
- En pedidos hechos a mano, las barras y alfajores ahora también se pueden pedir por unidad. Parten en caja.
- Corregido: en el celular, la zona y el chofer se montaban sobre el día en «Por documentar».

## En bodega

Las barras y los alfajores pasan a llevarse en unidades, como el Scoopable. Hasta la v83 «1» era la caja completa, y vender una barra habría descontado una caja. La cantidad de cajas es la misma: Koolar sigue con 1 caja de Best Caramelo y 9 de Best Frutos Rojos. Bodega las muestra como cajas más sueltas, y se cuentan igual.

## Instalación, en este orden

1. **SQL (Supabase):** `sql/v84-unidad-o-caja.sql`, después del de la v83. Si algún saldo no cuadra, no guarda nada.
2. **Worker (Cloudflare):** `worker.js`. `/salud` debe decir `v84`.
3. **Pantallas (GitHub):** `admin.html`, `index.html` y `repartos.html`.

## Si algo sale mal

Apaga la casilla del link y se vuelve a pedir solo por caja. El Worker y las pantallas de la v83 funcionan con este SQL ya corrido.

## Pruebas hechas

SQL en PostgreSQL 16: 8 pruebas, repetido tres veces. Worker: 197. Pantallas en Chrome, a 390, 950 y 1360 px: 395. Con datos inventados.
