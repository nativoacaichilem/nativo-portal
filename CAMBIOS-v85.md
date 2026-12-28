# v85 · Nosotros entregamos, con el equipo adentro

## Por qué

Para pasar a Asignados un pedido necesita día y quién lo entrega, pero «Nosotros» no estaba en la lista. La única salida era crear a Álvaro como chofer, con su ficha y su link, igual que Gabriela o Jessie. Lo que ya tenía día se quedaba pegado en Por asignar.

## Asignar

- «Nosotros» es la primera opción en todas partes: en la fila, al costado, en la ficha y en la barra de seleccionados. **Día + Nosotros = Asignados.** No crea nada ni pide camión.
- Decir **quién va** (Álvaro, Michael, Martín) y **en qué camión** es opcional. Se puede hacer al asignar o después, en Asignados, con «Poner en un camión». Hace falta solo para mandárselo a bodega.
- Si hay pedidos que ya tienen día y les falta quién entrega, un aviso arriba de la lista los deja todos en Nosotros con un clic, o los marca para elegir a otra persona. Cada uno conserva su día.
- Un camión sin nombre se suma a la ruta que ya esté armada en ese camión. «Mandar a bodega» sí pide quién va.
- Traslados, producción y mermas también van con Nosotros.

## Choferes

- **Nosotros** es una sola ficha con el equipo adentro. Agregar a alguien es escribir su nombre; tocarlo permite cambiar su camión habitual o quitarlo. Lo que tenía por entregar queda en Nosotros.
- Nosotros no se puede desactivar ni eliminar.
- Quienes tienen su propia bodega (Gabriela, Jessie, Toño) siguen igual, con su ficha y su link. Se agregan con «+ Persona con su propia bodega».
- En Links de compra también se puede elegir Nosotros como quien entrega.
- El link de Nosotros muestra lo de todo el equipo.

## Instalación, en este orden

1. **SQL (Supabase):** `sql/v85-nosotros.sql`, después del de la v84. Deja en la lista a Álvaro (Camión 1), Michael y Martín (Camión 2) y les pone las rutas donde su nombre estaba escrito a mano. No cambia pedidos.
2. **Worker (Cloudflare):** `worker.js`. `/salud` debe decir `v85`.
3. **Pantallas (GitHub):** `admin.html` y `bodega.html`.

## Si algo sale mal

Vuelve a poner el Worker y las pantallas de la v84. El SQL no hay que deshacerlo. Con el panel de la v84, lo asignado a Nosotros sin camión se ve en Por asignar, con su día.

## Pruebas hechas

SQL en PostgreSQL 16: 9 pruebas, repetido tres veces. Worker: 204. Pantallas en Chrome, a 390, 950 y 1360 px: 426. Con datos inventados.
