// ══════════════════════════════════════════════════════════════
//  nativo-proxy — puerta entre el navegador y Supabase
//
//  Variables en Cloudflare → Settings → Variables:
//    SUPABASE_URL   https://qhslmbmnbrpaxdkrclxn.supabase.co   (opcional)
//    SUPABASE_KEY   la llave de Supabase                        SECRETO
//    ADMIN_TOKEN    la clave del panel, larga                   SECRETO
//    BODEGA_TOKEN   la clave del portal de bodega, distinta     SECRETO
//    PRODUCCION_TOKEN  la clave de la sala de producción        SECRETO
//                   Permisos acotados: ver `puedeBodega` y `puedeProduccion`.
//                   Sin una de ellas, ese portal no funciona y el resto sigue
//                   igual.
//    LIMITADOR      binding de Rate Limiting                    (opcional)
//
//  Diagnóstico: abre  /salud  en el navegador. Dice qué variables están
//  configuradas, sin revelar ninguna.
//
//  SI AGREGAS UN CAMPO AL FORMULARIO DEL PORTAL, agrégalo también a
//  CAMPOS_PUBLICOS. Si no, ese campo se descarta en silencio.
//
//  SI EL PORTAL SE MUEVE A OTRO DOMINIO, agrégalo a ORIGENES. Desde un
//  dominio que no esté en la lista, los pedidos se rechazan.
//
//  SI AGREGAS UNA PANTALLA NUEVA con tablas propias, agrégalas a TABLAS.
//  Sin eso el Worker responde 403 y la pantalla no pasa del login.
// ══════════════════════════════════════════════════════════════

const TABLAS = new Set([
  'pedidos', 'clientes', 'sucursales',
  // Zonas de reparto. Antes eran cuatro <option> escritos a mano en seis
  // selectores del HTML más un mapa comuna→zona en JavaScript: crear una zona
  // era editar el archivo y desplegarlo. Ahora son datos.
  'zonas', 'zona_comunas',
  'planner_perfiles', 'planner_tareas', 'planner_config',
  // ── bodegas ──
  'bod_bodegas', 'bod_productos', 'bod_motivos', 'bod_minimos', 'bod_movimientos',
  // vistas de solo lectura: saldos, cruce de ventas contra facturas y el
  // hueco a vigilar (pedidos despachados que no descontaron stock)
  'bod_saldos', 'bod_ventas', 'bod_ventas_por_factura', 'bod_pedidos_sin_descargo',
  'bod_cortesias',      // lo que se entregó sin cobrar, valorizado al costo
  'bod_config',         // ajustes del módulo (la fecha de corte del historial)
  // ── compras ──
  // La pizarra de solicitudes y el directorio de proveedores. `com_pizarra`
  // es una vista de solo lectura que junta la solicitud con el saldo del
  // producto y su proveedor preferido, para que la pantalla no tenga que
  // pedir tres cosas y cruzarlas a mano.
  'com_proveedores', 'com_producto_proveedor', 'com_solicitudes', 'com_pizarra',
  // ── propuestas del bodeguero ──
  // Lo que se anota en la bodega y espera aprobación. `bod_propuestas_abiertas`
  // es la vista con lo pendiente y el efecto que tendría en el saldo.
  'bod_propuestas', 'bod_propuestas_abiertas',
  // Las rutas de despacho: qué camión, qué día y qué chofer.
  'bod_rutas',
  // La nota de cada día: a qué ciudad se despacha.
  'agenda_dias',
  // Las líneas de un pedido: venta y muestra en la misma entrega.
  'pedido_lineas',
  // Las vendedoras de Pichilemu y su comisión.
  'vendedoras',
  // La sala de producción: lo que fabrica y hay que ir a buscar.
  'prod_lotes',
  // Las máquinas: modelos, unidades, colocaciones y precios ofrecidos.
  'maq_modelos', 'maq_unidades', 'maq_colocaciones', 'maq_precios',
  // v66 · lo que crean los clientes en el portal: sus datos de facturación y
  // sus direcciones de despacho. Aparte de `clientes` y `sucursales`.
  'portal_clientes', 'portal_direcciones',
  // v79 · los links de compra con su catálogo y quién reparte cada zona. Solo
  // con la clave de admin: `repartos` trae el código del link privado de cada
  // repartidor. La ventana de repartos no lee estas tablas: usa /reparto.
  'portal_links', 'repartos'
]);

const ORIGENES = [
  'https://nativoacaichilem.github.io'
];

// Lo único que el portal público puede escribir
const CAMPOS_PUBLICOS = {
  emp:      300,
  rut:      50,
  dir:      500,
  email:    200,
  contacto: 200,
  telefono: 60,
  detalle:  8000,
  fecha:    40,
  folio:    40,     // lo genera el portal; la base tiene índice único sobre él
  entrega:  20,     // 'despacho' o 'retiro'; se normaliza más abajo
  mensaje:  500,    // lo escribe el cliente. NO es `comentario`, que es interno
  // v65 · el código del link de compra. NO es una columna: el Worker lo cambia
  // por el nombre del link y `vendedora` antes de guardar, buscando
  // el código en la lista que mantiene la oficina. Así un cliente no puede
  // escribir el nombre de una vendedora a mano y asignarle una venta.
  pichilemu: 60,
  // v79 · lo mismo, con el nombre nuevo: el código de cualquier link de compra.
  link: 60,
  // v66 · el RUT del perfil y la dirección elegida. Tampoco son columnas: el
  // Worker los cambia por los datos guardados del cliente (empresa, RUT,
  // dirección, contacto), así que lo que escriba el navegador no manda.
  portal_rut:       20,
  portal_direccion: 20,
  // v69 · la clave del perfil. Tampoco se guarda en el pedido: solo sirve
  // para comprobar que quien pide es la empresa dueña del perfil.
  portal_pin:       4
};

// Los dos únicos modos de entrega. Cualquier otro valor se trata como despacho.
const ENTREGAS = new Set(['despacho', 'retiro']);

// Campos secundarios: si vienen con un tipo raro se descartan en vez de
// rechazar el pedido. En `emp` o `detalle` un tipo inesperado significa que la
// petición está mal armada y conviene rechazarla; en estos, no vale perder una
// venta por un dato accesorio.
const CAMPOS_OPCIONALES = new Set(['folio', 'entrega', 'mensaje', 'pichilemu', 'link', 'portal_rut', 'portal_direccion', 'portal_pin']);

// Lo que el portal público NO decide, pase lo que pase.
//
// `tipo` está acá y no en CAMPOS_PUBLICOS a propósito: un cliente no puede
// declarar su propio pedido como "entrega sin venta". Eso lo decide el panel.
const CAMPOS_FORZADOS = {
  tipo:           'venta',
  razon:          '',
  estado:         'pendiente',
  zona:           '',
  factura_num:    '',
  factura_nombre: '',
  comentario:     '',
  // `null` y no '': desde que es una columna de fecha, la base rechaza el
  // texto vacío. Con '' TODOS los pedidos del portal habrían fallado al
  // correr la migración.
  fecha_entrega:  null,
  hora_entrega:   '',
  recibe:         ''
};

const MAX_BODY = 100 * 1024;   // 100 KB
const METODOS  = new Set(['GET', 'POST', 'PATCH', 'DELETE']);

// Estados que por norma NO pueden llevar cuerpo. PostgREST devuelve 204 al
// editar y al borrar; construir una Response con cuerpo aquí lanza excepción.
const SIN_CUERPO = new Set([101, 204, 205, 304]);

// Freno de respaldo, por si no está configurado el binding LIMITADOR.
// Vive en la memoria del isolate: Cloudflare los crea y descarta, así que no
// es un muro, es un tope contra el envío repetido y el script tonto. El freno
// de verdad es LIMITADOR. Generoso a propósito: un cliente real jamás manda
// doce pedidos en un minuto, pero rechazar uno legítimo cuesta una venta.
const TOPE_POR_MINUTO = 12;
const VISTOS = new Map();   // ip -> número[] con marcas de tiempo

// El mismo freno para la consulta de disponibilidad del portal, con su propia
// cuenta y un tope más alto: compartir la cuenta con los pedidos haría que
// abrir el catálogo varias veces le quitara a alguien la posibilidad de comprar.
const TOPE_STOCK_POR_MINUTO = 60;
const VISTOS_STOCK = new Map();

function frenoEn(mapa, tope, ip) {
  const ahora = Date.now();
  const marcas = (mapa.get(ip) || []).filter(t => ahora - t < 60_000);
  marcas.push(ahora);
  mapa.set(ip, marcas);
  if (mapa.size > 5000) {             // no dejar que la memoria crezca sola
    for (const [k, v] of mapa) {
      if (!v.length || ahora - v[v.length - 1] > 60_000) mapa.delete(k);
      if (mapa.size <= 2500) break;
    }
  }
  return marcas.length <= tope;
}
const frenoLocal = ip => frenoEn(VISTOS, TOPE_POR_MINUTO, ip);

// v66 · el perfil de cliente del portal. Buscar por RUT tiene su propio tope,
// y crear o quitar direcciones uno más bajo: nadie crea veinte direcciones
// en un minuto, y así probar RUT al azar o llenar un perfil de basura deja de
// ser gratis.
const TOPE_PERFIL_POR_MINUTO   = 30;
const TOPE_CAMBIOS_POR_MINUTO  = 12;
const VISTOS_PERFIL  = new Map();
// v79 · la ventana de repartos se actualiza sola una vez por minuto.
const TOPE_REPARTO_POR_MINUTO = 90;
const VISTOS_REPARTO = new Map();
const VISTOS_CAMBIOS = new Map();

// ── helpers ───────────────────────────────────────────────────
const origenConocido = origin => !!origin && ORIGENES.includes(origin);

function cors(origin) {
  const h = {
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Admin-Token',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  };
  if (origenConocido(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(origin) }
  });
}

// Comparación en tiempo constante: no revela el token carácter por carácter
function igualSeguro(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function esAdmin(req, env) {
  const enviado = req.headers.get('X-Admin-Token');
  return !!env.ADMIN_TOKEN && !!enviado && igualSeguro(enviado, env.ADMIN_TOKEN);
}

// ── la clave de bodega ────────────────────────────────────────
//
// Variable BODEGA_TOKEN en Cloudflare. Si no está configurada, el portal del
// bodeguero simplemente no funciona y nada más cambia.
//
// POR QUÉ EXISTE. La clave de admin abre todo: pedidos, clientes, planner, y
// borrar productos o revertir movimientos. Darle esa clave a quien trabaja en
// la bodega es darle la llave maestra, y no hay forma de quitársela a él sin
// cambiársela a todos.
//
// Los permisos se verifican ACÁ y no en la pantalla. Una pantalla se saltea
// con la consola del navegador en diez segundos; el Worker no.
function esBodega(req, env) {
  const enviado = req.headers.get('X-Admin-Token');
  return !!env.BODEGA_TOKEN && !!enviado && igualSeguro(enviado, env.BODEGA_TOKEN);
}

// ── la clave de la sala de producción ──
//
// Variable PRODUCCION_TOKEN en Cloudflare. Sin ella ese portal no funciona y
// nada más cambia.
//
// Una clave aparte y no la de bodega: hacen trabajos distintos y ven cosas
// distintas. Producción no tiene nada que ver con las rutas ni con los
// pedidos de clientes, y el bodeguero no fabrica.
function esProduccion(req, env) {
  const enviado = req.headers.get('X-Admin-Token');
  return !!env.PRODUCCION_TOKEN && !!enviado && igualSeguro(enviado, env.PRODUCCION_TOKEN);
}

// Lo que producción puede leer: el catálogo, sus lotes y sus pedidos de
// materia prima. No ve pedidos de clientes, ni rutas, ni el directorio.
const PRO_LEE = new Set([
  'bod_productos', 'bod_bodegas', 'bod_saldos', 'prod_lotes', 'pedidos'
]);

// Lo que puede crear: lotes y pedidos de materia prima.
const PRO_CREA = new Set(['prod_lotes', 'pedidos', 'bod_productos']);

// Lo único que puede traer un pedido suyo. Sin esta lista podría crear un
// pedido a un cliente con número de factura.
const PRO_CAMPOS_PEDIDO = new Set([
  'emp', 'dir', 'detalle', 'tipo', 'turno', 'fecha', 'fecha_entrega', 'hora_entrega',
  'entrega', 'estado', 'comentario', 'prioritario', 'encargado', 'zona'
]);

function puedeProduccion(metodo, tabla, cuerpo, search) {
  if (metodo === 'GET') {
    if (!PRO_LEE.has(tabla))
      return 'Desde el portal de producción no se puede leer esa información.';
    // Los pedidos solo los suyos: sin el filtro, la clave serviría para
    // bajarse los cuatrocientos con sus facturas y direcciones.
    if (tabla === 'pedidos' && !/[?&]tipo=eq\.produccion/.test(search))
      return 'Desde el portal de producción solo se ven los pedidos de materia prima.';
    return null;
  }
  if (metodo === 'DELETE')
    return 'Desde el portal de producción no se puede borrar nada.';

  if (metodo === 'POST') {
    if (!PRO_CREA.has(tabla))
      return 'Desde el portal de producción no se puede crear eso.';
    const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
    if (tabla === 'pedidos') {
      for (const f of filas) {
        if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
        for (const k of Object.keys(f))
          if (!PRO_CAMPOS_PEDIDO.has(k))
            return `Un pedido de materia prima no puede traer "${k}".`;
        if (f.tipo !== 'produccion')
          return 'Desde el portal de producción solo se piden materias primas.';
      }
    }
    if (tabla === 'bod_productos') {
      // Un producto nuevo nace marcado para revisión: el nombre es la llave
      // que une producción, bodega y pedidos, y si se escribe mal se rompe
      // en silencio. La oficina lo revisa antes de publicarlo.
      for (const f of filas) {
        if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
        if (f.revisar !== true)
          return 'Un producto creado desde producción queda pendiente de revisión.';
      }
    }
    return null;
  }

  if (metodo === 'PATCH') {
    // Solo sus lotes, y solo mientras nadie los haya retirado. Después del
    // retiro el número ya no es suyo: lo confirmó quien lo recibió.
    if (tabla !== 'prod_lotes')
      return 'Desde el portal de producción solo se pueden corregir los lotes propios.';
    if (!/[?&]id=eq\.\d+/.test(search))
      return 'Hay que indicar cuál lote, de a uno.';
    const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
    // Fecha y turno NO están: el lote tiene un pedido de retiro enlazado y
    // producción no puede tocar pedidos. Si pudiera cambiar la fecha del
    // lote, los dos quedarían diciendo días distintos y el camión pasaría
    // cuando no corresponde.
    //
    // Mover el viaje es decisión de la oficina, que es quien sabe si el
    // camión está libre. Producción corrige la cantidad y la nota; para
    // cambiar el día, avisa.
    const permitidos = new Set(['declarada','medida','nota','producto_id','pedido_id']);
    for (const f of filas) {
      if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
      for (const k of Object.keys(f))
        if (!permitidos.has(k))
          return `Desde el portal de producción no se puede cambiar "${k}".`;
    }
    return null;
  }
  return 'Método no permitido desde el portal de producción.';
}

// ── lo que puede el encargado de bodega ──
//
// El rol cambió: antes solo confirmaba lo que la oficina ya había decidido,
// ahora se hace cargo de la bodega. Lleva el stock, arma las rutas y despacha.
//
// LA REGLA, que no es "facturado = administrable":
//
//   venta CON factura                la administra
//   lo que no es venta, CON guía     lo administra (producción va primero)
//   cualquiera sin su documento      solo lo ve
//
// Eso lo cuida la pantalla (v79). Acá se exige lo que no tiene vuelta: un
// traslado directo no se anota sin su guía de despacho.

// Lo que el bodeguero puede LEER.
//
// OJO: hoy incluye `clientes`, `sucursales` y el libro `bod_movimientos`. Una
// versión anterior los había sacado (cada pedido ya trae empresa, dirección y
// contacto copiados) y después volvieron. Cada tabla de esta lista es
// información que se lleva quien tenga la clave: si el portal del bodeguero
// deja de necesitar alguna, conviene sacarla.
const BOD_LEE = new Set([
  'bod_bodegas', 'bod_productos', 'bod_motivos', 'bod_saldos', 'bod_movimientos',
  'bod_propuestas', 'bod_rutas', 'bod_config',
  'prod_lotes',    // lo que hay que ir a buscar a la sala
  'pedidos', 'clientes', 'sucursales'
]);

// Ahora escribe en el libro. Un encargado de bodega cuya cuenta de stock
// espera aprobación no está llevando la cuenta: está pidiendo permiso para
// llevarla, y el stock queda siempre atrasado respecto de la realidad.
const BOD_CREA = new Set(['bod_movimientos', 'bod_propuestas', 'bod_rutas']);

// Qué movimientos puede anotar directo y cuáles quedan avisados.
//
// Se aplican solos los que tienen algo que los respalde: una salida contra un
// pedido, una entrada con documento, un traslado entre bodegas.
//
// Un AJUSTE es un conteo y una MERMA es una pérdida: son los únicos sin nada
// que los contraste, y donde un error se vuelve invisible. Se aplican igual
// —no le frenan el trabajo— pero quedan marcados para que la oficina los
// revise. La marca la pone el portal en la nota; acá lo que se exige es que
// una merma venga explicada.
function movimientoBodegaOk(f) {
  if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
  if (!['entrada','salida','traslado','ajuste'].includes(f.tipo))
    return 'Tipo de movimiento desconocido.';
  // Una merma sin explicación es un número que en un mes no le dice nada a
  // nadie, y es justo el dato que permite saber dónde se pierde producto.
  if (f.tipo === 'ajuste' && !String(f.nota || '').trim())
    return 'Un ajuste de conteo necesita una explicación.';
  if (f.tipo === 'traslado' && !String(f.doc || '').trim())
    return 'Un traslado necesita el número de su guía de despacho.';
  return null;
}

// Lo que puede traer una propuesta suya. `estado`, `resuelta` y
// `movimiento_id` NO están: eso lo decide quien aprueba, no quien propone.
const BOD_CAMPOS_PROPUESTA = new Set([
  'tipo', 'producto_id', 'bodega_id', 'bodega_destino_id', 'cantidad', 'medida',
  'motivo_id', 'doc', 'nota', 'quien', 'camion'
]);

// Lo que puede cambiar de un pedido.
//
// v64 · salida y vuelta de las rutas:
//   carga, cargado_en    lo que subió al camión. Se guarda al cargar y el
//                        stock se descuenta recién cuando bodega marca
//                        «Salió», para que un camión que no sale no deje el
//                        inventario corto.
//   devuelto_*           el pedido volvió (no salió el camión, no subió o no
//                        se entregó). Queda esperando que la oficina decida:
//                        bodega lo marca, pero no lo puede desmarcar.
const BOD_EDITA_PEDIDO = new Set(['estado', 'recibe', 'fecha_entrega', 'hora_entrega', 'ruta_id',
  'carga', 'cargado_en', 'devuelto_tipo', 'devuelto_motivo', 'devuelto_en']);
const BOD_ESTADOS = new Set(['en-ruta', 'entregado', 'entregado-sin-facturar']);
const BOD_DEVUELTOS = new Set(['no-salio', 'no-subio', 'no-entregado']);

// Y de una ruta: el chofer y el estado. La fecha y el camión no, porque eso
// ya es otra ruta. Desde la v64 también cuándo salió, cuándo volvió y, si no
// salió, por qué.
const BOD_EDITA_RUTA = new Set(['chofer', 'estado', 'notas', 'cerrada', 'bodega_id',
  'resultado', 'motivo', 'salio_en', 'volvio_en']);
const BOD_RESULTADOS = new Set(['salio', 'no-salio']);

// Devuelve null si puede, o el motivo del rechazo.
function puedeBodega(metodo, tabla, cuerpo, search) {
  if (metodo === 'GET')
    return BOD_LEE.has(tabla) ? null
      : 'Desde el portal de bodega no se puede leer esa información.';

  if (metodo === 'DELETE')
    return 'Desde el portal de bodega no se puede borrar nada. Si algo quedó ' +
      'mal anotado, avisa para que se corrija desde el panel.';

  if (metodo === 'POST') {
    if (!BOD_CREA.has(tabla))
      return 'Desde el portal de bodega no se puede crear eso.';
    const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
    if (!filas.length) return 'Cuerpo vacío.';

    if (tabla === 'bod_movimientos') {
      for (const f of filas) {
        const no = movimientoBodegaOk(f);
        if (no) return no;
      }
      return null;
    }
    if (tabla === 'bod_rutas') return null;

    // Propuestas: no puede traer nada que decida quien aprueba.
    for (const f of filas) {
      if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
      for (const k of Object.keys(f))
        if (!BOD_CAMPOS_PROPUESTA.has(k))
          return `Una propuesta no puede traer "${k}".`;
    }
    return null;
  }

  if (metodo === 'PATCH') {
    // De a uno. Una tanda entera cambiada desde la bodega es un error que
    // nadie quiso cometer.
    if (!/[?&]id=eq\.\d+/.test(search))
      return 'Hay que indicar cuál, de a uno.';
    const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo];

    if (tabla === 'pedidos') {
      for (const f of filas) {
        if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
        for (const k of Object.keys(f))
          if (!BOD_EDITA_PEDIDO.has(k))
            return `Desde el portal de bodega no se puede cambiar "${k}".`;
        if (f.estado !== undefined && !BOD_ESTADOS.has(f.estado))
          return `Desde el portal de bodega no se puede dejar un pedido en "${f.estado}".`;
        // Marcar devuelto, sí; desmarcarlo, no. Volver a meter un pedido al
        // flujo es lo que decide la oficina después de verlo.
        if (f.devuelto_tipo !== undefined && !BOD_DEVUELTOS.has(f.devuelto_tipo))
          return 'Desde el portal de bodega un pedido solo se marca como devuelto; ' +
            'la oficina decide qué hacer con él.';
        // La carga es la lista de lo que subió: o una lista, o nada.
        if (f.carga !== undefined && f.carga !== null && !Array.isArray(f.carga))
          return 'La carga de un pedido tiene un formato inesperado.';
      }
      return null;
    }

    if (tabla === 'bod_rutas') {
      for (const f of filas) {
        if (!f || typeof f !== 'object') return 'Cuerpo inválido.';
        for (const k of Object.keys(f))
          if (!BOD_EDITA_RUTA.has(k))
            // La fecha y el camión no se cambian: eso ya es otra ruta, y
            // mover una con pedidos adentro deja al camión yendo otro día.
            return `Desde el portal de bodega no se puede cambiar "${k}" de una ruta.`;
        if (f.resultado !== undefined && f.resultado !== null && !BOD_RESULTADOS.has(f.resultado))
          return `El resultado de una ruta no puede ser "${f.resultado}".`;
      }
      return null;
    }

    return 'Desde el portal de bodega solo se actualizan pedidos y rutas.';
  }
  return 'Método no permitido desde el portal de bodega.';
}

// ── freno contra la prueba de claves ──────────────────────────
//
// El límite de velocidad de más abajo solo cubre el portal público. Las
// peticiones con X-Admin-Token pasaban sin ningún tope, así que la clave se
// podía probar a toda velocidad contra el mismo GET que usa el login del
// panel. La comparación en tiempo constante impide adivinarla carácter por
// carácter, pero no impide probarla un millón de veces.
//
// Solo cuenta los intentos que TRAEN un token equivocado. Una petición sin
// token no es alguien probando la clave: es el portal, o un rastreador, y
// bloquear por eso dejaría al panel afuera sin razón.
//
// Igual que frenoLocal, esto vive en la memoria del isolate y Cloudflare los
// crea y descarta, así que no es un muro. Sube el costo lo suficiente como
// para que probar claves deje de ser gratis, que es lo que se busca.
const TOPE_CLAVES_MALAS = 10;
const VENTANA_CLAVES    = 15 * 60_000;   // 15 minutos
const FALLIDOS = new Map();              // ip -> número[] con marcas de tiempo

function clavesMalas(ip) {
  const ahora = Date.now();
  return (FALLIDOS.get(ip) || []).filter(t => ahora - t < VENTANA_CLAVES).length;
}

function anotarClaveMala(ip) {
  const ahora = Date.now();
  const marcas = (FALLIDOS.get(ip) || []).filter(t => ahora - t < VENTANA_CLAVES);
  marcas.push(ahora);
  FALLIDOS.set(ip, marcas);
  if (FALLIDOS.size > 5000) {            // no dejar que la memoria crezca sola
    for (const [k, v] of FALLIDOS) {
      if (!v.length || ahora - v[v.length - 1] > VENTANA_CLAVES) FALLIDOS.delete(k);
      if (FALLIDOS.size <= 2500) break;
    }
  }
}

// La URL del proyecto no es secreta, así que va por defecto: una variable
// menos que configurar. Igual se puede sobreescribir con SUPABASE_URL.
const URL_POR_DEFECTO = 'https://qhslmbmnbrpaxdkrclxn.supabase.co';

function llaves(env) {
  const url = env.SUPABASE_URL || env.SB_URL || env.SUPABASE_PROJECT_URL || URL_POR_DEFECTO;
  const key = env.SUPABASE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE ||
              env.SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || env.ANON_KEY || env.SB_KEY;
  return { url, key };
}

// Lectura directa a Supabase desde el propio Worker, con su llave. La usan el
// stock del portal y la búsqueda de vendedoras: lo que el portal necesita sin
// que el navegador lea esas tablas.
async function leerSB(SB_URL, SB_KEY, ruta) {
  const r = await fetch(`${SB_URL.replace(/\/$/, '')}/rest/v1/${ruta}`, {
    headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${SB_KEY}`, 'Accept': 'application/json' }
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${ruta.split('?')[0]}`);
  return r.json();
}

// ══════════════════════════════════════════════════════════════
//  DISPONIBILIDAD EN EL PORTAL DE CLIENTES (v65)
//
//  Qué se puede pedir lo decide la oficina, no un cálculo. Cada producto, en
//  cada portal (el general y cada link de compra), está:
//
//    disponible  se pide normal (lo que no está anotado)
//    agotado     se ve, apagado, con «No disponible por ahora»
//    oculto      no aparece en ese portal
//
//  El portal general y los pedidos a mano se guardan en bod_config, clave
//  `portal_disponibilidad`, como texto JSON:
//    {"general":{"granola zero":"agotado"},"panel":{"miel":"oculto"}}
//  v79 · cada link guarda la suya en su fila de `portal_links` (`catalogo`).
//  La llave de cada producto es su nombre en el catálogo, en minúsculas.
//
//  Así el cliente nunca choca con un tope a mitad del pedido: lo que ve al
//  entrar es lo que puede pedir.
//
//  El STOCK queda como referencia para la oficina (ruta /disponible, solo con
//  la clave de admin): el saldo de la bodega de cada portal menos lo que ya
//  está pedido y todavía no sale. Almafrigo y Golden Frost no cuentan.
// ══════════════════════════════════════════════════════════════

const normTxt = t => String(t == null ? '' : t).toLowerCase().trim().replace(/\s+/g, ' ');

// Los mismos nombres antiguos que conoce admin.html: los pedidos viejos los
// usan y también reservan stock.
const NOMBRES_ANTIGUOS = {
  'scoopable acai (caja)': 'Scoopable Acai',
  'acai fused (caja)':     'Acai Fused',
  'acai puro (caja)':      'Acai Puro'
};

// Igual que splitDet de admin.html: las líneas van separadas por coma seguida
// de mayúscula, porque los formatos llevan coma decimal ("3,6 L").
function separarDetalle(s) {
  if (!s || !String(s).trim()) return [];
  return String(s).split(/,\s*(?=[A-ZÁÉÍÓÚÑ])/).map(d => d.trim()).filter(Boolean);
}

// Igual que leerLinea de admin.html: "Nombre (formato) x3" son 3 cajas,
// "x3 cajas" también, "x5 un" son 5 unidades sueltas.
const RE_LINEA = /^(.*?)\s*\(([^)]*)\)\s*[x×]\s*([\d.,]+)\s*(cajas?|un|unidades?)?\s*(\[muestra\])?\s*$/i;
function leerLinea(texto) {
  const m = String(texto || '').match(RE_LINEA);
  if (!m) return null;
  const suf = (m[4] || '').toLowerCase();
  return {
    nombre:   m[1].trim(),
    formato:  m[2].trim(),
    cantidad: Number(String(m[3]).replace(',', '.')) || 0,
    medida:   suf.startsWith('un') ? 'unidad' : 'caja',
    muestra:  !!m[5]
  };
}

// v78 · el SKU de Bsale es lo que une el pedido con bodega. El pedido guarda
// solo el texto («Nombre (formato) x3»), así que el paso intermedio es el
// diccionario nombre → SKU (bod_config, `productos_sku`): tiene el nombre
// actual de cada producto y también los anteriores, para que los pedidos ya
// guardados se sigan encontrando después de un cambio de nombre.
const normSku = s => String(s == null ? '' : s).trim().toUpperCase();
function diccionarioSku(valor) {
  const dic = new Map();
  let obj = {};
  try { obj = JSON.parse(valor || '{}') || {}; } catch (_) { return dic; }
  if (typeof obj !== 'object' || Array.isArray(obj)) return dic;
  for (const [k, v] of Object.entries(obj)) {
    const s = normSku(v);
    if (s) dic.set(normTxt(k), s);
  }
  return dic;
}

// Igual que el descargo de admin.html: primero por SKU; si el producto no
// tiene SKU, por nombre y formato; si el formato no calza, basta el nombre;
// y si tampoco, el nombre antiguo.
function buscarProducto(vivos, nombre, formato, dic) {
  const sku = dic ? dic.get(normTxt(nombre)) : '';
  if (sku) {
    const p = vivos.find(x => normSku(x.sku) === sku);
    if (p) return p;
  }
  const n = normTxt(nombre);
  const calza = x => normTxt(x.nombre) === n;
  let p = vivos.find(x => calza(x) && normTxt(x.formato || '') === normTxt(formato || ''));
  if (!p) p = vivos.find(calza);
  if (!p) {
    const alias = NOMBRES_ANTIGUOS[n];
    if (alias) p = vivos.find(x => normTxt(x.nombre) === normTxt(alias));
  }
  return p || null;
}

function factorCaja(prod, saldo) {
  const f = Number(prod && prod.unidades_caja) || Number(saldo && saldo.unidades_caja) || 1;
  return f >= 1 ? Math.floor(f) : 1;
}

// La lista de vendedoras vive en bod_config como texto JSON:
//   [{"slug":"camila-x8k2","nombre":"Camila","activa":true}, ...]
// El slug es lo que va en el link. Lleva una parte al azar para que no se
// pueda adivinar el link de otra vendedora cambiando el nombre.
function vendedoraPorSlug(valor, slug) {
  if (!slug) return null;
  let lista = [];
  try { lista = JSON.parse(valor || '[]'); } catch (_) { return null; }
  if (!Array.isArray(lista)) return null;
  return lista.find(v => v && v.activa !== false && String(v.slug || '') === String(slug)) || null;
}

async function leerConfigPortal(leer) {
  const filas = await leer('bod_config?select=clave,valor&clave=in.(bodega_clientes,vendedoras_pichilemu,portal_disponibilidad,portal_calendario,portal_precios,productos_extra,productos_sku)')
    .catch(() => []);
  const conf = {};
  filas.forEach(f => { conf[f.clave] = f.valor == null ? '' : String(f.valor); });
  return conf;
}

// v79 · quiénes reparten. Sin la tabla (SQL de la v79 sin correr), nadie.
const leerRepartos = leer => leer('repartos?select=id,encargado,propio,bodega_id,activo').catch(() => []);
// Quién entrega un pedido está en `pedidos.reparto_id`: lo pone el link por el
// que entró (v83) o lo elige la oficina (v80).
// Vacío, o si esa persona ya no está activa: lo entrega Nativo.
const repartoDePedido = (p, repartos) =>
  repartos.find(r => r.activo !== false && p.reparto_id != null && String(r.id) === String(p.reparto_id)) ||
  repartos.find(r => r.activo !== false && r.propio) || null;

// v83 · la bodega propia de cada link de compra, si tiene.
const leerBodegasDeLinks = leer => leer('portal_links?select=id,bodega_id').catch(() => []);
// La bodega de la que va a salir un pedido que todavía no sale (id), si nadie
// eligió otra para sus productos: la de quien lo entrega; en un camión nuestro
// o si esa persona no tiene, la del camión.
//
// v83 · si no tiene a nadie asignado, la del link por el que entró: un link con
// bodega y sin encargado igual compromete lo suyo desde que llega, y el
// siguiente cliente no lo ve como disponible. Es solo para reservar: de dónde
// se descuenta lo sigue decidiendo a quién se le asigna.
const bodegaQueReserva = (p, repartos, links) => {
  if (p.ruta_id) return null;
  const asignado = repartos.some(r => r.activo !== false && p.reparto_id != null && String(r.id) === String(p.reparto_id));
  const link = !asignado && p.link_id != null && links.find(l => String(l.id) === String(p.link_id));
  return (link && link.bodega_id) || (repartoDePedido(p, repartos) || {}).bodega_id || null;
};

// Lo comprometido de la bodega `bodId`: cada línea de los pedidos que todavía
// no salen y que van a salir de ahí. Devuelve [{ L, id }].
async function lineasReservadas(leer, bodId, bodCamion, repartos, links) {
  let filas;
  try { filas = await leer('pedidos?select=id,detalle,tipo,emp,reparto_id,ruta_id,link_id,salida_bodegas&estado=in.(pendiente,facturado)&limit=2000'); }
  catch (_) { return []; }
  // Reservan las ventas, las muestras y la materia prima que se lleva a la
  // sala: todo eso sale de bodega. No reservan las tareas (no llevan
  // producto), el retiro de un lote (trae producto en vez de llevárselo) ni
  // los traslados entre bodegas (v71): esos se cuentan en el libro cuando la
  // oficina registra la recepción.
  const retiroLote = p => p.tipo === 'produccion' && /·\s*RETIRO$/i.test(String(p.emp || ''));
  const salen = [];
  filas.filter(p => !['tarea', 'merma', 'traslado'].includes(String(p.tipo || 'venta')) && !retiroLote(p)).forEach(p => {
    const suya = bodegaQueReserva(p, repartos, links) || bodCamion;
    const elegidas = p.salida_bodegas && typeof p.salida_bodegas === 'object' ? p.salida_bodegas : {};
    separarDetalle(p.detalle).forEach(txt => {
      if (String(elegidas[claveLinea(txt)] || suya) !== String(bodId)) return;
      const L = leerLinea(txt);
      if (L && L.cantidad) salen.push({ L, id: p.id });
    });
  });
  if (!salen.length) return [];

  // Un pedido al que ya se le descontó bodega a mano no reserva: su producto
  // ya salió del saldo, y restarlo otra vez lo contaría dos veces.
  const conMov = new Set();
  const ids = [...new Set(salen.map(x => x.id))];
  for (let i = 0; i < ids.length; i += 150) {
    try {
      const mv = await leer(`bod_movimientos?select=pedido_id,tipo,bodega_id,producto_id,cantidad,medida&pedido_id=in.(${ids.slice(i, i + 150).join(',')})`);
      const porPedido = new Map();
      mv.forEach(m => porPedido.set(String(m.pedido_id), [...(porPedido.get(String(m.pedido_id)) || []), m]));
      porPedido.forEach((l, id) => { if (estaAfuera(l)) conMov.add(id); });
    } catch (_) { /* sin el libro, se reserva igual: es lo conservador */ }
  }
  return salen.filter(x => !conMov.has(String(x.id)));
}

// Cada producto activo en una bodega: lo que hay y lo que ya está
// comprometido, en unidades, más su mínimo (en cajas).
async function productosDeBodega(leer, conf, bodId, camionId) {
  const [saldos, productos, repartos, links] = await Promise.all([
    leer(`bod_saldos?select=producto_id,saldo,unidades_caja,minimo&bodega_id=eq.${encodeURIComponent(bodId)}`),
    // `select=*` y no la lista de columnas: así, si el SQL de la v78 (la
    // columna `sku`) todavía no se corrió, esto sigue funcionando por nombre.
    leer('bod_productos?select=*'),
    leerRepartos(leer), leerBodegasDeLinks(leer)
  ]);
  const vivos = productos.filter(p => p.activo !== false);
  const saldoPor = new Map(saldos.map(s => [String(s.producto_id), s]));
  const dic = diccionarioSku(conf.productos_sku);
  const reservado = new Map();
  (await lineasReservadas(leer, bodId, camionId, repartos, links)).forEach(({ L }) => {
    const prod = buscarProducto(vivos, L.nombre, L.formato, dic);
    if (!prod) return;
    const u = L.medida === 'unidad' ? L.cantidad : L.cantidad * factorCaja(prod, saldoPor.get(String(prod.id)));
    reservado.set(String(prod.id), (reservado.get(String(prod.id)) || 0) + u);
  });
  return { dic, productos: vivos.map(p => {
    const s = saldoPor.get(String(p.id));
    return { p, caja: factorCaja(p, s), saldo: s ? Number(s.saldo) || 0 : 0, reservado: reservado.get(String(p.id)) || 0,
             minimo: s && Number(s.minimo) > 0 ? Number(s.minimo) : null };
  }) };
}
// Cajas completas (o unidades, si no viene en caja) sin comprometer.
const libresDe = x => Math.max(0, Math.floor((x.saldo - x.reservado + 1e-9) / x.caja));
// Lo mismo, siempre en unidades (v84).
const sueltasDe = x => Math.max(0, Math.floor(x.saldo - x.reservado + 1e-9));

// La bodega del camión: la elegida en Bodegas y productos, o la que se llama
// «Oficina».
const bodegaCamion = (conf, bodegas) =>
  bodegas.find(b => conf.bodega_clientes && String(b.id) === String(conf.bodega_clientes)) ||
  bodegas.find(b => b.activa !== false && normTxt(b.nombre).includes('oficina')) || null;

// v68 · los días de reparto que el portal muestra arriba. Los escribe la
// oficina en el panel (Portal de clientes › Días de reparto) y se guardan en
// bod_config, clave `portal_calendario`. Acá se limpian: solo los campos
// conocidos, como texto y con largo máximo, porque el portal los muestra a
// todos. Sin nada guardado, devuelve null y el portal usa su calendario de
// fábrica.
function calendarioLimpio(valor) {
  if (!valor) return null;
  let c;
  try { c = JSON.parse(valor); } catch (_) { return null; }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const txt = (v, largo) => (typeof v === 'string' ? v : '').trim().slice(0, largo);
  const dias = (Array.isArray(c.dias) ? c.dias : []).slice(0, 7)
    .filter(d => d && typeof d === 'object')
    .map(d => ({ dia: txt(d.dia, 20), zona: txt(d.zona, 60), comunas: txt(d.comunas, 300), aviso: d.aviso === true }))
    .filter(d => d.dia && (d.zona || d.comunas));
  return { visible: c.visible !== false, mensaje: txt(c.mensaje, 600), recordatorio: txt(c.recordatorio, 200), dias };
}

// v70 · los precios netos que el portal muestra junto a cada producto. Los
// pone la oficina en el panel (Portal de clientes › Qué se puede pedir) y se
// guardan en bod_config, clave `portal_precios`, como texto JSON:
//   {"balde acai nativo": 24990, "granola zero": 8990}
// La llave es el nombre del producto en el catálogo, en minúsculas, igual
// que la disponibilidad. Solo pasan números enteros positivos: un producto
// sin precio, o con algo raro, simplemente no muestra precio.
function preciosLimpios(valor) {
  let obj = {};
  try { obj = JSON.parse(valor || '{}') || {}; } catch (_) { return {}; }
  if (typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const n = Number(v);
    if (Number.isInteger(n) && n > 0 && n < 100_000_000) out[String(k).slice(0, 120)] = n;
  }
  return out;
}

// v73 · los productos que crea la oficina (bod_config, `productos_extra`).
// Al portal le llegan SOLO los que no están ocultos en su lista: un producto
// recién creado nace oculto en todas, así que no aparece ni en la respuesta
// hasta que la oficina lo activa. Solo campos conocidos, limpios.
function extrasVisibles(valor, estados) {
  let lista = [];
  try { lista = JSON.parse(valor || '[]') || []; } catch (_) { return []; }
  if (!Array.isArray(lista)) return [];
  const txt = (v, n) => (typeof v === 'string' ? v : '').trim().slice(0, n);
  return lista.filter(e => e && typeof e === 'object').map(e => ({
    n: txt(e.n, 120), f: txt(e.f, 60), cat: txt(e.cat, 30).replace(/[^a-z0-9_-]/gi, ''),
    u: Number.isInteger(Number(e.u)) && Number(e.u) > 1 && Number(e.u) <= 1000 ? Number(e.u) : 1
  })).filter(e => e.n && e.cat && estados[normTxt(e.n)] !== 'oculto');
}

// ══════════════════════════════════════════════════════════════
//  LINKS DE COMPRA (v79)
//
//  La oficina crea y elimina links en el panel (Portal de clientes › Links de
//  compra). Cada uno tiene su nombre, quién atiende, su catálogo (qué está
//  agotado u oculto) y, si se quiere, la zona donde cae todo lo que entra por
//  él. Viven en `portal_links`.
//
//  Los links de Pichilemu de antes (?pichilemu=<código>) se copiaron ahí con
//  el mismo código, así que siguen funcionando.
// ══════════════════════════════════════════════════════════════
const sinTabla = e => /HTTP 404|42P01|PGRST205/i.test(String(e && e.message));

// Devuelve el link, o null si no existe o está desactivado. Si la base no
// responde, lanza: no es lo mismo «no existe» que «no se pudo leer».
async function linkPorSlug(leer, slug) {
  if (!slug) return null;
  try {
    const [l] = await leer(`portal_links?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`);
    return l && l.activo !== false ? l : null;
  } catch (e) {
    if (!sinTabla(e)) throw e;
    // El SQL de la v79 todavía no se corre: la lista de antes.
    const conf = await leerConfigPortal(leer);
    const v = vendedoraPorSlug(conf.vendedoras_pichilemu, slug);
    if (!v) return null;
    let todo = {};
    try { todo = JSON.parse(conf.portal_disponibilidad || '{}') || {}; } catch (_) { todo = {}; }
    return { id: null, nombre: 'Pichilemu', atiende: String(v.nombre || ''), zona: '', catalogo: todo.pichilemu || {} };
  }
}

// Lo que ve el portal al abrir: de quién es el link y qué productos están
// agotados u ocultos. Las cantidades no se le muestran al público, salvo en
// un link con `stock_visible` (v83).
async function disponibilidadPortal(SB_URL, SB_KEY, slug) {
  const leer = ruta => leerSB(SB_URL, SB_KEY, ruta);
  const [conf, link] = await Promise.all([leerConfigPortal(leer), linkPorSlug(leer, slug)]);
  if (slug && !link)
    return { error: 'Este link de pedidos ya no está activo. Pídele el link actualizado a quien te lo envió.' };
  let todo = {};
  try { todo = JSON.parse(conf.portal_disponibilidad || '{}') || {}; } catch (_) { todo = {}; }
  const origen = link ? link.catalogo : (todo && todo.general);
  const crudo = (origen && typeof origen === 'object' && !Array.isArray(origen)) ? origen : {};
  // Solo los dos estados conocidos; cualquier otra cosa cuenta como disponible.
  const estados = {};
  for (const [k, v] of Object.entries(crudo))
    if (v === 'agotado' || v === 'oculto') estados[String(k).slice(0, 120)] = v;
  // Si el stock no se puede leer, el portal abre igual, sin mostrarlo.
  const st = await stockParaCliente(leer, conf, link, estados).catch(() => null);
  // Los links no llevan el calendario de reparto: ahí entrega quien atiende.
  // El precio es el mismo en el portal general y en todos los links.
  //
  // `canal: 'pichilemu'` es para un portal anterior a la v79 que haya quedado
  // en caché: así reconoce que entró por un link.
  return { canal: link ? 'pichilemu' : 'general', vendedora: link ? String(link.atiende || '') : '',
           link: link ? { nombre: String(link.nombre || ''), atiende: String(link.atiende || '') } : null,
           estados,
           extra: extrasVisibles(conf.productos_extra, crudo),
           precios: preciosLimpios(conf.portal_precios),
           stock: st && st.hay, sueltas: st && st.sueltas,
           // v84 · en este link, lo que viene en caja se pide por unidad o por caja.
           por_unidad: !!link && link.por_unidad === true,
           calendario: link ? null : calendarioLimpio(conf.portal_calendario) };
}

// v79 · la zona que le corresponde a una comuna, según Zonas y comunas. El
// cliente la escribe a mano: se busca exacta y, si no está, la comuna más
// larga que aparezca adentro («San Vicente de Tagua Tagua» → san vicente).
const sinTilde = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
async function zonaDeComuna(leer, comuna) {
  const c = sinTilde(comuna);
  if (!c) return '';
  const filas = await leer('zona_comunas?select=comuna,zona_id&limit=1000');
  const exacta = filas.find(f => sinTilde(f.comuna) === c);
  if (exacta) return String(exacta.zona_id || '');
  const dentro = filas.filter(f => f.comuna && ` ${c} `.includes(` ${sinTilde(f.comuna)} `))
    .sort((a, b) => String(b.comuna).length - String(a.comuna).length)[0];
  return dentro ? String(dentro.zona_id || '') : '';
}

// El stock de referencia para la oficina: saldo de la bodega de donde sale lo
// de ese portal menos lo comprometido, en lo que vende el portal (cajas o
// unidades). v80 · cada link dice qué bodega mirar; el resto, la del camión.
async function stockBodega(SB_URL, SB_KEY, linkId) {
  const leer = ruta => leerSB(SB_URL, SB_KEY, ruta);
  const [conf, bodegas, links] = await Promise.all([
    leerConfigPortal(leer),
    leer('bod_bodegas?select=id,nombre,activa'),
    linkId ? leer(`portal_links?select=id,bodega_id&id=eq.${linkId}`).catch(() => []) : []
  ]);
  const camion = bodegaCamion(conf, bodegas);
  const bod = (links[0] && links[0].bodega_id && bodegas.find(b => String(b.id) === String(links[0].bodega_id))) || camion;
  const canal = linkId ? 'link' : 'general';
  if (!bod) return { canal, bodega: '', productos: [], aviso: 'No hay bodega elegida para este portal.' };
  const propia = !!(camion && String(bod.id) !== String(camion.id));
  const [{ productos }, tuvo] = await Promise.all([productosDeBodega(leer, conf, bod.id, camion && camion.id), propia ? pasaronPor(leer, bod.id) : null]);
  const lista = productos.map(x => ({
    // v78 · el panel une cada producto del catálogo con esta lista por SKU.
    id: x.p.id,
    sku: x.p.sku || '',
    nombre: x.p.nombre,
    formato: x.p.formato || '',
    disponible: libresDe(x),
    // Si el producto alguna vez pasó por esta bodega: sirve para ocultar de
    // un viaje, en un link, lo que su bodega nunca ha tenido.
    enBodega: !tuvo || tuvo.has(String(x.p.id)) || x.saldo !== 0
  }));
  return { canal, bodega: bod.nombre, propia, productos: lista, actualizado: new Date().toISOString() };
}

// v83 · los productos con algún movimiento en una bodega. La lista de saldos
// no sirve para esto: trae todos los productos en todas las bodegas, en cero.
async function pasaronPor(leer, bodId) {
  const filas = await leer(`bod_movimientos?select=producto_id&or=(bodega_id.eq.${Number(bodId)},bodega_destino_id.eq.${Number(bodId)})&order=id.desc&limit=1000`).catch(() => []);
  return new Set(filas.map(f => String(f.producto_id)));
}
// ¿Se ha contado alguna vez? Antes de eso su saldo no dice nada.
const bodegaContada = async (leer, bodId) =>
  (await leer(`bod_movimientos?select=id&bodega_id=eq.${Number(bodId)}&tipo=eq.ajuste&limit=1`)).length > 0;

// Los nombres con que el catálogo conoce a un producto: el suyo y los que
// llevan su SKU, entre los del diccionario.
function nombresDeCatalogo(p, dic) {
  const sku = normSku(p.sku), out = new Set([normTxt(p.nombre)]);
  if (sku) dic.forEach((s, n) => { if (s === sku) out.add(n); });
  return [...out].filter(n => dic.has(n));
}
// ¿Se ofrece en alguno de estos catálogos (los `catalogo` de los links)? Manda
// el nombre actual; los antiguos solo sirven si el actual no está. Un producto
// sin SKU no está en el diccionario: no se puede saber, así que no.
function seOfrece(p, dic, catalogos) {
  const ns = nombresDeCatalogo(p, dic), propio = normTxt(p.nombre);
  return (ns.includes(propio) ? [propio] : ns).some(n => catalogos.some(c => (c || {})[n] !== 'oculto'));
}

// v83 · lo que ve el cliente en un link con `stock_visible`: cuánto queda de
// cada producto que ese link ofrece, ya sin lo comprometido, en lo que se
// vende (cajas o unidades). Null si ese link no lo muestra o si su bodega
// todavía no se cuenta: diría «sin stock» en todo.
//   hay      cajas completas, o unidades si no viene en caja
//   sueltas  v84 · lo que viene en caja, contado en unidades
async function stockParaCliente(leer, conf, link, estados) {
  if (!link || link.stock_visible !== true || !link.bodega_id) return null;
  const [contada, bodegas] = await Promise.all([bodegaContada(leer, link.bodega_id), leer('bod_bodegas?select=id,nombre,activa')]);
  if (!contada) return null;
  const camion = bodegaCamion(conf, bodegas);
  const { dic, productos } = await productosDeBodega(leer, conf, link.bodega_id, camion && camion.id);
  const hay = {}, sueltas = {};
  productos.filter(x => seOfrece(x.p, dic, [estados])).forEach(x => nombresDeCatalogo(x.p, dic).forEach(n => { hay[n] = libresDe(x); if (x.caja > 1) sueltas[n] = sueltasDe(x); }));
  return { hay, sueltas };
}

// ══════════════════════════════════════════════════════════════
//  CLIENTES DEL PORTAL (v66)
//
//  Dos puertas en el portal:
//    Cliente nuevo        deja sus datos de facturación una sola vez.
//    Ya tengo mis datos   escribe su RUT y ve sus direcciones de despacho.
//  En su perfil crea direcciones, quita las que ya no usa o elige una para
//  pedir. Todo vive en `portal_clientes` y `portal_direcciones`, aparte de
//  los clientes y sucursales del panel.
//
//  v69 · se entra con el RUT y una clave de 4 números que crea el cliente.
//  La clave la ve la oficina en el panel y es la única que la cambia: si a
//  un cliente se le olvida, la pide a Nativo. No hay bloqueo por intentos
//  fallidos (así lo decidió la oficina); el freno por IP de más arriba sigue
//  frenando a quien pruebe claves a toda velocidad. La clave nunca viaja de
//  vuelta al navegador.
//
//  Al navegador le llega lo mínimo para pedir: razón social, nombre del
//  local y direcciones. El email y el teléfono del encargado van tapados, y
//  el giro y la dirección de facturación no salen nunca. Quitar una dirección
//  no la borra: se archiva, y la oficina la puede ver.
// ══════════════════════════════════════════════════════════════

// El RUT se guarda sin puntos y con guion («76123456-0»): una sola forma de
// escribirlo, para que «76.123.456-0» y «761234560» sean el mismo cliente.
function rutNorm(r) {
  const v = String(r == null ? '' : r).toUpperCase().replace(/[^0-9K]/g, '');
  if (v.length < 2) return '';
  return v.slice(0, -1).replace(/^0+/, '') + '-' + v.slice(-1);
}
function rutValido(r) {
  const n = rutNorm(r);
  const m = n.match(/^(\d{6,9})-([\dK])$/);
  if (!m) return false;
  let s = 0, k = 2;
  for (let i = m[1].length - 1; i >= 0; i--) { s += Number(m[1][i]) * k; k = k === 7 ? 2 : k + 1; }
  const d = 11 - (s % 11);
  return (d === 11 ? '0' : d === 10 ? 'K' : String(d)) === m[2];
}
const rutVista = n => { const [c, d] = String(n).split('-'); return `${c.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${d}`; };
// El RUT de mostrador del panel (11.111.111-1) lo usan muchas personas
// distintas: como llave de un perfil, cada una vería las direcciones de las
// demás.
const RUT_MOSTRADOR = '11111111-1';
const emailValido = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());

const taparEmail = e => { const [u, d] = String(e || '').split('@'); return d ? `${u.slice(0, 1)}•••@${d}` : ''; };
const taparTel   = t => { const g = String(t || '').replace(/\D/g, ''); return g.length >= 4 ? `•••• ${g.slice(-4)}` : ''; };
const taparNombre = n => { const p = String(n || '').trim().split(/\s+/); return p[0] ? p[0] + (p[1] ? ` ${p[1][0]}.` : '') : ''; };

// Lo único que ve el navegador de un perfil.
function perfilPublico(cli, dirs) {
  return {
    rut: rutVista(cli.rut),
    razon_social: cli.razon_social,
    nombre_local: cli.nombre_local || '',
    contacto: { nombre: taparNombre(cli.encargado_nombre), email: taparEmail(cli.encargado_email),
                telefono: taparTel(cli.encargado_telefono) },
    direcciones: dirs.map(d => ({ id: d.id, nombre: d.nombre, dir: d.dir, comuna: d.comuna || '' }))
  };
}

// Escritura directa a Supabase desde el Worker. Devuelve lo creado o
// cambiado; si la base responde con error, lanza con el código y el texto
// para poder distinguir un RUT repetido de una tabla que no existe.
async function escribirSB(SB_URL, SB_KEY, ruta, metodo, cuerpo) {
  const r = await fetch(`${SB_URL.replace(/\/$/, '')}/rest/v1/${ruta}`, {
    method: metodo,
    headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${SB_KEY}`, 'Accept': 'application/json',
               'Content-Type': 'application/json', 'Prefer': 'return=representation' },
    body: JSON.stringify(cuerpo)
  });
  const texto = await r.text();
  if (!r.ok) { const e = new Error(texto || 'HTTP ' + r.status); e.status = r.status; throw e; }
  try { return JSON.parse(texto || '[]'); } catch (_) { return []; }
}

const TOPE_DIRECCIONES = 40;   // activas por cliente: más que eso es un error o un abuso

// v69 · la clave del perfil: 4 números.
const PIN_RE = /^\d{4}$/;
const pinDe = cuerpo => String(cuerpo && cuerpo.pin != null ? cuerpo.pin : '').trim();
// Devuelve null si la clave sirve, o la respuesta de error.
function revisarPin(cli, pin) {
  if (!cli.pin) return { status: 428, datos: { crear_pin: true,
    error: 'Tu empresa todavía no tiene clave. Créala para entrar.' } };
  if (!PIN_RE.test(pin) || !igualSeguro(pin, String(cli.pin)))
    return { status: 401, datos: { error: 'La clave no es correcta. Si no la recuerdas, pídesela a Nativo.' } };
  return null;
}

// Toma un texto del cuerpo, recortado. `null` si no es texto.
function texto(cuerpo, campo, largo) {
  const v = cuerpo ? cuerpo[campo] : undefined;
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  return String(v).trim().replace(/\s+/g, ' ').slice(0, largo);
}

async function buscarCliente(leer, rut) {
  const filas = await leer(`portal_clientes?select=*&rut=eq.${encodeURIComponent(rut)}&limit=1`);
  return filas[0] || null;
}
async function direccionesDe(leer, id) {
  return leer(`portal_direcciones?select=id,nombre,dir,comuna&cliente_id=eq.${id}&activa=eq.true&order=creada.asc`);
}

// Atiende /cliente/... Devuelve { status, datos }.
async function rutaCliente(accion, metodo, url, cuerpo, SB_URL, SB_KEY) {
  const leer = ruta => leerSB(SB_URL, SB_KEY, ruta);
  const escribir = (ruta, m, c) => escribirSB(SB_URL, SB_KEY, ruta, m, c);
  const noEncontrado = { status: 404, datos: { error: 'No encontramos ese RUT. Si es tu primera compra, entra como cliente nuevo.' } };

  // v69 · entrar solo con el RUT ya no existe. Un portal viejo en caché
  // recibe este aviso en vez de un error raro.
  if (accion === '' && metodo === 'GET')
    return { status: 400, datos: { error: 'El portal se actualizó: recarga la página para entrar con tu clave.' } };
  if (metodo !== 'POST') return { status: 405, datos: { error: 'Método no permitido.' } };

  // ── cliente nuevo ──
  if (accion === 'nuevo') {
    const rut = rutNorm(cuerpo && cuerpo.rut);
    if (!rutValido(rut)) return { status: 400, datos: { error: 'Revisa el RUT de la empresa: no es válido.' } };
    if (rut === RUT_MOSTRADOR)
      return { status: 400, datos: { error: 'Ese RUT no sirve para crear un perfil. Usa el RUT de tu empresa.' } };
    const campos = { razon_social: 200, nombre_local: 120, giro: 200, encargado_nombre: 120,
                     encargado_email: 200, encargado_telefono: 40, dir_facturacion: 300 };
    const fila = { rut };
    for (const [c, largo] of Object.entries(campos)) {
      const v = texto(cuerpo, c, largo);
      if (v === null) return { status: 400, datos: { error: `El campo ${c} tiene un formato inesperado.` } };
      if (!v) return { status: 400, datos: { error: 'Faltan datos: todos los campos son obligatorios.' } };
      fila[c] = v;
    }
    fila.encargado_email = fila.encargado_email.toLowerCase();
    if (!emailValido(fila.encargado_email)) return { status: 400, datos: { error: 'Revisa el email: parece incompleto.' } };
    const pinNuevo = pinDe(cuerpo);
    if (!PIN_RE.test(pinNuevo)) return { status: 400, datos: { error: 'La clave debe tener 4 números.' } };
    fila.pin = pinNuevo;
    if (fila.encargado_telefono.replace(/\D/g, '').length < 8)
      return { status: 400, datos: { error: 'Revisa el teléfono: le faltan dígitos.' } };
    try {
      const [cli] = await escribir('portal_clientes', 'POST', fila);
      return { status: 201, datos: perfilPublico(cli, []) };
    } catch (e) {
      if (e.status === 409 || /23505|duplicate/i.test(e.message))
        return { status: 409, datos: { error: 'Ese RUT ya tiene sus datos ingresados. Entra por «Ya tengo mis datos».' } };
      throw e;
    }
  }

  // Lo que sigue se hace sobre un perfil que ya existe.
  const rut = rutNorm(cuerpo && cuerpo.rut);
  if (!rutValido(rut) || rut === RUT_MOSTRADOR) return noEncontrado;
  const cli = await buscarCliente(leer, rut);
  if (!cli) return noEncontrado;
  const pin = pinDe(cuerpo);

  // ── crear la clave (solo si todavía no tiene) ──
  // Para los que se registraron antes de que hubiera clave. Si ya tiene,
  // no se puede crear otra desde el portal: la cambia la oficina.
  if (accion === 'crear-clave') {
    if (cli.pin) return { status: 409, datos: { error: 'Tu empresa ya tiene clave. Entra con ella o pídesela a Nativo.' } };
    if (!PIN_RE.test(pin)) return { status: 400, datos: { error: 'La clave debe tener 4 números.' } };
    // El filtro pin=is.null evita que dos pestañas la creen a la vez con
    // claves distintas: la segunda no cambia nada.
    const filas = await escribir(`portal_clientes?id=eq.${cli.id}&pin=is.null`, 'PATCH',
                                 { pin, actualizado: new Date().toISOString() });
    if (!filas.length) return { status: 409, datos: { error: 'Tu empresa ya tiene clave. Entra con ella o pídesela a Nativo.' } };
    return { status: 200, datos: perfilPublico(cli, await direccionesDe(leer, cli.id)) };
  }

  // Todo lo demás pide la clave.
  const noPasa = revisarPin(cli, pin);
  if (noPasa) return noPasa;

  // ── entrar ──
  if (accion === 'entrar')
    return { status: 200, datos: perfilPublico(cli, await direccionesDe(leer, cli.id)) };

  // ── crear una dirección de despacho ──
  if (accion === 'direccion') {
    const nombre = texto(cuerpo, 'nombre', 80), dir = texto(cuerpo, 'dir', 300), comuna = texto(cuerpo, 'comuna', 80);
    if (nombre === null || dir === null || comuna === null)
      return { status: 400, datos: { error: 'La dirección tiene un formato inesperado.' } };
    if (!nombre || !dir || !comuna)
      return { status: 400, datos: { error: 'Completa el nombre, la dirección y la comuna.' } };
    const actuales = await direccionesDe(leer, cli.id);
    if (actuales.length >= TOPE_DIRECCIONES)
      return { status: 400, datos: { error: 'Tienes demasiadas direcciones activas. Quita alguna que ya no uses.' } };
    const [nueva] = await escribir('portal_direcciones', 'POST', { cliente_id: cli.id, nombre, dir, comuna });
    return { status: 201, datos: { ...perfilPublico(cli, await direccionesDe(leer, cli.id)), nueva: nueva && nueva.id } };
  }

  // ── quitar una dirección (se archiva) ──
  if (accion === 'direccion/archivar') {
    const id = String(cuerpo && cuerpo.id || '');
    if (!/^\d+$/.test(id)) return { status: 400, datos: { error: 'Falta indicar cuál dirección.' } };
    // El cliente_id va en la dirección: una dirección de otro cliente no se toca.
    await escribir(`portal_direcciones?id=eq.${id}&cliente_id=eq.${cli.id}`, 'PATCH',
                   { activa: false, archivada_en: new Date().toISOString() });
    return { status: 200, datos: perfilPublico(cli, await direccionesDe(leer, cli.id)) };
  }
  return { status: 404, datos: { error: 'Ruta no encontrada.' } };
}

// Para un pedido hecho desde un perfil: los datos salen de lo guardado, no
// de lo que mande el navegador.
async function datosPedidoPerfil(SB_URL, SB_KEY, rutTxt, dirId, pin) {
  const leer = ruta => leerSB(SB_URL, SB_KEY, ruta);
  const rut = rutNorm(rutTxt);
  if (!rutValido(rut) || !/^\d+$/.test(String(dirId))) return null;
  const cli = await buscarCliente(leer, rut);
  if (!cli) return null;
  // v69 · sin la clave correcta no se pide a nombre de una empresa.
  if (revisarPin(cli, String(pin || '').trim())) return { sinClave: true };
  const [dir] = await leer(`portal_direcciones?select=*&id=eq.${dirId}&cliente_id=eq.${cli.id}&activa=eq.true&limit=1`);
  if (!dir) return null;
  const antes = await leer(`pedidos?select=id&portal_cliente_id=eq.${cli.id}&limit=1`).catch(() => [{}]);
  return {
    emp: cli.nombre_local || cli.razon_social,
    rut: rutVista(cli.rut),
    dir: dir.dir + (dir.comuna ? `, ${dir.comuna}` : ''),
    email: cli.encargado_email,
    contacto: cli.encargado_nombre,
    telefono: cli.encargado_telefono,
    portal_cliente_id: cli.id,
    portal_direccion_id: dir.id,
    primer_pedido: !antes.length,
    // v79 · no es una columna: sirve para deducir la zona y se borra después.
    _comuna: dir.comuna || ''
  };
}

// ══════════════════════════════════════════════════════════════
//  EL STOCK DE UN PEDIDO (v81)
//
//  Un pedido descuenta su stock solo, cuando sale: al pasar a «En ruta» o, si
//  no pasó por ahí, a «Entregado». Da lo mismo quién lo mueva (la oficina, el
//  encargado de bodega o quien reparte): los tres terminan acá, así que hay
//  una sola manera de descontar.
//
//  Sale de la bodega elegida para cada producto en «Por despachar»
//  (`salida_bodegas`). Sin elegir, de la de quien lo entrega, y si no tiene,
//  de la del camión.
//
//  Si vuelve a una etapa anterior o se anula, el stock vuelve a la misma
//  bodega, con la reversa de cada movimiento.
//
//  Todo o nada: si un producto no calza con ninguno de bodega, o a una venta
//  le falta la factura, no se descuenta nada y la oficina lo ve con su botón
//  📦. El cambio de estado nunca se frena por eso.
//
//  Contar y anotar pasan juntos dentro de la base (sql/v81): si dos personas
//  marcan el mismo pedido a la vez, se descuenta una sola vez.
// ══════════════════════════════════════════════════════════════
const YA_SALIO = new Set(['en-ruta', 'entregado', 'entregado-sin-facturar']);

// Llama a una función de la base. Lo que ella reclama llega tal cual.
async function rpcSB(SB_URL, SB_KEY, fn, args) {
  const r = await fetch(`${SB_URL.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${SB_KEY}`, 'Accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  let d = null;
  try { d = await r.json(); } catch (_) { /* sin cuerpo */ }
  if (r.ok) return d;
  const e = new Error((d && d.message) || `HTTP ${r.status} en ${fn}`);
  e.codigo = (d && d.code) || '';
  throw e;
}
// El SQL de la v81 todavía no se corre.
const sinFuncion = e => /^(PGRST202|42883)$/.test(String(e && e.codigo));
// Lo que la base rechaza a propósito (raise exception).
const reclamoBase = e => String(e && e.codigo) === 'P0001';

// Con los movimientos de un pedido: ¿queda producto suyo fuera de la bodega?
function estaAfuera(movs) {
  const neto = new Map();
  for (const m of movs) {
    const signo = m.tipo === 'salida' ? 1 : m.tipo === 'entrada' ? -1 : 0;
    const k = `${m.bodega_id}|${m.producto_id}|${m.medida || 'caja'}`;
    neto.set(k, (neto.get(k) || 0) + signo * (Number(m.cantidad) || 0));
  }
  return [...neto.values()].some(v => v > 0.0001);
}

// Lo que no descuenta: una tarea no lleva producto, el retiro de un lote lo
// trae, y un traslado se registra al recibirlo en Bodega › Traslados.
const noMueveStock = p => ['tarea', 'traslado'].includes(String(p.tipo || '')) ||
  (p.tipo === 'produccion' && /·\s*RETIRO$/i.test(String(p.emp || '')));

// La llave de cada línea en `salida_bodegas`. Igual que claveLinea de admin.html.
const claveLinea = t => normTxt(String(t || '').replace(/\s*\[muestra\]\s*$/i, '')
  .replace(/\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:cajas?|un\.?|unidades?)?\s*$/i, ''));

// Arma las salidas de un pedido: { filas } o { motivo } si no se puede.
async function salidasDePedido(leer, p, quien) {
  const [prods, bods, mots, cfg, repartos] = await Promise.all([
    leer('bod_productos?select=id,nombre,formato,sku,activo&order=nombre.asc'),
    leer('bod_bodegas?select=id,nombre,activa&order=nombre.asc'),
    leer('bod_motivos?select=id,nombre,tipo,es_venta,es_perdida,activo&order=orden.asc,nombre.asc'),
    leer('bod_config?select=clave,valor&clave=in.(bodega_clientes,productos_sku,corte_pedidos)'),
    leerRepartos(leer)
  ]);
  const conf = Object.fromEntries(cfg.map(f => [f.clave, f.valor == null ? '' : String(f.valor)]));
  // Lo anterior al corte ya lo descontó el conteo de apertura.
  if (conf.corte_pedidos && p.created_at && String(p.created_at) < conf.corte_pedidos) return { filas: [] };

  const factura = String(p.factura_num || '').trim(), guia = String(p.guia_num || '').trim();
  const gratis = sinCobro(p);
  if (!gratis && !factura) return { motivo: 'falta el número de factura' };

  const vivas = bods.filter(b => b.activa !== false);
  const viva = id => id != null && id !== '' ? vivas.find(b => String(b.id) === String(id)) : null;
  const rep = p.ruta_id ? null : repartoDePedido(p, repartos);
  const suBodega = (rep && viva(rep.bodega_id)) || viva(conf.bodega_clientes) || vivas.find(b => /oficina/i.test(String(b.nombre || '')));
  const elegidas = p.salida_bodegas && typeof p.salida_bodegas === 'object' ? p.salida_bodegas : {};

  const salidas = mots.filter(m => m.activo !== false && m.tipo === 'salida');
  const sinVenta = salidas.filter(m => !m.es_venta);
  const deMuestra = sinVenta.find(m => /muestra/i.test(String(m.nombre || ''))) || sinVenta.find(m => !m.es_perdida);
  const suMotivo = (p.motivo_id && salidas.find(m => String(m.id) === String(p.motivo_id))) ||
    (gratis ? sinVenta.find(m => p.razon && normTxt(m.nombre) === normTxt(p.razon)) : salidas.find(m => m.es_venta));

  const dic = diccionarioSku(conf.productos_sku), vigentes = prods.filter(x => x.activo !== false);
  const filas = [], sinCalzar = [];
  for (const texto of separarDetalle(p.detalle)) {
    const l = leerLinea(texto);
    const prod = l && l.cantidad > 0 ? buscarProducto(vigentes, l.nombre, l.formato, dic) : null;
    if (!prod) { sinCalzar.push(texto); continue; }
    const bodega = viva(elegidas[claveLinea(texto)]) || suBodega;
    if (!bodega) return { motivo: 'no hay bodega del camión definida' };
    const motivo = l.muestra ? deMuestra : suMotivo;
    if (!motivo) return { motivo: `no hay motivo de salida para ${l.muestra ? 'muestras' : 'este tipo de pedido'}` };
    if (motivo.es_venta && !factura) return { motivo: 'falta el número de factura' };
    filas.push({
      fecha: hoyChile(), producto_id: Number(prod.id), bodega_id: Number(bodega.id),
      cantidad: Math.round(l.cantidad * 1000) / 1000, medida: l.medida, motivo_id: Number(motivo.id),
      doc: factura || (guia ? 'Guía ' + guia : null),
      nota: (gratis ? 'Sin venta · ' + (p.razon || 'cortesía') + ' · ' : '') + 'Pedido #' + p.id +
        (p.folio ? ' · ' + p.folio : '') + (p.estado === 'en-ruta' ? ' · al salir a ruta' : ' · al entregar'),
      usuario: quien
    });
  }
  if (sinCalzar.length) return { motivo: 'no calza con bodega: ' + sinCalzar.join(', ') };
  if (!filas.length) return { motivo: 'el pedido no tiene productos' };
  return { filas };
}

// Deja el stock de un pedido como corresponde a su estado. Se puede llamar
// las veces que sea: si ya está bien, no hace nada.
//   rehacer: cambió la bodega o quién lo entrega con el pedido ya afuera; lo
//   devuelve y lo saca de la que corresponde ahora.
// Devuelve { ok, hechas, vueltas, motivo, movs }.
async function stockDePedido(SB_URL, SB_KEY, id, { quien = 'panel', rehacer = false } = {}) {
  const leer = ruta => leerSB(SB_URL, SB_KEY, ruta), rpc = (fn, a) => rpcSB(SB_URL, SB_KEY, fn, a);
  const nid = Number(id);
  const movs = () => leer(`bod_movimientos?select=id,pedido_id,tipo,bodega_id,producto_id,cantidad,medida&pedido_id=eq.${nid}&order=id.asc`);
  const [p] = await leer(`pedidos?select=*&id=eq.${nid}&limit=1`);
  if (!p) return { ok: false, hechas: 0, vueltas: 0, motivo: 'ese pedido ya no existe', movs: [] };
  const listo = async (o = {}) => ({ ok: true, hechas: 0, vueltas: 0, ...o, movs: await movs() });
  if (noMueveStock(p)) return listo();

  if (!YA_SALIO.has(p.estado)) {
    const vueltas = await rpc('pedido_stock_volver', { p_id: nid, p_nota: `pedido #${nid} no salió`, p_quien: quien });
    return listo({ vueltas });
  }
  // Lo que volvió sin entregarse lo decide la oficina en Devueltos.
  if (p.devuelto_tipo) return listo();
  const afuera = estaAfuera(await movs());
  if (afuera && !rehacer) return listo();
  const r = await salidasDePedido(leer, p, quien);
  if (!r.filas) return listo({ ok: false, motivo: r.motivo });
  if (!r.filas.length) return listo();
  const vueltas = afuera ? await rpc('pedido_stock_volver', { p_id: nid, p_nota: `pedido #${nid} sale de otra bodega`, p_quien: quien }) : 0;
  const hechas = await rpc('pedido_stock_salir', { p_id: nid, p_filas: r.filas });
  return listo({ hechas, vueltas });
}

// ══════════════════════════════════════════════════════════════
//  REPARTOS POR ZONA (v79)
//
//  Cada persona que reparte (Gabriela, Jessie, Toño…) tiene un link privado,
//  repartos.html#<código>, con los pedidos que la oficina le asignó. Ve en qué van y los
//  mueve entre «por despachar», «en ruta» y «entregado», hacia adelante o de
//  vuelta. Nada más: no ve los de otros, ni el RUT, ni montos, ni la nota
//  interna, y no puede cambiar ningún otro dato del pedido.
//
//  LA REGLA DEL DOCUMENTO. Una venta sin factura, o cualquier otra entrega sin
//  su guía de despacho, se ve pero no se mueve: al sacarla de «pendiente»
//  desaparecería de «Por documentar» y quedaría sin su papel. Si la oficina lo mandó a ruta sin factura y se entrega, queda
//  «entregado sin facturar», que es lo primero que se ve al facturar.
//
//  SU BODEGA (v83). Quien tiene `maneja_stock` (hoy, Jessie) además ve el
//  stock de su bodega, toma inventario y fija sus alertas. Solo de esa bodega:
//  cuál es la dice su fila en `repartos`, no lo que mande la página.
//
//  El código es la llave. Tiene 32 caracteres al azar, así que no se adivina;
//  si se filtra, se cambia en el panel y el anterior deja de servir.
// ══════════════════════════════════════════════════════════════
const RE_CODIGO = /^[a-zA-Z0-9]{24,64}$/;
const REP_COLUMNAS = 'id,folio,emp,dir,contacto,telefono,detalle,estado,tipo,entrega,zona,fecha_entrega,' +
  'hora_entrega,turno,prioritario,factura_num,guia_num,sin_guia,mensaje,recibe,created_at,devuelto_tipo,ruta_id,reparto_id,reparto_marca';
// Lo interno de la operación (producción, traslados, mermas) no es del reparto.
const REP_TIPOS = new Set(['venta', 'muestra', 'cortesia', 'tarea']);
const REP_DIAS_ENTREGADOS = 45;
const REP_DIAS_ANULADOS = 3;

// Las líneas del pedido, para mostrarlas: cantidad, nombre, si se escribió en
// unidades (`un`) o en cajas (`cj`), y si es muestra.
function lineasReparto(detalle) {
  return separarDetalle(detalle).map(t => {
    const muestra = /\[muestra\]\s*$/i.test(t);
    const base = t.replace(/\s*\[muestra\]\s*$/i, '');
    const m = base.match(/^(.*?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(cajas?|un\.?|unidades?)?\s*$/i);
    // «Balde Açaí Nativo 3,6 L (3,6 L)»: si el nombre ya trae el formato, no se
    // repite.
    if (m) m[1] = m[1].trim().replace(/^(.*\S)\s*\(([^()]*)\)$/, (t, n, f) => normTxt(n).replace(/×/g, 'x').includes(normTxt(f).replace(/×/g, 'x')) ? n : t);
    // v84 · tres barras sueltas no son «Caja x12».
    if (m && /^un/i.test(m[3] || '')) m[1] = m[1].replace(/\s*[–-]\s*Caja x\d+(?:\s*\(\d+ un\))?$/i, '');
    return m ? { nombre: m[1].trim(), cant: Number(m[2].replace(',', '.')), un: /^un/i.test(m[3] || ''), cj: /^caja/i.test(m[3] || ''), muestra }
             : { nombre: base, cant: null, un: false, muestra };
  }).filter(l => l.nombre);
}

// Lo que no se cobra lleva guía de despacho y no factura, igual que en el
// panel: los tipos que no son venta y las ventas cuyas líneas son todas muestras.
function sinCobro(p) {
  if (String(p.tipo || 'venta') !== 'venta') return true;
  const ls = lineasReparto(p.detalle);
  return ls.length > 0 && ls.every(l => l.muestra);
}
const conFactura = p => !!String(p.factura_num || '').trim();
// v79 · solo una tarea o una merma puede no llevar guía (`sin_guia`).
const conGuia = p => !!String(p.guia_num || '').trim() || conFactura(p) ||
  (p.sin_guia === true && ['tarea', 'merma'].includes(String(p.tipo || '')));

function etapaReparto(p) {
  const e = p.estado || 'pendiente';
  if (e === 'entregado' || e === 'entregado-sin-facturar') return 'entregado';
  if (e === 'en-ruta') return 'ruta';
  // 'facturar' es la primera etapa: «Por documentar».
  if (sinCobro(p)) return conGuia(p) ? 'despachar' : 'facturar';
  return e === 'facturado' ? 'despachar' : 'facturar';
}

const PASOS_REPARTO = {
  facturar:  [],
  despachar: ['ruta', 'entregado'],
  ruta:      ['entregado', 'despachar'],
  entregado: ['ruta', 'despachar']
};

// La oficina subió a un camión de Nativo un pedido asignado a otra persona: quien
// reparte lo ve, para que sepa que va, pero no lo sale a entregar.
// v82 · si el camión lo lleva él, el pedido es suyo como cualquier otro.
const vaEnCamion = (p, rep) => !!p.ruta_id && !rep.propio && !(rep.rutas || []).includes(Number(p.ruta_id));

// v82 · las rutas de camión que lleva un chofer: las de hace tres semanas en
// adelante, que es lo que su ventana muestra. Sin la columna (SQL de la v82 sin
// correr), ninguna.
async function rutasDeChofer(leer, rep) {
  if (rep.propio) return [];
  const desde = new Date(Date.now() - 21 * 86400_000).toISOString().slice(0, 10);
  const filas = await leer(`bod_rutas?select=id&chofer_id=eq.${Number(rep.id)}&fecha=gte.${desde}&limit=200`).catch(() => []);
  return filas.map(r => Number(r.id));
}
// Lo interno (traslados, producción, mermas) lo mueven solo los choferes de
// Nativo. Quien tiene bodega propia (Gabriela, Jessie, Toño) no lo ve. En el
// link de Nosotros sale recién cuando la oficina lo asigna (v85).
const loVe = (p, rep) => REP_TIPOS.has(String(p.tipo || 'venta')) || (rep.propio ? p.reparto_id != null || p.ruta_id != null : !rep.bodega_id);

// v85 · los de Nosotros: quienes salen de nuestra bodega. Lo que se le asigna a
// uno de ellos sin camión también es nuestro.
const equipoNuestro = async (leer, rep) => !rep.propio ? [] :
  (await leer('repartos?select=id&propio=is.false&bodega_id=is.null').catch(() => [])).map(r => Number(r.id));

function pedidoReparto(p, rep) {
  const marca = (p.reparto_marca && typeof p.reparto_marca === 'object') ? p.reparto_marca : null;
  const txt = v => String(v == null ? '' : v).trim();
  return {
    id: p.id, folio: txt(p.folio), cliente: txt(p.emp), dir: txt(p.dir),
    contacto: txt(p.contacto), telefono: txt(p.telefono), lineas: lineasReparto(p.detalle),
    etapa: etapaReparto(p), zona: txt(p.zona), tarea: p.tipo === 'tarea', sinCobro: sinCobro(p),
    retiro: p.entrega === 'retiro', dia: txt(p.fecha_entrega).slice(0, 10), hora: txt(p.hora_entrega),
    turno: txt(p.turno), prioritario: !!p.prioritario, factura: txt(p.factura_num), guia: txt(p.guia_num),
    mensaje: txt(p.mensaje), recibe: txt(p.recibe), llego: p.created_at || null,
    // Lo devuelto lo decide la oficina: se ve, pero no se mueve.
    revision: !!p.devuelto_tipo,
    camion: vaEnCamion(p, rep),
    movido: marca && marca.estado === p.estado ? marca.en : null
  };
}

const hoyChile = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago',
  year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

// v83 · lo que hace con su bodega quien maneja su stock.
//   bodega      cada producto con lo que hay, lo comprometido y su alerta
//   inventario  { lineas: [{ id, contado, visto }] }, en unidades
//   alertas     { filas: [{ id, minimo }] }, en cajas; sin mínimo, se quita
async function rutaSuBodega(cuerpo, rep, leer, rpc) {
  const bodId = Number(rep.bodega_id), quien = cuerpo.oficina === true ? 'Oficina' : String(rep.encargado).slice(0, 80);
  const numero = (v, tope) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= tope;
  const lista = v => Array.isArray(v) && v.length > 0 && v.length <= 400 && v.every(x => x && typeof x === 'object' && /^\d+$/.test(String(x.id))) ? v : null;

  if (cuerpo.accion === 'inventario') {
    const ls = lista(cuerpo.lineas);
    if (!ls || !ls.every(l => numero(l.contado, 1e6) && l.contado >= 0 && numero(l.visto, 1e7)))
      return { status: 400, datos: { error: 'Hay una cantidad que no se entiende. Revísala y vuelve a guardar.' } };
    const r = await rpc('reparto_inventario', { p_reparto: Number(rep.id), p_quien: quien,
      p_lineas: ls.map(l => ({ id: Number(l.id), contado: l.contado, visto: l.visto })) });
    if (!r.ok) return { status: 409, datos: { movidos: (r.movidos || []).map(Number),
      error: 'Mientras contabas salió o llegó producto. No se guardó nada: vuelve a contar lo marcado.' } };
    return { status: 200, datos: { contados: r.contados, cambios: r.cambios } };
  }
  if (cuerpo.accion === 'alertas') {
    const fs = lista(cuerpo.filas);
    if (!fs || !fs.every(f => f.minimo == null || (numero(f.minimo, 1e5) && f.minimo >= 0)))
      return { status: 400, datos: { error: 'Hay una alerta que no se entiende. Escribe solo números.' } };
    return { status: 200, datos: { puestas: await rpc('reparto_alertas', { p_reparto: Number(rep.id),
      p_filas: fs.map(f => ({ id: Number(f.id), minimo: f.minimo == null ? null : f.minimo })) }) } };
  }

  const [conf, bodegas, links, contada, tuvo] = await Promise.all([
    leerConfigPortal(leer), leer('bod_bodegas?select=id,nombre,activa'),
    leer(`portal_links?select=*&bodega_id=eq.${bodId}`).catch(() => []),
    bodegaContada(leer, bodId), pasaronPor(leer, bodId)
  ]);
  const camion = bodegaCamion(conf, bodegas), vivos = links.filter(l => l.activo !== false);
  const { dic, productos } = await productosDeBodega(leer, conf, bodId, camion && camion.id);
  const catalogos = vivos.map(l => l.catalogo);
  return { status: 200, datos: {
    nombre: String((bodegas.find(b => String(b.id) === String(bodId)) || {}).nombre || 'Tu bodega'),
    contada, inventario: rep.inventario_en || null,
    // Si sus clientes ven el stock en el link de compra.
    clientes: vivos.some(l => l.stock_visible === true),
    productos: productos.map(x => ({ id: x.p.id, nombre: x.p.nombre, formato: x.p.formato || '', familia: x.p.familia || '',
      caja: x.caja, saldo: x.saldo, reservado: x.reservado, minimo: x.minimo,
      // Lo que parte en su lista. El resto lo agrega ella al contar.
      suyo: x.saldo !== 0 || x.reservado !== 0 || x.minimo != null || tuvo.has(String(x.p.id)) || seOfrece(x.p, dic, catalogos) }))
  } };
}

// Atiende /reparto. Devuelve { status, datos }.
async function rutaReparto(cuerpo, SB_URL, SB_KEY) {
  const leer = ruta => leerSB(SB_URL, SB_KEY, ruta);
  const escribir = (ruta, c) => escribirSB(SB_URL, SB_KEY, ruta, 'PATCH', c);
  const noSirve = { status: 404, datos: { error: 'Este link de reparto ya no está activo. Pide el link actualizado a la oficina de Nativo.' } };

  const codigo = String(cuerpo.codigo || '');
  if (!RE_CODIGO.test(codigo)) return noSirve;
  const [rep] = await leer(`repartos?select=*&codigo=eq.${codigo}&limit=1`);
  if (!rep || rep.activo === false) return noSirve;
  // v80 · los suyos son los que la oficina le asignó. El de Nativo ve además
  // todo lo que no tiene a nadie y lo de su equipo (v85).
  // v82 · y los que van en un camión que lleva él.
  rep.rutas = await rutasDeChofer(leer, rep);
  const suyos = rep.propio ? `or=(reparto_id.is.null,reparto_id.in.(${[Number(rep.id), ...await equipoNuestro(leer, rep)].join(',')}))`
    : rep.rutas.length ? `or=(reparto_id.eq.${Number(rep.id)},ruta_id.in.(${rep.rutas.join(',')}))` : `reparto_id=eq.${Number(rep.id)}`;

  // ── su bodega (v83) ──
  const conBodega = rep.maneja_stock === true && !!rep.bodega_id;
  if (['bodega', 'inventario', 'alertas'].includes(cuerpo.accion)) {
    if (!conBodega) return { status: 403, datos: { cambio: true, error: 'Este link no maneja el stock de una bodega. Escríbele a la oficina de Nativo.' } };
    return rutaSuBodega(cuerpo, rep, leer, (fn, a) => rpcSB(SB_URL, SB_KEY, fn, a));
  }

  // ── ver ──
  if (cuerpo.accion === 'ver') {
    const desde = new Date(Date.now() - REP_DIAS_ENTREGADOS * 86400_000).toISOString();
    const desdeAnul = new Date(Date.now() - REP_DIAS_ANULADOS * 86400_000).toISOString();
    const [filasZ, abiertos, entregados, anulados, conMinimo] = await Promise.all([
      leer('zonas?select=id,nombre,color').catch(() => []),
      leer(`pedidos?select=${REP_COLUMNAS}&${suyos}&estado=in.(pendiente,facturado,en-ruta)&order=created_at.asc&limit=500`),
      leer(`pedidos?select=${REP_COLUMNAS}&${suyos}&estado=in.(entregado,entregado-sin-facturar)&created_at=gte.${desde}&order=created_at.desc&limit=300`),
      // v81 · lo que la oficina anuló hace poco y esta persona tenía por
      // entregar: puede que ya lo lleve encima.
      leer(`pedidos?select=id,folio,emp,tipo,anulado_en,anulado_desde&${suyos}&estado=eq.anulado&anulado_en=gte.${desdeAnul}&order=anulado_en.desc&limit=20`).catch(() => []),
      conBodega ? leer(`bod_saldos?select=saldo,minimo,unidades_caja&bodega_id=eq.${Number(rep.bodega_id)}&minimo=gt.0&producto_activo=is.true`).catch(() => []) : []
    ]);
    const lista = [...abiertos, ...entregados].filter(p => loVe(p, rep));
    const usadas = new Set(lista.map(p => String(p.zona || '')).filter(Boolean));
    // Cuándo miró su lista por última vez: la oficina lo ve en el panel. Se
    // anota a lo más cada diez minutos, y si falla no importa.
    if (cuerpo.oficina !== true && (!rep.ultimo_acceso || Date.now() - new Date(rep.ultimo_acceso).getTime() > 600_000))
      await escribir(`repartos?id=eq.${rep.id}`, { ultimo_acceso: new Date().toISOString() }).catch(() => {});
    return { status: 200, datos: {
      encargado: rep.encargado,
      // Cuántas alertas de stock tiene encendidas. Null: no maneja bodega.
      bodega: conBodega ? { alertas: conMinimo.filter(s => Number(s.saldo) <= Number(s.minimo) * (Number(s.unidades_caja) || 1)).length } : null,
      // Las zonas de sus pedidos, para el nombre: solo dicen a dónde va cada uno.
      zonas: filasZ.filter(z => usadas.has(String(z.id))).map(z => ({ id: String(z.id), nombre: z.nombre, color: z.color || '' })),
      pedidos: lista.map(p => pedidoReparto(p, rep)),
      anulados: anulados.filter(p => REP_TIPOS.has(String(p.tipo || 'venta')) && !/^entregado/.test(String(p.anulado_desde || '')))
        .map(p => ({ id: p.id, folio: String(p.folio || ''), cliente: String(p.emp || ''), en: p.anulado_en }))
    } };
  }

  // ── mover un pedido de etapa ──
  if (cuerpo.accion === 'mover') {
    const id = String(cuerpo.id || ''), a = String(cuerpo.a || '');
    if (!/^\d+$/.test(id)) return { status: 400, datos: { error: 'Falta indicar cuál pedido.' } };
    const [p] = await leer(`pedidos?select=${REP_COLUMNAS}&id=eq.${id}&${suyos}&limit=1`);
    if (!p || !loVe(p, rep))
      return { status: 409, datos: { cambio: true, error: 'Ese pedido ya no está en tu lista. La oficina se lo pasó a otra persona.' } };
    if (p.devuelto_tipo)
      return { status: 409, datos: { cambio: true, error: 'La oficina está revisando este pedido. Escríbeles antes de moverlo.' } };
    if (vaEnCamion(p, rep))
      return { status: 409, datos: { cambio: true, error: 'Este pedido va en un camión de Nativo. Lo marca la oficina.' } };
    if (p.estado === 'anulado')
      return { status: 409, datos: { cambio: true, error: 'La oficina anuló este pedido: no lo entregues.' } };
    const de = etapaReparto(p);
    if (cuerpo.de && cuerpo.de !== de)
      return { status: 409, datos: { cambio: true, error: 'Este pedido cambió de estado hace un momento. Revisa la lista y vuelve a intentar.' } };
    if (de === 'facturar')
      return { status: 409, datos: { cambio: true, error: `Este pedido todavía no tiene ${sinCobro(p) ? 'guía de despacho' : 'factura'}. Cuando la oficina la ponga lo vas a poder mover.` } };
    if (!PASOS_REPARTO[de].includes(a)) return { status: 400, datos: { error: 'Ese cambio de estado no se puede hacer.' } };

    const antes = (p.reparto_marca && typeof p.reparto_marca === 'object') ? p.reparto_marca : {};
    const marca = { quien: cuerpo.oficina === true ? 'Oficina' : String(rep.encargado).slice(0, 80), en: new Date().toISOString(),
                    base: de === 'despachar' ? p.estado : (antes.base || '') };
    const fila = {};
    if (a === 'ruta') fila.estado = 'en-ruta';
    if (a === 'entregado') {
      fila.estado = sinCobro(p) || conFactura(p) ? 'entregado' : 'entregado-sin-facturar';
      // El panel ordena lo entregado por su día de entrega. Si no tenía, es hoy.
      if (!p.fecha_entrega) { fila.fecha_entrega = hoyChile(); marca.puso_fecha = true; }
      const quien = String(cuerpo.recibe || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (quien) { fila.recibe = quien; marca.puso_recibe = true; }
    }
    if (a === 'despachar')
      fila.estado = sinCobro(p) ? 'pendiente' : conFactura(p) ? 'facturado' : (antes.base === 'facturado' ? 'facturado' : 'pendiente');
    if (de === 'entregado') {
      // Al deshacer una entrega se va también lo que puso la entrega.
      if (antes.puso_fecha)  fila.fecha_entrega = null;
      if (antes.puso_recibe) fila.recibe = '';
    }
    marca.estado = fila.estado;
    fila.reparto_marca = marca;

    // El estado de antes va en el filtro: si la oficina lo cambió en este
    // mismo instante, no se pisa.
    const [nuevo] = await escribir(`pedidos?id=eq.${id}&estado=eq.${p.estado}&${suyos}`, fila);
    if (!nuevo) return { status: 409, datos: { cambio: true, error: 'Este pedido cambió de estado hace un momento. Revisa la lista y vuelve a intentar.' } };
    // v81 · el stock sale (o vuelve) solo. Si no se puede, el pedido igual
    // quedó movido y la oficina lo ve sin descontar.
    await stockDePedido(SB_URL, SB_KEY, id, { quien: marca.quien }).catch(() => null);
    return { status: 200, datos: { pedido: pedidoReparto(nuevo, rep) } };
  }
  return { status: 400, datos: { error: 'Acción desconocida.' } };
}

// Deja pasar solo los campos del formulario y fuerza el resto
function limpiarPedido(body) {
  if (Array.isArray(body))               return { error: 'Se esperaba un solo pedido.' };
  if (!body || typeof body !== 'object')  return { error: 'Cuerpo inválido.' };

  const fila = {};
  for (const [campo, largo] of Object.entries(CAMPOS_PUBLICOS)) {
    const v = body[campo];
    if (v === undefined || v === null) { fila[campo] = ''; continue; }
    if (typeof v !== 'string' && typeof v !== 'number') {
      if (CAMPOS_OPCIONALES.has(campo)) { fila[campo] = ''; continue; }
      return { error: `El campo ${campo} tiene un formato inesperado.` };
    }
    fila[campo] = String(v).slice(0, largo);
  }
  Object.assign(fila, CAMPOS_FORZADOS);

  // El folio va al índice único de la base: si viene con basura, se descarta en
  // vez de rechazar el pedido. Perder la protección contra duplicados es
  // molesto; perder la venta, no.
  if (!/^NTV-[0-9A-Z]{4,20}$/.test(fila.folio)) fila.folio = '';

  // El modo de entrega manda en cómo se trata el pedido: si viene cualquier
  // cosa, se asume despacho. Equivocarse hacia el despacho es recuperable
  // (el cliente llama y se coordina); equivocarse hacia el retiro deja a
  // alguien esperando un camión que nunca sale.
  fila.entrega = ENTREGAS.has(String(fila.entrega).trim().toLowerCase())
    ? String(fila.entrega).trim().toLowerCase()
    : 'despacho';

  // La dirección se conserva incluso en un retiro. Es un dato que el cliente
  // dio: si mañana quiere despacho, ya la tenemos. Lo que define el
  // comportamiento es `entrega`, no que el campo esté vacío.


  // El formulario ya exige estos dos; si llegan vacíos, no viene del portal
  if (!fila.emp.trim())     return { error: 'Falta el nombre de la empresa.' };
  if (!fila.detalle.trim()) return { error: 'El pedido no tiene productos.' };

  return { fila };
}

// ── entrada ───────────────────────────────────────────────────
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const url    = new URL(req.url);
    const metodo = req.method.toUpperCase();

    if (metodo === 'OPTIONS')
      return new Response(null, { status: 204, headers: cors(origin) });

    // ── diagnóstico: qué está configurado, sin decir cuánto vale ──
    if (url.pathname === '/salud') {
      const { key } = llaves(env);
      return json({
        // Qué versión está desplegada. Varias veces el problema fue que lo
        // que corría no era lo que se creía: con esto se ve de un vistazo.
        version: 'v85 · nosotros entregamos, con el equipo adentro',
        ok: !!key && !!env.ADMIN_TOKEN,
        supabase_url: !!(env.SUPABASE_URL || env.SB_URL || env.SUPABASE_PROJECT_URL) ? 'configurada' : 'por omisión',
        supabase_key: key ? 'configurada' : 'FALTA',
        admin_token:  env.ADMIN_TOKEN ? 'configurada' : 'FALTA',
        bodega_token: env.BODEGA_TOKEN ? 'configurada' : 'no configurada (el portal de bodega no funciona)',
        produccion_token: env.PRODUCCION_TOKEN ? 'configurada' : 'no configurada (el portal de producción no funciona)',
        limitador:    env.LIMITADOR ? 'activo' : 'no configurado (se usa el freno de respaldo)',
        freno_claves: TOPE_CLAVES_MALAS + ' intentos fallidos por IP cada 15 min',
        origenes:     ORIGENES,
        tablas:       [...TABLAS]
      }, 200, origin);
    }

    // ── quién es esta clave ──
    //
    // Un solo login para todas las pantallas: se teclea la clave y el sistema
    // decide a cuál entrar. Para eso hay que preguntarle al Worker, que es el
    // único que sabe qué clave es cuál.
    //
    // Devuelve el rol y NADA más. No dice si la otra clave existe, ni cuántas
    // hay: una respuesta que distinguiera "clave mala" de "clave de otro rol"
    // le diría a quien prueba claves que va por buen camino.
    //
    // Que esto exista no relaja nada. Los permisos los sigue verificando cada
    // petición según la clave que trae; esta ruta solo evita que el usuario
    // tenga que saber en qué dirección entrar.
    if (url.pathname === '/rol') {
      if (esAdmin(req, env))  return json({ rol: 'admin' },  200, origin);
      if (esBodega(req, env)) return json({ rol: 'bodega' }, 200, origin);
      if (esProduccion(req, env)) return json({ rol: 'produccion' }, 200, origin);
      // Se cuenta como intento fallido, igual que cualquier otro: si no, esta
      // ruta sería una forma de probar claves sin tope.
      const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
      if (req.headers.get('X-Admin-Token')) {
        if (clavesMalas(ip) >= TOPE_CLAVES_MALAS)
          return json({ error: 'Demasiados intentos con la clave equivocada. ' +
            'Espera quince minutos antes de volver a probar.' }, 429, origin);
        anotarClaveMala(ip);
      }
      return json({ error: 'Clave incorrecta.' }, 401, origin);
    }

    // ── lo que el portal puede ofrecer (v65) ──
    //
    // Pública, como el envío de pedidos, y con las mismas dos cercas: solo
    // desde el dominio del portal y con freno por IP. Devuelve qué está
    // agotado u oculto, y cantidades solo en los links que las muestran.
    if (url.pathname === '/portal') {
      if (metodo !== 'GET') return json({ error: 'Método no permitido.' }, 405, origin);
      if (!origenConocido(origin))
        return json({ error: 'Origen no autorizado.' }, 403, origin);
      const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
      if (!frenoEn(VISTOS_STOCK, TOPE_STOCK_POR_MINUTO, ip))
        return json({ error: 'Demasiadas consultas seguidas. Espera un momento.' }, 429, origin);
      const { url: SB_URL, key: SB_KEY } = llaves(env);
      if (!SB_KEY) return json({ error: 'Falta la variable SUPABASE_KEY en este Worker.' }, 500, origin);
      const slug = String(url.searchParams.get('v') || '').slice(0, 60);
      try {
        const datos = await disponibilidadPortal(SB_URL, SB_KEY, slug);
        return json(datos, datos.error ? 404 : 200, origin);
      } catch (e) {
        return json({ error: 'No se pudo leer la disponibilidad.' }, 502, origin);
      }
    }

    // ── el stock de referencia, solo para la oficina (v65) ──
    if (url.pathname === '/disponible') {
      if (metodo !== 'GET') return json({ error: 'Método no permitido.' }, 405, origin);
      if (!esAdmin(req, env)) {
        const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
        if (req.headers.get('X-Admin-Token')) {
          if (clavesMalas(ip) >= TOPE_CLAVES_MALAS)
            return json({ error: 'Demasiados intentos con la clave equivocada. ' +
              'Espera quince minutos antes de volver a probar.' }, 429, origin);
          anotarClaveMala(ip);
        }
        return json({ error: 'No autorizado.' }, 401, origin);
      }
      const { url: SB_URL, key: SB_KEY } = llaves(env);
      if (!SB_KEY) return json({ error: 'Falta la variable SUPABASE_KEY en este Worker.' }, 500, origin);
      const link = url.searchParams.get('link') || '';
      try { return json(await stockBodega(SB_URL, SB_KEY, /^\d+$/.test(link) ? link : ''), 200, origin); }
      catch (e) { return json({ error: 'No se pudo leer el stock.' }, 502, origin); }
    }

    // ── el stock de un pedido, y anularlo (v81) ──
    // El stock lo pide la oficina o el encargado de bodega después de cambiar
    // un estado. Anular es solo de la oficina.
    if (url.pathname === '/stock-pedido' || url.pathname === '/anular-pedido') {
      if (metodo !== 'POST') return json({ error: 'Método no permitido.' }, 405, origin);
      const anular = url.pathname === '/anular-pedido', oficina = esAdmin(req, env);
      if (!oficina && !esBodega(req, env)) {
        const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
        if (req.headers.get('X-Admin-Token')) {
          if (clavesMalas(ip) >= TOPE_CLAVES_MALAS)
            return json({ error: 'Demasiados intentos con la clave equivocada. ' +
              'Espera quince minutos antes de volver a probar.' }, 429, origin);
          anotarClaveMala(ip);
        }
        return json({ error: 'No autorizado.' }, 401, origin);
      }
      if (anular && !oficina) return json({ error: 'Solo la oficina puede anular un pedido.' }, 403, origin);
      const { url: SB_URL, key: SB_KEY } = llaves(env);
      if (!SB_KEY) return json({ error: 'Falta la variable SUPABASE_KEY en este Worker.' }, 500, origin);
      const crudo = await req.text();
      if (crudo.length > 5000) return json({ error: 'Datos demasiado largos.' }, 413, origin);
      let c;
      try { c = JSON.parse(crudo || '{}'); } catch { return json({ error: 'JSON inválido.' }, 400, origin); }
      if (!c || typeof c !== 'object' || !/^\d+$/.test(String(c.id || ''))) return json({ error: 'Falta indicar cuál pedido.' }, 400, origin);
      const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
      const quien = txt(c.quien, 80) || (oficina ? 'panel' : 'bodega');
      try {
        if (!anular) return json(await stockDePedido(SB_URL, SB_KEY, c.id, { quien, rehacer: oficina && c.rehacer === true }), 200, origin);
        const razon = txt(c.razon, 120);
        if (!razon) return json({ error: 'Falta la razón de la anulación.' }, 400, origin);
        const devueltos = await rpcSB(SB_URL, SB_KEY, 'pedido_anular', { p_id: Number(c.id), p_razon: razon,
          p_detalle: txt(c.detalle, 600), p_quien: quien, p_nota_credito: txt(c.nota_credito, 40) });
        return json({ ok: true, devueltos }, 200, origin);
      } catch (e) {
        if (sinFuncion(e)) return json({ error: 'Falta correr sql/v81-anular-y-stock.sql en Supabase.' }, 503, origin);
        if (reclamoBase(e)) return json({ error: e.message }, 409, origin);
        return json({ error: 'La base de datos no aceptó el cambio: ' + String(e.message).slice(0, 200) }, 502, origin);
      }
    }

    // ── la ventana de repartos (v79) ──
    // El código viaja en el cuerpo y no en la dirección, para que no quede en
    // ningún registro de visitas.
    if (url.pathname === '/reparto') {
      if (metodo !== 'POST') return json({ error: 'Método no permitido.' }, 405, origin);
      if (!origenConocido(origin)) return json({ error: 'Origen no autorizado.' }, 403, origin);
      const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
      if (!frenoEn(VISTOS_REPARTO, TOPE_REPARTO_POR_MINUTO, ip))
        return json({ error: 'Demasiadas consultas seguidas. Espera un momento.' }, 429, origin);
      const { url: SB_URL, key: SB_KEY } = llaves(env);
      if (!SB_KEY) return json({ error: 'Falta la variable SUPABASE_KEY en este Worker.' }, 500, origin);
      const crudo = await req.text();
      if (crudo.length > 30_000) return json({ error: 'Datos demasiado largos.' }, 413, origin);
      let cuerpo;
      try { cuerpo = JSON.parse(crudo || '{}'); } catch { return json({ error: 'JSON inválido.' }, 400, origin); }
      if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return json({ error: 'Cuerpo inválido.' }, 400, origin);
      try {
        const r = await rutaReparto(cuerpo, SB_URL, SB_KEY);
        return json(r.datos, r.status, origin);
      } catch (e) {
        if (sinFuncion(e)) return json({ error: 'El manejo de tu bodega se está instalando. Intenta en unos minutos.' }, 503, origin);
        if (reclamoBase(e)) return json({ error: e.message }, 409, origin);
        if (sinTabla(e)) return json({ error: 'La ventana de repartos se está instalando. Intenta en unos minutos.' }, 503, origin);
        return json({ error: 'No se pudo conectar con la base de datos. Intenta de nuevo.' }, 502, origin);
      }
    }

    // ── el perfil del cliente en el portal (v66) ──
    // Pública, con las mismas cercas que el envío de pedidos: solo desde el
    // dominio del portal y con freno por IP.
    if (url.pathname === '/cliente' || url.pathname.startsWith('/cliente/')) {
      if (!origenConocido(origin)) return json({ error: 'Origen no autorizado.' }, 403, origin);
      const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
      if (!frenoEn(VISTOS_PERFIL, TOPE_PERFIL_POR_MINUTO, ip) ||
          (metodo === 'POST' && !frenoEn(VISTOS_CAMBIOS, TOPE_CAMBIOS_POR_MINUTO, ip)))
        return json({ error: 'Demasiados intentos seguidos. Espera un momento.' }, 429, origin);
      const { url: SB_URL, key: SB_KEY } = llaves(env);
      if (!SB_KEY) return json({ error: 'Falta la variable SUPABASE_KEY en este Worker.' }, 500, origin);
      let cuerpo = null;
      if (metodo === 'POST') {
        const crudo = await req.text();
        if (crudo.length > 10_000) return json({ error: 'Datos demasiado largos.' }, 413, origin);
        try { cuerpo = JSON.parse(crudo || '{}'); } catch { return json({ error: 'JSON inválido.' }, 400, origin); }
        if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return json({ error: 'Cuerpo inválido.' }, 400, origin);
      }
      const accion = url.pathname.replace(/^\/cliente\/?/, '');
      try {
        const r = await rutaCliente(accion, metodo, url, cuerpo, SB_URL, SB_KEY);
        return json(r.datos, r.status, origin);
      } catch (e) {
        // Sin las tablas (SQL de la v66 sin correr) la base responde 404 o 42P01.
        if (/42P01|PGRST205|does not exist|HTTP 404/i.test(String(e.message)))
          return json({ error: 'El portal se está actualizando. Intenta en unos minutos.' }, 503, origin);
        return json({ error: 'No se pudo conectar con la base de datos. Intenta de nuevo.' }, 502, origin);
      }
    }

    if (!url.pathname.startsWith('/supabase/'))
      return json({ error: 'Ruta no encontrada.' }, 404, origin);
    const { url: SB_URL, key: SB_KEY } = llaves(env);
    if (!SB_KEY)
      return json({ error: 'Falta la variable SUPABASE_KEY en este Worker. ' +
        'Revisa que esté escrita exactamente así, en mayúsculas, y que hayas apretado Deploy después de agregarla.' }, 500, origin);

    // ── tabla ──
    const resto = url.pathname.slice('/supabase/'.length);
    const tabla = resto.split('/')[0];
    if (!/^[a-z_]+$/.test(tabla) || !TABLAS.has(tabla) || resto.includes('/'))
      return json({ error: 'Recurso no permitido.' }, 403, origin);

    if (!METODOS.has(metodo))
      return json({ error: 'Método no permitido.' }, 405, origin);

    // ── ¿portal público o panel? ──
    // El portal escribe sin clave, así que esa puerta tiene que ser lo más
    // angosta posible: solo POST, solo a pedidos, y solo desde un origen
    // conocido. Sin lo último, cualquiera con la dirección del Worker puede
    // llenar la tabla de pedidos falsos con una línea de curl: CORS solo
    // restringe navegadores, no a quien llama al Worker directamente.
    const admin   = esAdmin(req, env);
    const bodega  = !admin && esBodega(req, env);
    const prod    = !admin && !bodega && esProduccion(req, env);
    const publica = (metodo === 'POST' && tabla === 'pedidos' && !admin && !bodega &&
                     !prod && origenConocido(origin));

    // Una clave correcta limpia el contador: el operador que se equivocó tres
    // veces y después entró bien no tiene por qué quedar penalizado.
    const ipQuien = req.headers.get('CF-Connecting-IP') || 'sin-ip';
    if (admin || bodega || prod) FALLIDOS.delete(ipQuien);

    if (!admin && !bodega && !prod && !publica) {
      if (metodo === 'POST' && tabla === 'pedidos' && !origenConocido(origin))
        return json({ error: 'Origen no autorizado' + (origin ? ': ' + origin : ' (la petición no declara de dónde viene).') +
          ' Si el portal cambió de dominio, agrégalo a ORIGENES en el Worker.' }, 403, origin);
      if (!env.ADMIN_TOKEN)
        return json({ error: 'Falta la variable ADMIN_TOKEN en este Worker. ' +
          'Agrégala en Settings → Variables y aprieta Deploy.' }, 500, origin);

      // Solo se cuenta si vino un token y estaba mal. Sin token no es alguien
      // probando la clave, y el mensaje distingue los dos casos para que un
      // operador que se equivocó entienda qué le pasa.
      if (req.headers.get('X-Admin-Token')) {
        if (clavesMalas(ipQuien) >= TOPE_CLAVES_MALAS)
          return json({ error: 'Demasiados intentos con la clave equivocada. ' +
            'Espera quince minutos antes de volver a probar.' }, 429, origin);
        anotarClaveMala(ipQuien);
      }
      return json({ error: 'No autorizado.' }, 401, origin);
    }

    // Un PATCH o DELETE sin filtro afecta la tabla completa
    if ((metodo === 'PATCH' || metodo === 'DELETE') && !/[?&][a-z_]+=(eq|in|is)\./.test(url.search))
      return json({ error: 'Falta el filtro. Se rechaza para no afectar toda la tabla.' }, 400, origin);

    // ── cuerpo ──
    let cuerpo = null;
    let notaLink = '';   // por si hay que guardar el pedido sin las columnas nuevas
    if (metodo === 'POST' || metodo === 'PATCH') {
      const crudo = await req.text();
      if (crudo.length > MAX_BODY)
        return json({ error: 'El pedido es demasiado grande.' }, 413, origin);
      try { cuerpo = JSON.parse(crudo); }
      catch { return json({ error: 'JSON inválido.' }, 400, origin); }

      if (publica) {
        if (url.search) return json({ error: 'No se permiten parámetros aquí.' }, 400, origin);
        const r = limpiarPedido(cuerpo);
        if (r.error) return json({ error: r.error }, 400, origin);
        cuerpo = r.fila;

        // v65/v79 · el link de compra. El código se cambia por el nombre del
        // link y quién atiende, que salen de la lista de la oficina; el código
        // mismo no se guarda.
        const slug = String(cuerpo.link || cuerpo.pichilemu || '').trim();
        delete cuerpo.link; delete cuerpo.pichilemu;
        const leer = ruta => leerSB(SB_URL, SB_KEY, ruta);
        let link = null;
        if (slug) {
          let falla = false;
          try { link = await linkPorSlug(leer, slug); } catch (_) { falla = true; }
          if (link) {
            if (link.id != null) cuerpo.link_id = link.id;
            cuerpo.link_nombre = String(link.nombre || '').slice(0, 120);
            cuerpo.vendedora = String(link.atiende || '').slice(0, 120);
            cuerpo.zona = String(link.zona || '');
            // v83 · queda asignado a quien entrega lo de este link. Si ya no
            // está activo, o no se pudo leer, entra sin nadie y lo elige la
            // oficina, como antes.
            if (link.reparto_id != null) {
              const [quien] = await leer(`repartos?select=id,activo&id=eq.${Number(link.reparto_id)}&limit=1`).catch(() => []);
              if (quien && quien.activo !== false) cuerpo.reparto_id = quien.id;
            }
            notaLink = `[Link ${cuerpo.link_nombre}${cuerpo.vendedora ? ' · ' + cuerpo.vendedora : ''}]`;
          } else {
            // El link se eliminó mientras el cliente compraba, o no se pudo
            // leer. El pedido se guarda igual —perderlo cuesta una venta— y la
            // oficina ve por dónde llegó.
            cuerpo.mensaje = `${cuerpo.mensaje ? cuerpo.mensaje + ' ' : ''}[${falla
              ? `Llegó por el link «${slug}», que no se pudo leer` : `Llegó por un link que ya no está activo: «${slug}»`}]`;
          }
        }

        // v66 · pedido hecho desde el perfil de un cliente del portal. Los
        // datos salen de lo guardado; si la dirección ya no existe (se quitó
        // en otra pestaña), se rechaza para que el cliente elija otra.
        const rutP = String(cuerpo.portal_rut || '').trim();
        const dirP = String(cuerpo.portal_direccion || '').trim();
        const pinP = String(cuerpo.portal_pin || '').trim();
        delete cuerpo.portal_rut; delete cuerpo.portal_direccion; delete cuerpo.portal_pin;
        if (rutP || dirP) {
          let datos = null;
          try { datos = await datosPedidoPerfil(SB_URL, SB_KEY, rutP, dirP, pinP); } catch (_) { datos = null; }
          if (datos && datos.sinClave)
            return json({ error: 'Tu clave cambió o no es correcta. Vuelve a entrar con tu RUT y tu clave.' }, 401, origin);
          if (!datos) return json({ error: 'La dirección elegida ya no está disponible. Vuelve a tu perfil y elige otra.' }, 400, origin);
          const comuna = datos._comuna;
          delete datos._comuna;
          Object.assign(cuerpo, datos);
          // v79 · la zona, para armar la ruta (no decide quién entrega: eso lo dice
          // el link o lo elige la oficina): la del link o, si no tiene, la de la comuna. Un
          // retiro sin link se retira en la oficina: no es de ninguna zona. Si
          // no se puede deducir queda vacía y la oficina la elige, como antes.
          if (!cuerpo.zona && cuerpo.entrega === 'despacho') {
            try { cuerpo.zona = await zonaDeComuna(leer, comuna); } catch (_) { /* queda sin zona */ }
          }
        }
      }
    }

    // Los permisos del bodeguero se revisan ACÁ y no más arriba, porque un
    // PATCH se juzga por lo que trae en el cuerpo y no solo por la tabla a la
    // que apunta. Cambiar el estado de un pedido está permitido; cambiarle el
    // número de factura, no, y las dos peticiones van a la misma dirección.
    if (bodega) {
      const no = puedeBodega(metodo, tabla, cuerpo, url.search);
      if (no) return json({ error: no }, 403, origin);
    }
    if (prod) {
      const no = puedeProduccion(metodo, tabla, cuerpo, url.search);
      if (no) return json({ error: no }, 403, origin);
    }

    // v81 · un pedido no se descuenta dos veces. Lo descuenta el Worker al
    // salir; una página abierta desde antes podría intentar hacerlo de nuevo.
    if (metodo === 'POST' && tabla === 'bod_movimientos') {
      const fs = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]).filter(f => f && typeof f === 'object');
      const pid = fs.length ? fs[0].pedido_id : null;
      if (/^\d+$/.test(String(pid)) && fs.every(f => f.tipo === 'salida' && String(f.pedido_id) === String(pid) &&
          !f.revierte_a && !/cambio en el pedido/i.test(String(f.nota || '')))) {
        const mv = await leerSB(SB_URL, SB_KEY, `bod_movimientos?select=tipo,bodega_id,producto_id,cantidad,medida&pedido_id=eq.${Number(pid)}`).catch(() => []);
        if (estaAfuera(mv)) return json({ error: 'Este pedido ya descontó bodega. Recarga la página.' }, 409, origin);
      }
    }

    // ── límite de velocidad ──
    if (publica) {
      const ip = ipQuien;
      let pasa = true;
      if (env.LIMITADOR) {
        const { success } = await env.LIMITADOR.limit({ key: ip });
        pasa = success;
      } else {
        pasa = frenoLocal(ip);
      }
      if (!pasa)
        return json({ error: 'Demasiados pedidos seguidos. Espera un momento.' }, 429, origin);
    }

    // ── reenvío a Supabase con headers propios, no los del cliente ──
    //
    //  Ojo con esto si alguna vez escribes una pantalla nueva: las cabeceras
    //  que mande el navegador NO llegan a Supabase, solo las tres de abajo.
    //  Nada de `Range` ni de `Prefer` del cliente. Para pedir por tandas,
    //  usa `limit` y `offset` en la dirección, que sí se reenvía completa
    //  (así lo hace bodega.html con el libro de movimientos).
    const destino = `${SB_URL.replace(/\/$/, '')}/rest/v1/${tabla}${url.search}`;
    const headers = {
      'apikey':        SB_KEY,
      'Authorization': `Bearer ${SB_KEY}`,
      'Accept':        'application/json'
    };
    if (cuerpo !== null) {
      headers['Content-Type'] = 'application/json';
      // Un POST devuelve lo que creó; el resto, nada.
      //
      // Hace falta para colgar filas de lo recién creado: las líneas de un
      // pedido necesitan su id, y sin la fila de vuelta habría que adivinarlo
      // releyendo la tabla y quedándose con el último, que es una carrera
      // perdida en cuanto dos personas guardan a la vez.
      //
      // Sigue siendo el Worker quien lo decide, no el cliente: la cabecera
      // `Prefer` que venga del navegador se ignora igual que antes.
      headers['Prefer'] = metodo === 'POST' ? 'return=representation' : 'return=minimal';
    }

    const enviar = c => fetch(destino, {
      method:  metodo,
      headers,
      body:    c !== null ? JSON.stringify(c) : undefined
    });

    let arriba;
    try {
      arriba = await enviar(cuerpo);
      // v65/v66/v79 · si el SQL de las columnas nuevas todavía no se corrió, la
      // base rechaza el pedido. Se guarda igual, sin esas columnas (y con el
      // link escrito en el mensaje, si vino por uno), para no perder la venta
      // mientras se pone al día la base. Se quitan por grupos, los más nuevos
      // primero, para no perder de más.
      const grupos = [['link_id', 'link_nombre'],
                      ['vendedora', 'portal_cliente_id', 'portal_direccion_id', 'primer_pedido']];
      let sin = cuerpo;
      for (const g of publica && cuerpo ? grupos : []) {
        if (arriba.status !== 400 || !g.some(k => k in sin)) continue;
        const t = await arriba.clone().text();
        if (!/link_|vendedora|portal_|primer_pedido|PGRST204|42703/i.test(t)) break;
        sin = { ...sin };
        if (notaLink && 'link_nombre' in sin) sin.mensaje = `${sin.mensaje ? sin.mensaje + ' ' : ''}${notaLink}`;
        g.forEach(k => delete sin[k]);
        arriba = await enviar(sin);
      }
    } catch {
      return json({ error: 'No se pudo contactar la base de datos.' }, 502, origin);
    }

    // Si Supabase rechaza la llave DEL WORKER, no se puede devolver 401: el
    // panel lo leería como "tu clave de admin está mala" y te sacaría al login,
    // escondiendo el problema real durante una instalación.
    if (arriba.status === 401 || arriba.status === 403)
      return json({ error: 'La base de datos rechazó la llave del Worker. Revisa SUPABASE_KEY en las variables.' }, 502, origin);

    const vacio  = SIN_CUERPO.has(arriba.status);
    const texto  = vacio ? null : await arriba.text();
    const salida = { ...cors(origin) };
    if (!vacio) salida['Content-Type'] = arriba.headers.get('Content-Type') || 'application/json';
    return new Response(texto, { status: arriba.status, headers: salida });
  }
};