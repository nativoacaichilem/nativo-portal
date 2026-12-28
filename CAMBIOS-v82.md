# v82 · Por asignar, Asignados y choferes

## El camino de un pedido

**Por documentar → Por asignar → Asignados → En ruta → Entregados** (y al costado, Devueltos y Anulados). «Por despachar» se partió en dos.

- **Por asignar:** tiene su factura o guía y le falta el día o el chofer. Se ordena por zona. Se marcan varios y a la derecha se elige el día y el chofer, o se hace de a uno en su fila. Con los dos pasa solo a Asignados.
- **Asignados:** una tarjeta por chofer, separadas por día. Cada una dice cuántos pedidos y cajas lleva, y tiene «Mandar a bodega», «Pasar a En ruta», «Cambiar» y «Total a cargar». Lo que no salió su día se ve en rojo.
- **En ruta:** las mismas tarjetas, con «✔ Entregado» en cada pedido.
- **Entregados:** separados por día.
- Un retiro en oficina no pide chofer, solo el día.

## Choferes

- «Repartos» ahora se llama **Choferes** y junta a todos: los que salen en los camiones, y Gabriela, Jessie y Toño.
- Se crean ahí mismo o desde Por asignar con «＋ Nuevo chofer»: nombre y en qué sale (Camión 1, Camión 2 o su vehículo). Propone los nombres que ya se escribieron en las rutas del último mes.
- El camión es el habitual: al asignar se puede elegir otro.
- Al asignar a un chofer de camión, la ruta de ese día se crea sola. Si su camión ya salió, queda como un segundo viaje. Dos choferes en el mismo camión son dos rutas.
- Cada chofer tiene su link privado, con lo que va en su camión. Usarlo es opcional.
- Traslados, producción y mermas solo los llevan choferes que salen de nuestra bodega.

## Otros

- La bodega de cada producto se sigue eligiendo, ahora plegada en «Sale de…» (Por asignar) y en la flecha de cada pedido (Asignados).
- En Rutas, armar la ruta de un camión quedó plegado: se usa para dejarle una nota a bodega.
- Lo que estaba en una ruta de camión aparece en Asignados tal como estaba.

## Instalación, en este orden

1. **SQL (Supabase):** `sql/v82-choferes.sql`, después del de la v81. No cambia pedidos.
2. **Worker (Cloudflare):** `worker.js`. `/salud` debe decir `v82`.
3. **Pantallas (GitHub):** `admin.html`, `bodega.html`, `compras.html`, `kpi.html`, `maquinas.html`, `planner.html` y `repartos.html`.

## Si algo sale mal

Vuelve a poner el Worker y las pantallas de la v81. El SQL no hay que deshacerlo.

## Pruebas hechas

- SQL en PostgreSQL 16: 11 pruebas, repetido tres veces.
- Worker: 134 pruebas. Pantallas en Chrome, a 390, 950 y 1360 px: 282 pruebas. Con datos inventados.
