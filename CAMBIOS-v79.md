# v79 · Links de compra, repartos por zona, guía de despacho y un solo menú

## Qué cambió

**«Por facturar» ahora es «Por documentar»**
- Nada pasa a «Por despachar» sin su documento. La venta lleva factura, como siempre. Muestras, traslados, producción, tareas y mermas llevan **guía de despacho**, y esperan en la misma lista, por orden de llegada.
- La guía se emite en Bsale y su número se escribe en la fila (Enter), igual que la factura. Una tarea o una merma que no mueve producto se marca **No lleva guía**.
- La tarjeta del pedido trae el N° de guía. En una venta es opcional.
- El número se puede buscar, sale en las descargas y en el prompt de ruta, y queda en el libro de bodega como «Guía 123».
- Si se pasa a «En ruta» o «Entregada» algo sin guía, el panel lo advierte. En ruta se ve en rojo.
- **Encargado de bodega:** lo que no tiene factura o guía se ve, pero no se puede cargar. Una tarea no espera nada.
- **Repartos:** la primera etapa también se llama «Por documentar». Una muestra sin guía no se puede mover.
- **Bodega:** el traslado agendado muestra si le falta la guía y no se registra sin ella. Un traslado directo o una salida que no es venta ni pérdida también la piden.

**Un solo menú**
- Las seis pantallas de oficina tenían hasta tres menús: módulos, secciones y pestañas. Queda uno: la barra lateral. En pantallas angostas se guarda y se abre con ☰.
- Va en el orden del trabajo: Día a día, Bodega, Clientes, y «Análisis y ajustes» plegado.
- Las pestañas dentro de una página tienen un solo formato en todas partes.
- «Actualizar», «Salir» y el nombre de quien usa el panel están siempre en el mismo lugar, abajo en el menú. El nombre es uno solo para todas las pantallas.
- Pedidos: una sola barra (buscar, tipo, entrega, semana, filtros, nuevo pedido). La semana se abre sola en «Por despachar». El corte de bodega y la descarga están en Filtros. El tipo va al lado del nombre y se fue la columna Estado donde la pestaña ya lo dice.
- Los textos largos de ayuda quedaron plegados en «Cómo funciona».

**Portal de clientes › 🔗 Links de compra (nuevo)**
- Se crean, editan, desactivan y eliminan links. Cada uno tiene nombre, quién atiende, zona y **su propio catálogo** (disponible, agotado u oculto), que parte como copia de otra lista.
- Con una zona fija, todo lo que entre por el link cae en el reparto de esa zona. Sin zona fija, sale de la comuna del cliente.
- Eliminar un link no toca los pedidos que entraron por él: siguen diciendo su nombre.
- Los links de Pichilemu que ya existen se copian con el mismo código. Los clientes que los tienen guardados no notan nada. El de Gabriela queda como «San Vicente».
- Los precios siguen siendo los mismos en todos los links.

**🛵 Repartos por zona (nuevo, en la barra lateral)**
- Cada persona que reparte tiene un link privado, `repartos.html#<código>`, con los pedidos de sus zonas en cuatro etapas: por documentar, por despachar, en ruta y entregado.
- Desde ahí los pasa a **en ruta** o **entregado**, y **de vuelta**. Al entregar puede anotar quién recibió.
- Un pedido **sin factura ni guía se ve, pero no se mueve**: si saliera de «pendiente» desaparecería de «Por documentar» y quedaría sin su papel.
- No ve otras zonas, ni el RUT, los montos o la nota interna. No puede cambiar ningún otro dato.
- Si el link se filtra, **Cambiar link** le da uno nuevo y el anterior deja de servir.
- La página muestra cuántos pedidos tiene cada reparto en cada etapa, cuándo abrió su lista por última vez, los pedidos abiertos sin zona y los que parecen estar en la zona equivocada.

**Pedidos**
- Cada pedido dice por qué link entró. Todo llega a «Por documentar», venga de donde venga.
- La zona se pone sola al entrar el pedido. Si no se puede deducir, se elige en la misma fila.
- «Por despachar» y «En ruta» separan lo de cada reparto de lo nuestro, y hay un filtro **Entrega: todos / nosotros / cada reparto**.
- Lo que movió un reparto dice quién y a qué hora.
- Si a un pedido de otro reparto se le asigna un camión nuestro, manda el camión: el reparto lo ve, pero no lo puede marcar.

**Bodega**
- Lo que un reparto marca Entregado **no descuenta bodega solo**. El panel lo avisa arriba de la lista con un botón que descuenta todo junto.
- **Gabriela, Jessie y Toño tienen stock propio.** Lo que entrega cada uno se descuenta de su bodega, y el stock de referencia del catálogo de su link es el de esa bodega. El SQL usa la bodega que ya exista (por ejemplo, «Bodega Pichilemu») y crea las que falten.
- Antes, lo de Pichilemu se descontaba de la bodega del camión.
- Para reponerles, agenda un traslado desde la Oficina a su bodega (Bodega › Traslados).
- Si un pedido de su zona va en un camión nuestro, sale de la bodega del camión.
- En Bodegas y productos se fueron «Vendedoras de Pichilemu» y su bodega de referencia: ahora están en las dos páginas nuevas.

**Corregido de paso**
- Al abrir el panel con `#pedidos` en la dirección y escribir la clave, las zonas quedaban en las cuatro de respaldo y los pedidos decían «no existe» toda la sesión.
- Al pasar de otra pantalla a Rutas, Clientes o Producción, la lista salía vacía hasta apretar Actualizar.
- Al pasar de otra pantalla a Traslados, pedía la clave de nuevo.
- La tarjeta de un traslado no se abría desde Pedidos.
- Un pedido creado a mano con su número de factura quedaba igual en la lista de lo que falta facturar.
- El encargado no podía marcar como subida una tarea: volvía a la oficina como «no subió».

## Instalación, en este orden

**0. Respaldo:** Bodegas y productos › Respaldo › Descargar respaldo.

**1. SQL (Supabase):** SQL Editor › New query › pega `sql/v79-links-y-repartos.sql` › Run. Abajo sale una tabla con los cuatro repartos, los links y cuántos pedidos van a «Por documentar» porque no tienen guía. Solo agrega: lo publicado sigue funcionando igual.

**2. Worker (Cloudflare):** Workers & Pages › `nativo-proxy` › Edit code › reemplaza todo por `worker.js` › Deploy. `https://nativo-proxy.mkitzing.workers.dev/salud` debe decir `v79`.

**3. Pantallas (GitHub):** sube `repartos.html` (nueva) y reemplaza `admin.html`, `index.html`, `bodega.html`, `bodeguero.html`, `compras.html`, `kpi.html`, `maquinas.html` y `planner.html`. Sube también `CAMBIOS-v79.md`, `README.md`, `package.json` y las carpetas `sql/` y `pruebas/`. Recarga forzada (Ctrl+Shift+R).

**4. Revisar:**
0. **Hazlo sin camiones cargándose.** Las muestras, traslados y tareas que hoy están en «Por despachar» sin guía van a aparecer en «Por documentar», aunque ya tengan camión, y el encargado no los puede cargar hasta que tengan su número.
1. Repartos por zona: que cada zona esté con quien corresponde. El SQL deja de Chillán al sur con Toño («Sur de Chile»), y Rancagua, Curicó y Talca en «Sur hasta Talca», que va en nuestros camiones. «Matanzas y Pichilemu» queda como «Matanzas y Navidad», también nuestra; Pichilemu es una zona nueva, la de Jessie. Las comunas se cambian en Zonas y comunas. Cómo estaba antes quedó en `respaldo_v79_zonas` y `respaldo_v79_zona_comunas`.
2. Si aparece «Parecen de otro reparto», pasa esos pedidos con su botón.
3. **Stock de partida:** cuenta lo que tiene hoy cada uno y anótalo en Bodega › Conteos, en su bodega. Repartos por zona avisa a quién le falta. Hazlo antes de descontar la primera entrega; si no, su stock parte en negativo.
4. Links de compra: revisa el catálogo de cada uno y crea los que falten.

**5. Mandar los links:** en Repartos, **Copiar link** de cada persona. Es privado: quien lo tenga ve los datos de sus clientes.

## Probar con un pedido

1. Pide por el link de Pichilemu. Debe llegar a «Por documentar» con «🔗 Pichilemu» y su zona.
2. Abre Repartos › Ver como lo ve: el pedido está en «Por documentar», sin botones.
3. Ponle la factura en el panel. Pasa a «Por despachar» y se puede poner en ruta y entregar.
4. En el panel aparece quién lo marcó, y arriba el aviso para descontar bodega.
5. Crea una muestra (Nuevo pedido › entrega sin cobro). Queda en «Por documentar»; ponle un N° de guía y pasa a «Por despachar».
6. Borra los pedidos de prueba desde su tarjeta.

## Si algo sale mal

- Las pantallas y el Worker: vuelve a poner los de la v78. El SQL no hay que deshacerlo.
- La lista anterior de vendedoras y su catálogo siguen guardados en `bod_config` (`vendedoras_pichilemu` y `portal_disponibilidad`). Los links creados después de la v79 no funcionan con las pantallas de la v78.

## Pruebas hechas

- SQL en PostgreSQL 16, con las zonas y bodegas reales: dos corridas seguidas, sin pisar cambios hechos entremedio, y con la configuración anterior vacía o mal escrita.
- Worker: 70 pruebas, y que el menú sea igual en las seis pantallas (`npm run test:v79`).
- Pantallas en Chrome, a 390, 950 y 1360 px: 172 pruebas (`npm run test:pantallas-v79`).
- Todo contra una base inventada con la misma forma. No se probó contra la base real.
