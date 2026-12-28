// Datos inventados para las pruebas y la demo. Ningún cliente es real.
const HOY = new Date();
export const iso = (dias, h = 10, m = 0) => { const d = new Date(HOY); d.setDate(d.getDate() + dias); d.setHours(h, m, 0, 0); return d.toISOString(); };
export const dia = n => { const d = new Date(HOY); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const COD = { gabriela: 'a'.repeat(31) + '1', jessie: 'b'.repeat(31) + '2', tono: 'c'.repeat(31) + '3', nosotros: 'd'.repeat(31) + '4', alvaro: 'e'.repeat(31) + '5', michael: 'f'.repeat(31) + '6' };

const ACAI = 'Balde Açaí Nativo 3,6 L (3,6 L)', BM = 'Balde Açaí Blue Monkey 5 L (5 L)', PIT = 'Balde Pitaya Blue Monkey 3,6 L (3,6 L)',
      GRA = 'Granola Zero 1 kg (1 kg)', PAC = 'Paçoquita 100 un (100 un)', VASO = 'Vaso PET Nativo 12 oz (Classic) (50 un)';

let n = 1300;
const ped = o => ({ id: ++n, folio: 'NTV-' + (n * 7919).toString(36).toUpperCase().slice(-6), emp: '', rut: '76.543.210-3', dir: '', email: '',
  contacto: '', telefono: '', detalle: '', fecha: '', entrega: 'despacho', mensaje: '', tipo: 'venta', razon: '', estado: 'pendiente',
  zona: '', factura_num: '', factura_nombre: '', comentario: '', fecha_entrega: null, hora_entrega: '', recibe: '', canal: 'b2b',
  vendedora: null, link_id: null, link_nombre: null, reparto_marca: null, ruta_id: null, devuelto_tipo: null, devuelto_motivo: null,
  devuelto_en: null, prioritario: false, turno: '', total_factura: null, encargado: '', motivo_id: null, salida_bodegas: null,
  portal_cliente_id: null, portal_direccion_id: null, primer_pedido: false, sucursal_id: null, guia_num: null, sin_guia: false, reparto_id: null,
  anulado_en: null, anulado_por: null, anulado_razon: null, anulado_detalle: null, anulado_desde: null, nota_credito: null, created_at: iso(0), ...o });

export function datosBase() {
  n = 1300;
  const links = [
    { id: 1, slug: 'gabriela-x8k2p', nombre: 'San Vicente', atiende: 'Gabriela', zona: 'san-vicente', bodega_id: 4, reparto_id: 2, stock_visible: false, por_unidad: false, activo: true, creado: iso(-90),
      catalogo: { 'nutella 3 kg': 'agotado', 'té matcha 1 kg': 'oculto', 'cacao nibs 100 g': 'oculto' } },
    { id: 2, slug: 'jessie-m4q7r', nombre: 'Pichilemu', atiende: 'Jessie', zona: 'pichilemu', bodega_id: 3, reparto_id: 3, stock_visible: true, por_unidad: true, activo: true, creado: iso(-80),
      catalogo: { 'nutella 3 kg': 'agotado', 'té matcha 1 kg': 'oculto' } }
  ];
  const deLink = l => ({ link_id: l.id, link_nombre: l.nombre, vendedora: l.atiende, zona: l.zona, reparto_id: l.id === 1 ? 2 : 3 });
  const pedidos = [
    ped({ emp: 'Café Ola Norte', dir: 'Av. Ortúzar 410, Pichilemu', contacto: 'Camila Rojas', telefono: '+56 9 5555 0101', detalle: `${ACAI} x6, ${GRA} x2`, ...deLink(links[1]), created_at: iso(0, 9, 12), mensaje: 'Si puede ser antes de las 12, mejor.' }),
    ped({ emp: 'Surf Bowls Infiernillo', dir: 'Costanera 1220, Pichilemu', contacto: 'Diego Pinto', telefono: '+56 9 5555 0102', detalle: `${BM} x4, ${PIT} x2`, ...deLink(links[1]), estado: 'facturado', factura_num: '3701', fecha_entrega: dia(0), created_at: iso(-1, 16, 40) }),
    ped({ emp: 'Hostal Punta de Lobos', dir: 'Camino Punta de Lobos km 4, Pichilemu', contacto: 'Andrea Soto', telefono: '+56 9 5555 0103', detalle: `${ACAI} x10, ${PAC} x1, ${VASO} x4`, ...deLink(links[1]), estado: 'facturado', factura_num: '3698', prioritario: true, created_at: iso(-2, 11, 5) }),
    ped({ emp: 'La Terraza del Mar', dir: 'Aníbal Pinto 88, Pichilemu', contacto: 'Pablo Neira', telefono: '+56 9 5555 0104', detalle: `${ACAI} x3`, zona: 'pichilemu', reparto_id: 3, estado: 'en-ruta', factura_num: '3695', fecha_entrega: dia(0), created_at: iso(-3, 10, 0), reparto_marca: { quien: 'Jessie', en: iso(0, 9, 30), estado: 'en-ruta', base: 'facturado' } }),
    ped({ emp: 'Kiosko El Faro', dir: 'Merino 15, Pichilemu', contacto: 'Rosa Díaz', telefono: '+56 9 5555 0105', detalle: `${ACAI} x4`, zona: 'pichilemu', reparto_id: 3, estado: 'entregado', factura_num: '3680', fecha_entrega: dia(-2), recibe: 'Rosa', created_at: iso(-5, 10, 0), reparto_marca: { quien: 'Jessie', en: iso(-2, 13, 15), estado: 'entregado', base: 'facturado' } }),
    ped({ emp: 'Muestra Hotel Las Dunas', dir: 'Las Dunas 300, Pichilemu', contacto: 'Marcela Vera', telefono: '+56 9 5555 0106', detalle: `${PIT} x1 [muestra]`, zona: 'pichilemu', reparto_id: 3, entrega: 'retiro', guia_num: '812', created_at: iso(-1, 12, 0) }),
    ped({ emp: 'Cafetería Los Castaños', dir: 'Germán Riesco 512, San Vicente', contacto: 'Ignacio Lara', telefono: '+56 9 5555 0201', detalle: `${ACAI} x8`, ...deLink(links[0]), estado: 'facturado', factura_num: '3699', created_at: iso(-2, 15, 20) }),
    ped({ emp: 'Gimnasio Tagua', dir: 'Exequiel González 90, San Vicente', contacto: 'Sofía Mella', telefono: '+56 9 5555 0202', detalle: `${BM} x2, ${GRA} x3`, ...deLink(links[0]), created_at: iso(0, 8, 50) }),
    ped({ emp: 'Cafetería Volcán', dir: 'O’Higgins 700, Pucón', contacto: 'Tomás Ruiz', telefono: '+56 9 5555 0301', detalle: `${ACAI} x20`, zona: 'sur-de-chile', reparto_id: 4, estado: 'facturado', factura_num: '3690', created_at: iso(-4, 9, 0) }),
    ped({ emp: 'Bowl Lab', dir: 'Av. Providencia 2100, Providencia', contacto: 'Fernanda Gil', telefono: '+56 9 5555 0401', detalle: `${ACAI} x12, ${GRA} x4`, zona: 'santiago-oriente', created_at: iso(0, 10, 5) }),
    ped({ emp: 'Mercado Verde', dir: 'Av. Vitacura 5400, Vitacura', contacto: 'Luis Prado', telefono: '+56 9 5555 0402', detalle: `${BM} x6`, zona: 'santiago-oriente', estado: 'facturado', factura_num: '3702', fecha_entrega: dia(1), created_at: iso(-1, 9, 0) }),
    ped({ emp: 'Local sin zona', dir: 'Calle Larga 77', contacto: 'Eva Mora', telefono: '+56 9 5555 0403', detalle: `${ACAI} x2`, created_at: iso(0, 11, 0) }),
    ped({ emp: 'Kiosko Caleta', dir: 'Costanera 45, Pichilemu', contacto: 'Raúl Vidal', telefono: '+56 9 5555 0107', detalle: `${ACAI} x5`, zona: 'litoral', estado: 'facturado', factura_num: '3676', created_at: iso(-9, 11, 0) }),
    // v79 · lo que no es venta: espera su guía de despacho en Por documentar
    ped({ emp: 'Degustación Feria Vitacura', rut: '', dir: 'Bicentenario 3800, Vitacura', contacto: 'Mónica Reyes', telefono: '+56 9 5555 0501', detalle: `${ACAI} x2, ${GRA} x1`, zona: 'santiago-oriente', tipo: 'muestra', razon: 'Muestra comercial', motivo_id: 2, created_at: iso(-1, 17, 30) }),
    ped({ emp: 'Traslado · Almafrigo → Bodega Pichilemu', rut: '', dir: 'Retiro en Almafrigo · entrega en Bodega Pichilemu', detalle: `${ACAI} x40`, tipo: 'traslado', razon: 'Traslado entre bodegas', bodega_origen_id: 2, bodega_destino_id: 3, traslado_lineas: [{ producto_id: 4, cantidad: 40, medida: 'caja' }], zona: 'litoral', fecha_entrega: dia(1), created_at: iso(0, 9, 40) }),
    ped({ emp: 'Buscar etiquetas en la imprenta', rut: '', dir: 'Santa Rosa 1200, Santiago', tipo: 'tarea', zona: 'santiago-poniente', created_at: iso(0, 10, 30) })
  ];
  return {
    pedidos,
    portal_links: links,
    repartos: [
      { id: 1, codigo: COD.nosotros, encargado: 'Nosotros', zonas: [], propio: true, bodega_id: null, activo: true, ultimo_acceso: null, creado: iso(-30) },
      { id: 2, codigo: COD.gabriela, encargado: 'Gabriela Ferrell', zonas: [], propio: false, bodega_id: 4, maneja_stock: false, inventario_en: null, activo: true, ultimo_acceso: iso(-1, 19, 5), creado: iso(-30) },
      { id: 3, codigo: COD.jessie, encargado: 'Jessie', zonas: [], propio: false, bodega_id: 3, maneja_stock: true, inventario_en: iso(-6, 18, 20), activo: true, ultimo_acceso: iso(0, 9, 30), creado: iso(-30) },
      { id: 4, codigo: COD.tono, encargado: 'Toño', zonas: [], propio: false, bodega_id: 5, activo: true, ultimo_acceso: null, creado: iso(-30) },
      // v82 · los que salen en nuestros camiones
      { id: 5, codigo: COD.alvaro, encargado: 'Álvaro', zonas: [], propio: false, bodega_id: null, camion: 'camion-1', activo: true, ultimo_acceso: null, creado: iso(-5) },
      { id: 6, codigo: COD.michael, encargado: 'Michael', zonas: [], propio: false, bodega_id: null, camion: 'camion-2', activo: true, ultimo_acceso: null, creado: iso(-5) }
    ],
    zonas: [
      { id: 'santiago-oriente', nombre: 'Santiago Oriente', color: '#6b35b8', orden: 1, activa: true },
      { id: 'santiago-poniente', nombre: 'Santiago Poniente', color: '#9333ea', orden: 2, activa: true },
      { id: 'litoral', nombre: 'Litoral', color: '#0891b2', orden: 3, activa: true },
      { id: 'san-vicente', nombre: 'San Vicente', color: '#b45309', orden: 20, activa: true },
      { id: 'pichilemu', nombre: 'Pichilemu', color: '#0369a1', orden: 21, activa: true },
      { id: 'sur-de-chile', nombre: 'Sur de Chile', color: '#15803d', orden: 22, activa: true }
    ],
    zona_comunas: [['providencia', 'santiago-oriente'], ['vitacura', 'santiago-oriente'], ['las condes', 'santiago-oriente'], ['maipu', 'santiago-poniente'],
      ['la pintana', 'santiago-poniente'], ['algarrobo', 'litoral'], ['matanzas', 'litoral'], ['san vicente', 'san-vicente'], ['pichilemu', 'pichilemu'],
      ['pucon', 'sur-de-chile'], ['temuco', 'sur-de-chile'], ['valdivia', 'sur-de-chile']].map(([comuna, zona_id]) => ({ comuna, zona_id })),
    bod_config: [
      { clave: 'bodega_clientes', valor: '1' },
      { clave: 'portal_disponibilidad', valor: JSON.stringify({ general: { 'nueces cuarto 2 kg': 'agotado' }, pichilemu: { 'nutella 3 kg': 'agotado' }, panel: {} }) },
      { clave: 'portal_precios', valor: JSON.stringify({ 'balde açaí nativo 3,6 l': 24990, 'balde açaí blue monkey 5 l': 31990 }) },
      { clave: 'productos_extra', valor: '[]' },
      { clave: 'productos_sku', valor: JSON.stringify({ 'balde açaí nativo 3,6 l': '753182613574', 'balde açaí blue monkey 5 l': '79434036764170', 'balde pitaya blue monkey 3,6 l': '77185192252870', 'granola zero 1 kg': '77223105198511',
        'scoopable açaí nativo 500 ml': '753182613580', 'nutella 3 kg': '80177609001', 'strong chocolate barra 40 gr – caja x12': '7809600075', 'barra strong chocolate (1 caja)': '7809600075' }) },
      { clave: 'vendedoras_pichilemu', valor: JSON.stringify([{ slug: 'gabriela-x8k2p', nombre: 'Gabriela', activa: true }]) }
    ],
    bod_bodegas: [{ id: 1, nombre: 'Bodega Oficina', activa: true }, { id: 2, nombre: 'Almafrigo', activa: true }, { id: 3, nombre: 'Bodega Pichilemu', activa: true },
      { id: 4, nombre: 'Bodega San Vicente', activa: true }, { id: 5, nombre: 'Bodega Sur de Chile', activa: true }],
    bod_productos: [
      { id: 4, nombre: 'Balde Açaí Nativo 3,6 L', formato: '3,6 L', sku: '753182613574', unidades_caja: 1, activo: true },
      { id: 5, nombre: 'Balde Pitaya Blue Monkey 3,6 L', formato: '3,6 L', sku: '77185192252870', unidades_caja: 1, activo: true },
      { id: 6, nombre: 'Balde Açaí Blue Monkey 5 L', formato: '5 L', sku: '79434036764170', unidades_caja: 1, activo: true },
      { id: 7, nombre: 'Granola Zero 1 kg', formato: '1 kg', sku: '77223105198511', unidades_caja: 1, activo: true },
      { id: 10, nombre: 'Scoopable Açaí Nativo 500 ml', formato: '500 ml', sku: '753182613580', unidades_caja: 12, activo: true },
      { id: 33, nombre: 'Nutella 3 kg', formato: '3 kg', sku: '80177609001', unidades_caja: 1, activo: true },
      { id: 75, nombre: 'Strong Chocolate Barra 40 gr – Caja x12', formato: '12 un', familia: 'Natural Bars', sku: '7809600075', unidades_caja: 12, activo: true },
      // Sin SKU: no está en ningún catálogo.
      { id: 90, nombre: 'Saco Açaí', formato: '20 kg', sku: null, unidades_caja: 1, activo: true }
    ],
    bod_motivos: [{ id: 1, nombre: 'Venta', tipo: 'salida', es_venta: true, activo: true, orden: 1 }, { id: 2, nombre: 'Muestra comercial', tipo: 'salida', es_venta: false, activo: true, orden: 2 }, { id: 3, nombre: 'Devolución de ruta', tipo: 'entrada', es_venta: false, activo: true, orden: 3 }],
    bod_saldos: [
      { bodega_id: 1, producto_id: 4, saldo: 140, minimo: 20, unidades_caja: 1 }, { bodega_id: 1, producto_id: 6, saldo: 60, minimo: 10, unidades_caja: 1 }, { bodega_id: 1, producto_id: 7, saldo: 25, minimo: 5, unidades_caja: 1 },
      { bodega_id: 3, producto_id: 4, saldo: 30, minimo: 5, unidades_caja: 1 }, { bodega_id: 3, producto_id: 5, saldo: 6, minimo: 2, unidades_caja: 1 }, { bodega_id: 3, producto_id: 6, saldo: 8, minimo: 2, unidades_caja: 1 },
      { bodega_id: 3, producto_id: 10, saldo: 30, minimo: 3, unidades_caja: 12 },
      { bodega_id: 3, producto_id: 75, saldo: 7, minimo: null, unidades_caja: 12 },
      { bodega_id: 4, producto_id: 4, saldo: 18, minimo: 5, unidades_caja: 1 }, { bodega_id: 4, producto_id: 6, saldo: 5, minimo: 2, unidades_caja: 1 }
    ],
    // Los dos que ya salieron, ya descontaron.
    bod_movimientos: [['La Terraza del Mar', 3, 0], ['Kiosko El Faro', 4, -2]].map(([emp, cantidad, d], i) => {
      const p = pedidos.find(x => x.emp === emp);
      return { id: i + 1, fecha: dia(d), tipo: 'salida', producto_id: 4, bodega_id: 3, bodega_destino_id: null, cantidad, medida: 'caja', motivo_id: 1,
        doc: p.factura_num, nota: `Pedido #${p.id} · ${p.folio} · al salir a ruta`, usuario: 'Jessie', revierte_a: null, pedido_id: p.id, creado: iso(d), editado: null, original: null };
      // El inventario con que partió la bodega de Jessie.
    }).concat([{ id: 3, fecha: dia(-6), tipo: 'ajuste', producto_id: 4, bodega_id: 3, bodega_destino_id: null, cantidad: 37, medida: 'unidad', motivo_id: null,
      doc: 'Inventario Bodega Pichilemu', nota: 'antes 0 → contado 37', usuario: 'Jessie', revierte_a: null, pedido_id: null, creado: iso(-6), editado: null, original: null }]),
    bod_minimos: [[4, 5], [5, 2], [6, 2], [10, 3]].map(([producto_id, minimo], i) => ({ id: i + 1, bodega_id: 3, producto_id, minimo })), bod_propuestas: [], bod_propuestas_abiertas: [], bod_ventas: [], bod_cortesias: [], bod_pedidos_sin_descargo: [], bod_ventas_por_factura: [], bod_rutas: [], agenda_dias: [], pedido_lineas: [], prod_lotes: [], clientes: [], sucursales: [],
    portal_clientes: [{ id: 1, rut: '76543210-3', razon_social: 'Comercial Demo SpA', nombre_local: 'Café Demo', giro: 'Cafetería', encargado_nombre: 'Paula Demo',
      encargado_email: 'paula@demo.cl', encargado_telefono: '+56 9 5555 0999', dir_facturacion: 'Uno 1, Santiago', pin: '1234', creado: iso(-20) }],
    portal_direcciones: [
      { id: 1, cliente_id: 1, nombre: 'Local Pichilemu', dir: 'Costanera 1', comuna: 'Pichilemu', activa: true, creada: iso(-20) },
      { id: 2, cliente_id: 1, nombre: 'Local San Vicente', dir: 'Riesco 2', comuna: 'San Vicente de Tagua Tagua', activa: true, creada: iso(-19) },
      { id: 3, cliente_id: 1, nombre: 'Local raro', dir: 'Lejos 3', comuna: 'Villa Inventada', activa: true, creada: iso(-18) },
      { id: 4, cliente_id: 1, nombre: 'Local Pucón', dir: 'Lago 4', comuna: 'Pucón', activa: true, creada: iso(-17) }
    ]
  };
}
