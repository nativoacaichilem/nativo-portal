// v79 a v82 · Worker: links de compra con catálogo propio, repartos y
// choferes, y el stock que se mueve con el pedido.
// Se corre con:  node pruebas/prueba_v79.mjs   (no toca la base real)
import { readFileSync } from 'node:fs';
import { Sim } from './sim.mjs';
import { datosBase, COD, dia } from './datos.mjs';

const fuente = readFileSync(new URL('../worker.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(fuente).toString('base64'));
const ORIGEN = 'https://nativoacaichilem.github.io';
const env = { SUPABASE_KEY: 'x', ADMIN_TOKEN: 'admin-de-prueba', BODEGA_TOKEN: 'bodega-de-prueba', PRODUCCION_TOKEN: 'produccion-de-prueba' };
let bien = 0; const mal = [];
const ok = (txt, cond, extra) => { if (cond) bien++; else { mal.push(txt); console.log('  ✗', txt, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };
let db, nip = 0;
const nueva = (op = {}) => { const t = datosBase(); (op.sin || []).forEach(x => delete t[x]); db = new Sim(t, op); globalThis.fetch = db.fetch; };
async function llamar(metodo, ruta, { cuerpo, token, origen = ORIGEN, ip } = {}) {
  const h = { 'CF-Connecting-IP': ip || '10.0.0.' + (++nip) };
  if (origen) h.Origin = origen;
  if (token) h['X-Admin-Token'] = token;
  const r = await worker.fetch(new Request('https://w.test' + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined }), env);
  const t = await r.text();
  return { status: r.status, d: t ? JSON.parse(t) : null };
}
const rep = (codigo, accion, mas = {}) => llamar('POST', '/reparto', { cuerpo: { codigo, accion, ...mas } });
const de = emp => db.tablas.pedidos.find(p => p.emp === emp);

console.log('Links de compra');
nueva();
let r = await llamar('GET', '/portal?v=jessie-m4q7r');
ok('el link entrega su nombre y quién atiende', r.d.link && r.d.link.nombre === 'Pichilemu' && r.d.link.atiende === 'Jessie', r.d);
ok('el link usa su propio catálogo', r.d.estados['nutella 3 kg'] === 'agotado' && !r.d.estados['nueces cuarto 2 kg'], r.d.estados);
ok('dos links tienen catálogos distintos', (await llamar('GET', '/portal?v=gabriela-x8k2p')).d.estados['cacao nibs 100 g'] === 'oculto' && !r.d.estados['cacao nibs 100 g']);
ok('un link no lleva calendario y sí los precios', r.d.calendario === null && r.d.precios['balde açaí nativo 3,6 l'] === 24990);
r = await llamar('GET', '/portal');
ok('el portal general sigue con su lista', r.d.canal === 'general' && r.d.link === null && r.d.estados['nueces cuarto 2 kg'] === 'agotado', r.d);
ok('un link inventado da 404', (await llamar('GET', '/portal?v=no-existe')).status === 404);
db.tablas.portal_links[1].activo = false;
ok('un link desactivado da 404', (await llamar('GET', '/portal?v=jessie-m4q7r')).status === 404);
db.caida = true;
ok('si la base no responde NO dice que el link está inactivo', (await llamar('GET', '/portal?v=gabriela-x8k2p')).status === 502);
db.caida = false;
ok('nadie lee los links ni los repartos sin clave de admin', (await llamar('GET', '/supabase/repartos?select=*')).status === 401 &&
  (await llamar('GET', '/supabase/repartos?select=*', { token: 'bodega-de-prueba' })).status === 403 &&
  (await llamar('GET', '/supabase/portal_links?select=*', { token: 'produccion-de-prueba' })).status === 403);
ok('la oficina sí', (await llamar('GET', '/supabase/repartos?select=*', { token: 'admin-de-prueba' })).status === 200);

console.log('Pedidos que entran por un link');
const pedido = (mas = {}) => ({ emp: 'X', rut: '1', dir: 'x', email: 'a@b.cl', contacto: 'c', telefono: '1', detalle: 'Miel 1 kg (1 kg) x2', fecha: '', folio: '', entrega: 'despacho', mensaje: '',
  portal_rut: '76.543.210-3', portal_direccion: '1', portal_pin: '1234', ...mas });
const entrar = async mas => { const x = await llamar('POST', '/supabase/pedidos', { cuerpo: pedido(mas) }); return { ...x, p: db.tablas.pedidos.at(-1) }; };
nueva();
r = await entrar({ link: 'jessie-m4q7r' });
ok('por el link de Jessie no queda asignado a nadie: eso lo elige la oficina', r.p.reparto_id == null, r.p);
ok('queda con link, quién atiende y zona', r.status === 201 && r.p.link_id === 2 && r.p.link_nombre === 'Pichilemu' && r.p.vendedora === 'Jessie' && r.p.zona === 'pichilemu', r);
ok('no se guardan los códigos', !('link' in r.p) && !('pichilemu' in r.p) && !('_comuna' in r.p) && !('portal_pin' in r.p));
ok('entra pendiente, para facturar', r.p.estado === 'pendiente' && r.p.tipo === 'venta');
r = await entrar({ pichilemu: 'gabriela-x8k2p' });
ok('un link antiguo (?pichilemu=) sigue funcionando', r.p.link_id === 1 && r.p.zona === 'san-vicente', r.p);
r = await entrar({ link: 'jessie-m4q7r', entrega: 'retiro' });
ok('un retiro por link conserva la zona del link', r.p.zona === 'pichilemu' && r.p.entrega === 'retiro');
r = await entrar({ link: 'no-existe-1' });
ok('un link eliminado no pierde el pedido y lo explica', r.status === 201 && /ya no está activo/.test(r.p.mensaje) && r.p.link_id == null, r.p);
r = await entrar({ reparto_id: 3, zona: 'sur-de-chile', link_nombre: 'Trampa', vendedora: 'Trampa', reparto_marca: { x: 1 }, estado: 'entregado' });
ok('el cliente no puede elegir quién entrega', !r.p.reparto_id);
ok('el cliente no puede elegir zona, link ni estado', r.p.zona === 'pichilemu' && !r.p.link_nombre && !r.p.vendedora && !r.p.reparto_marca && r.p.estado === 'pendiente', r.p);

console.log('Zona según la comuna');
ok('comuna exacta', (await entrar({ portal_direccion: '1' })).p.zona === 'pichilemu');
ok('comuna escrita más larga', (await entrar({ portal_direccion: '2' })).p.zona === 'san-vicente');
ok('comuna con tilde', (await entrar({ portal_direccion: '4' })).p.zona === 'sur-de-chile');
ok('comuna desconocida queda sin zona', (await entrar({ portal_direccion: '3' })).p.zona === '');
ok('retiro en la oficina queda sin zona', (await entrar({ portal_direccion: '1', entrega: 'retiro' })).p.zona === '');
db.tablas.portal_links[0].zona = '';
ok('link sin zona fija usa la comuna', (await entrar({ link: 'gabriela-x8k2p', portal_direccion: '4' })).p.zona === 'sur-de-chile');

console.log('Si el SQL todavía no se corre');
const cols = Object.keys(datosBase().pedidos[0]).filter(k => !/^link_|reparto_marca/.test(k));
nueva({ sin: ['portal_links', 'repartos'], columnas: { pedidos: cols } });
r = await llamar('GET', '/portal?v=gabriela-x8k2p');
ok('el link de Pichilemu funciona con la lista de antes', r.status === 200 && r.d.vendedora === 'Gabriela' && r.d.estados['nutella 3 kg'] === 'agotado', r);
r = await entrar({ link: 'gabriela-x8k2p' });
ok('el pedido se guarda igual, con el link en el mensaje y su perfil', r.status === 201 && /Link Pichilemu · Gabriela/.test(r.p.mensaje) && r.p.portal_cliente_id === 1 && r.p.vendedora === 'Gabriela', r.p);
ok('la ventana de repartos avisa que falta instalar', (await rep(COD.jessie, 'ver')).status === 503);

console.log('Ventana de repartos: ver');
nueva();
r = await rep(COD.jessie, 'ver');
const nombres = r.d.pedidos.map(p => p.cliente);
ok('trae solo los que le asignaron', r.status === 200 && r.d.encargado === 'Jessie' && nombres.length === 6 && !nombres.includes('Cafetería Los Castaños') && !nombres.includes('Kiosko Caleta'), nombres);
const et = c => r.d.pedidos.find(p => p.cliente === c);
ok('cada uno en su etapa', et('Café Ola Norte').etapa === 'facturar' && et('Surf Bowls Infiernillo').etapa === 'despachar' && et('La Terraza del Mar').etapa === 'ruta' && et('Kiosko El Faro').etapa === 'entregado');
ok('una muestra con guía está por despachar', et('Muestra Hotel Las Dunas').etapa === 'despachar' && et('Muestra Hotel Las Dunas').guia === '812' && et('Muestra Hotel Las Dunas').lineas[0].muestra === true, et('Muestra Hotel Las Dunas'));
ok('los productos vienen separados', et('Hostal Punta de Lobos').lineas.length === 3 && et('Hostal Punta de Lobos').lineas[0].cant === 10, et('Hostal Punta de Lobos').lineas);
db.tablas.pedidos[0].comentario = 'NOTA INTERNA'; db.tablas.pedidos[0].total_factura = 99999;
const crudo = JSON.stringify((await rep(COD.jessie, 'ver')).d);
ok('no salen RUT, email, montos ni la nota interna', !/76\.543|NOTA INTERNA|99999|email|rut"/.test(crudo));
db.tablas.repartos[2].ultimo_acceso = '2026-01-01T00:00:00Z';
await rep(COD.jessie, 'ver');
ok('anota cuándo abrió la lista', Date.now() - new Date(db.tablas.repartos[2].ultimo_acceso) < 5000);
db.tablas.repartos[2].ultimo_acceso = null;
await rep(COD.jessie, 'ver', { oficina: true });
ok('si la abre la oficina no cuenta como visita', db.tablas.repartos[2].ultimo_acceso === null);
ok('el formato no se repite si el nombre ya lo trae', et('Hostal Punta de Lobos').lineas[0].nombre === 'Balde Açaí Nativo 3,6 L' && /\(50 un\)$/.test(et('Hostal Punta de Lobos').lineas[2].nombre), et('Hostal Punta de Lobos').lineas);
ok('lo interno no aparece', await (async () => { db.tablas.pedidos.push({ ...db.tablas.pedidos[1], id: 9001, emp: 'Traslado', tipo: 'traslado' }); return !(await rep(COD.jessie, 'ver')).d.pedidos.some(p => p.id === 9001); })());
ok('un código inventado da 404', (await rep('z'.repeat(32), 'ver')).status === 404 && (await rep('corto', 'ver')).status === 404);
ok('un código con trampa no llega a la base', (await rep('a'.repeat(24) + '&activo=eq.true', 'ver')).status === 404);
ok('desde otro sitio se rechaza', (await llamar('POST', '/reparto', { cuerpo: { codigo: COD.jessie, accion: 'ver' }, origen: 'https://otro.cl' })).status === 403);
db.tablas.repartos[2].activo = false;
ok('un reparto desactivado deja de entrar', (await rep(COD.jessie, 'ver')).status === 404);

console.log('Ventana de repartos: mover');
nueva();
let p = de('Surf Bowls Infiernillo');
r = await rep(COD.jessie, 'mover', { id: p.id, de: 'despachar', a: 'ruta' });
ok('por despachar → en ruta', r.status === 200 && p.estado === 'en-ruta' && r.d.pedido.etapa === 'ruta' && p.reparto_marca.quien === 'Jessie', r);
r = await rep(COD.jessie, 'mover', { id: p.id, de: 'ruta', a: 'entregado', recibe: '  Diego   P. ' });
ok('en ruta → entregado, con quién recibió', p.estado === 'entregado' && p.recibe === 'Diego P.' && p.fecha_entrega === dia(0), p);
r = await rep(COD.jessie, 'mover', { id: p.id, de: 'entregado', a: 'ruta' });
ok('el reverso: entregado → en ruta, y se va quién recibió', p.estado === 'en-ruta' && p.recibe === '');
r = await rep(COD.jessie, 'mover', { id: p.id, de: 'ruta', a: 'despachar' });
ok('el reverso: en ruta → por despachar', p.estado === 'facturado');
p = de('Hostal Punta de Lobos');
await rep(COD.jessie, 'mover', { id: p.id, de: 'despachar', a: 'entregado' });
ok('directo a entregado, con la fecha de hoy si no tenía', p.estado === 'entregado' && p.fecha_entrega === dia(0));
await rep(COD.jessie, 'mover', { id: p.id, de: 'entregado', a: 'despachar' });
ok('al deshacer, la fecha vuelve a quedar vacía', p.estado === 'facturado' && p.fecha_entrega === null, p);
p = de('Café Ola Norte');
r = await rep(COD.jessie, 'mover', { id: p.id, de: 'facturar', a: 'entregado' });
ok('sin factura no se mueve', r.status === 409 && p.estado === 'pendiente' && /factura/.test(r.d.error), r);
p = de('La Terraza del Mar'); p.factura_num = '';
await rep(COD.jessie, 'mover', { id: p.id, de: 'ruta', a: 'entregado' });
ok('si salió sin factura, queda «entregado sin facturar»', p.estado === 'entregado-sin-facturar');
p = de('Muestra Hotel Las Dunas');
await rep(COD.jessie, 'mover', { id: p.id, de: 'despachar', a: 'ruta' });
await rep(COD.jessie, 'mover', { id: p.id, de: 'ruta', a: 'despachar' });
ok('una muestra vuelve a su estado, no a facturado', p.estado === 'pendiente');
p.guia_num = '';
r = await rep(COD.jessie, 'mover', { id: p.id, de: 'facturar', a: 'ruta' });
ok('una muestra sin guía espera en la primera etapa y no se mueve', r.status === 409 && /guía de despacho/.test(r.d.error) && p.estado === 'pendiente' &&
  (await rep(COD.jessie, 'ver')).d.pedidos.find(x => x.id === p.id).etapa === 'facturar', r);
p.sin_guia = true;
ok('«no lleva guía» no vale en una muestra', (await rep(COD.jessie, 'ver')).d.pedidos.find(x => x.id === p.id).etapa === 'facturar');
p = de('Buscar etiquetas en la imprenta'); p.reparto_id = 3; p.sin_guia = true;
ok('en una tarea sí', (await rep(COD.jessie, 'ver')).d.pedidos.find(x => x.id === p.id).etapa === 'despachar');
p = de('Cafetería Los Castaños');
r = await rep(COD.jessie, 'mover', { id: p.id, a: 'ruta' });
ok('no puede tocar un pedido de otra persona', r.status === 409 && p.estado === 'facturado');
r = await rep(COD.gabriela, 'mover', { id: p.id, de: 'ruta', a: 'entregado' });
ok('si la lista estaba vieja, avisa y no pisa', r.status === 409 && r.d.cambio && p.estado === 'facturado');
p.devuelto_tipo = 'no-entregado';
ok('lo devuelto lo decide la oficina', (await rep(COD.gabriela, 'mover', { id: p.id, de: 'despachar', a: 'ruta' })).status === 409);
p.devuelto_tipo = null;
r = await rep(COD.gabriela, 'mover', { id: p.id, de: 'despachar', a: 'facturar' });
ok('no puede mandar a facturar ni inventar estados', r.status === 400 && (await rep(COD.gabriela, 'mover', { id: p.id, a: 'anulado' })).status === 400 && p.estado === 'facturado');
await rep(COD.gabriela, 'mover', { id: p.id, de: 'despachar', a: 'ruta', factura_num: '1', emp: 'Otra', zona: 'pichilemu', reparto_id: 3 });
ok('no puede cambiar ningún otro dato', p.emp === 'Cafetería Los Castaños' && p.factura_num === '3699' && p.zona === 'san-vicente' && p.reparto_id === 2);
const sz = de('Kiosko Caleta'); sz.zona = 'pichilemu';
ok('estar en su zona no se lo asigna', !(await rep(COD.jessie, 'ver')).d.pedidos.some(x => x.id === sz.id));
sz.zona = ''; sz.reparto_id = 3;
ok('y lo ve apenas se lo asignan, aunque no tenga zona', (await rep(COD.jessie, 'ver')).d.pedidos.some(x => x.id === sz.id));
sz.reparto_id = null; sz.zona = 'litoral';
const nos = (await rep(COD.nosotros, 'ver')).d.pedidos.map(x => x.cliente);
ok('lo que no tiene a nadie es nuestro', nos.includes('Mercado Verde') && nos.includes('Local sin zona') && nos.includes('Kiosko Caleta') && !nos.includes('Surf Bowls Infiernillo') && !nos.some(x => /Traslado/.test(x)), nos);

nueva();
p = de('Surf Bowls Infiernillo'); p.ruta_id = 7;
r = await rep(COD.jessie, 'ver');
ok('si la oficina lo sube a un camión nuestro, lo ve pero no lo entrega', r.d.pedidos.find(x => x.id === p.id).camion === true && (await rep(COD.jessie, 'mover', { id: p.id, a: 'ruta' })).status === 409 && p.estado === 'facturado');
p = de('Mercado Verde'); p.ruta_id = 7;
ok('en el reparto propio sí se mueve', (await rep(COD.nosotros, 'mover', { id: p.id, a: 'ruta' })).status === 200 && p.estado === 'en-ruta');

console.log('Stock de referencia');
nueva();
const disp = async q => (await llamar('GET', '/disponible' + q, { token: 'admin-de-prueba' })).d;
let s = await disp('?link=2');
ok('el link de Jessie mira su bodega', s.bodega === 'Bodega Pichilemu' && s.propia === true, s);
// 30 en Pichilemu menos 6 + 10 pedidos y sin salir, de los de Jessie
ok('y descuenta solo lo comprometido de ahí', s.productos.find(x => x.id === 4).disponible === 14, s.productos);
s = await disp('?canal=general');
ok('el general mira la del camión, sin lo de los repartos', s.bodega === 'Bodega Oficina' && s.productos.find(x => x.id === 4).disponible === 140 - 12 - 2 - 5 - 2, s.productos);
s = await disp('?link=1');
ok('el de Gabriela, la suya', s.bodega === 'Bodega San Vicente' && s.productos.find(x => x.id === 4).disponible === 10, s.productos);
db.tablas.portal_links[0].bodega_id = null;
s = await disp('?link=1');
ok('un link sin bodega propia usa la del camión', s.bodega === 'Bodega Oficina' && s.propia === false);

console.log('Lo de siempre');
ok('/salud dice v82', /^v82/.test((await llamar('GET', '/salud')).d.version));
ok('el bodeguero sigue igual', (await llamar('PATCH', '/supabase/pedidos?id=eq.1302', { token: 'bodega-de-prueba', cuerpo: { estado: 'en-ruta' } })).status === 204 &&
  (await llamar('PATCH', '/supabase/pedidos?id=eq.1302', { token: 'bodega-de-prueba', cuerpo: { reparto_marca: {} } })).status === 403);
const tras = doc => ({ token: 'bodega-de-prueba', cuerpo: [{ tipo: 'traslado', producto_id: 4, bodega_id: 1, bodega_destino_id: 3, cantidad: 2, medida: 'caja', ...(doc ? { doc } : {}) }] });
r = await llamar('POST', '/supabase/bod_movimientos', tras());
ok('un traslado directo sin guía no se anota', r.status === 403 && /guía de despacho/.test(r.d.error), r);
ok('con guía sí', (await llamar('POST', '/supabase/bod_movimientos', tras('Guía 90'))).status === 201);
ok('el bodeguero no pone guías', (await llamar('PATCH', '/supabase/pedidos?id=eq.1302', { token: 'bodega-de-prueba', cuerpo: { guia_num: '1' } })).status === 403);
ok('la oficina edita como antes', (await llamar('PATCH', '/supabase/pedidos?id=eq.1302', { token: 'admin-de-prueba', cuerpo: { zona: 'litoral' } })).status === 204);
let limite = 0; for (let i = 0; i < 95; i++) if ((await llamar('POST', '/reparto', { cuerpo: { codigo: 'q'.repeat(32), accion: 'ver' }, ip: '9.9.9.9' })).status === 429) limite++;
ok('hay tope de consultas por conexión', limite > 0);

// ══ v81 ══
const A = { token: 'admin-de-prueba' }, B = { token: 'bodega-de-prueba' };
const stock = (id, c = {}, t = A) => llamar('POST', '/stock-pedido', { ...t, cuerpo: { id, quien: 'Martín', ...c } });
const anular = (id, c = {}, t = A) => llamar('POST', '/anular-pedido', { ...t, cuerpo: { id, razon: 'Cliente canceló', quien: 'Mariela', ...c } });
const movs = id => db.tablas.bod_movimientos.filter(m => m.pedido_id === id);
const estado = (id, e) => llamar('PATCH', `/supabase/pedidos?id=eq.${id}`, { ...A, cuerpo: { estado: e } });
const neto = id => { const n = {}; movs(id).forEach(m => { const k = m.bodega_id + '/' + m.producto_id; n[k] = (n[k] || 0) + (m.tipo === 'salida' ? 1 : -1) * m.cantidad; }); return Object.fromEntries(Object.entries(n).filter(([, v]) => v)); };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('El stock sale solo');
nueva();
let q = de('Mercado Verde');                                    // facturado, lo entregamos nosotros
r = await stock(q.id);
ok('por despachar no descuenta', r.d.ok && r.d.hechas === 0 && !movs(q.id).length, r.d);
await estado(q.id, 'en-ruta'); r = await stock(q.id);
ok('al salir a ruta descuenta de la bodega del camión', r.d.hechas === 1 && igual(neto(q.id), { '1/6': 6 }), [r.d, neto(q.id)]);
let m0 = movs(q.id)[0];
ok('la salida lleva factura, motivo y quién', m0.doc === '3702' && m0.motivo_id === 1 && m0.usuario === 'Martín' && /al salir a ruta/.test(m0.nota) && m0.medida === 'caja', m0);
ok('devuelve los movimientos del pedido', r.d.movs.length === 1 && r.d.movs[0].bodega_id === 1);
await estado(q.id, 'entregado'); r = await stock(q.id);
ok('al entregar no descuenta de nuevo', r.d.ok && r.d.hechas === 0 && movs(q.id).length === 1);
await estado(q.id, 'facturado'); r = await stock(q.id);
ok('si vuelve a Por despachar, el stock vuelve', r.d.vueltas === 1 && igual(neto(q.id), {}), r.d);
ok('la reversa apunta a su original', movs(q.id)[1].revierte_a === m0.id && movs(q.id)[1].tipo === 'entrada' && movs(q.id)[1].bodega_id === 1);
await estado(q.id, 'entregado'); r = await stock(q.id);
ok('y si sale otra vez, descuenta otra vez', r.d.hechas === 1 && igual(neto(q.id), { '1/6': 6 }), neto(q.id));
q = de('Surf Bowls Infiernillo');                               // de Jessie, con bodega propia
await estado(q.id, 'entregado'); r = await stock(q.id);
ok('directo a Entregado también descuenta', r.d.hechas === 2, r.d);
ok('sale de la bodega de quien lo entrega', igual(neto(q.id), { '3/6': 4, '3/5': 2 }), neto(q.id));
q = de('Hostal Punta de Lobos');
q.detalle = 'Balde Açaí Nativo 3,6 L (3,6 L) x10, Granola Zero 1 kg (1 kg) x2'; q.salida_bodegas = { 'granola zero 1 kg (1 kg)': 2 };
await estado(q.id, 'en-ruta'); r = await stock(q.id);
ok('la bodega elegida para un producto manda', igual(neto(q.id), { '3/4': 10, '2/7': 2 }), neto(q.id));
q.reparto_id = null; q.salida_bodegas = null; r = await stock(q.id, { rehacer: true });
ok('si cambia quién lo entrega, sale de la otra bodega', r.d.vueltas === 2 && r.d.hechas === 2 && igual(neto(q.id), { '1/4': 10, '1/7': 2 }), [r.d.vueltas, r.d.hechas, neto(q.id)]);
q = de('Muestra Hotel Las Dunas'); q.estado = 'en-ruta'; r = await stock(q.id);
ok('una muestra sale con su motivo y su guía', r.d.hechas === 1 && movs(q.id)[0].motivo_id === 2 && movs(q.id)[0].doc === 'Guía 812', movs(q.id));
q = de('Degustación Feria Vitacura'); q.estado = 'entregado'; q.guia_num = '900'; r = await stock(q.id);
ok('lo que no es venta usa la razón del pedido', r.d.hechas === 2 && movs(q.id).every(m => m.motivo_id === 2), r.d);

console.log('Cuando no se puede descontar');
q = de('Gimnasio Tagua'); q.estado = 'entregado-sin-facturar'; r = await stock(q.id);
ok('una venta sin factura espera su factura', r.status === 200 && r.d.ok === false && /factura/.test(r.d.motivo) && !movs(q.id).length, r.d);
q.factura_num = '3800'; q.estado = 'entregado'; r = await stock(q.id);
ok('con la factura, descuenta', r.d.hechas === 2);
q = de('Cafetería Volcán'); q.estado = 'en-ruta'; q.detalle += ', Cosa Inventada (1 kg) x3'; r = await stock(q.id);
ok('un producto que no calza: todo o nada, y dice cuál', !r.d.ok && /Cosa Inventada/.test(r.d.motivo) && !movs(q.id).length, r.d);
q = de('Traslado · Almafrigo → Bodega Pichilemu'); q.estado = 'entregado'; r = await stock(q.id);
ok('un traslado no descuenta por aquí', r.d.ok && r.d.hechas === 0 && !movs(q.id).length);
q = de('Buscar etiquetas en la imprenta'); q.estado = 'entregado'; r = await stock(q.id);
ok('una tarea no descuenta', r.d.ok && !movs(q.id).length);
nueva(); db.tablas.bod_config.push({ clave: 'corte_pedidos', valor: new Date().toISOString() });
q = de('Mercado Verde'); q.estado = 'entregado'; r = await stock(q.id);
ok('lo anterior al corte no descuenta', r.d.ok && r.d.hechas === 0 && !movs(q.id).length, r.d);
nueva(); q = de('Mercado Verde'); q.estado = 'en-ruta'; q.devuelto_tipo = 'no-entregado'; r = await stock(q.id);
ok('lo devuelto lo decide la oficina', r.d.ok && r.d.hechas === 0);
r = await stock(99999); ok('un pedido que no existe', r.status === 200 && !r.d.ok);

console.log('Quién puede y dobles descuentos');
nueva(); q = de('Mercado Verde'); q.estado = 'en-ruta';
ok('sin clave no', (await stock(q.id, {}, {})).status === 401 && (await anular(q.id, {}, {})).status === 401);
ok('producción no', (await stock(q.id, {}, { token: 'produccion-de-prueba' })).status === 401);
ok('el encargado de bodega sí mueve stock', (await stock(q.id, {}, B)).d.hechas === 1);
ok('pero no anula', (await anular(q.id, {}, B)).status === 403 && q.estado === 'en-ruta');
const vieja = { fecha: dia(0), tipo: 'salida', producto_id: 6, bodega_id: 1, cantidad: 6, medida: 'caja', motivo_id: 1, doc: '3702', pedido_id: q.id, nota: 'Pedido #1 · al entregar' };
r = await llamar('POST', '/supabase/bod_movimientos', { ...A, cuerpo: [vieja] });
ok('una página abierta desde antes no descuenta dos veces', r.status === 409 && /Recarga/.test(r.d.error) && movs(q.id).length === 1, r);
r = await llamar('POST', '/supabase/bod_movimientos', { ...A, cuerpo: [{ ...vieja, cantidad: 1, nota: 'Pedido #1 · cambio en el pedido' }] });
ok('sumar un producto al pedido sí se puede', r.status === 201);
r = await llamar('POST', '/supabase/bod_movimientos', { ...A, cuerpo: [{ ...vieja, pedido_id: null }] });
ok('un movimiento sin pedido pasa como siempre', r.status === 201);
db.sinFunciones = true;
r = await anular(q.id); ok('sin el SQL de la v81 dice qué falta', r.status === 503 && /v81/.test(r.d.error), r);
db.sinFunciones = false;

console.log('Anular');
r = await anular(q.id, { razon: '  ' }); ok('sin razón no se anula', r.status === 400 && /razón/.test(r.d.error) && q.estado === 'en-ruta', r);
r = await anular(q.id, { detalle: 'Cerró el local', nota_credito: '88' });
ok('anula y devuelve el stock', r.status === 200 && r.d.devueltos === 2 && igual(neto(q.id), {}), [r, neto(q.id)]);
ok('guarda razón, detalle, quién, cuándo y nota de crédito', q.estado === 'anulado' && q.anulado_razon === 'Cliente canceló' && q.anulado_detalle === 'Cerró el local' && q.anulado_por === 'Mariela' && q.nota_credito === '88' && q.anulado_desde === 'en-ruta' && !!q.anulado_en, q);
r = await anular(q.id); ok('dos veces no', r.status === 409 && /ya estaba anulado/.test(r.d.error) && movs(q.id).length === 4, r);
q = de('Bowl Lab'); r = await anular(q.id, { razon: 'Pedido duplicado' });
ok('uno que no había descontado no mueve bodega', r.d.devueltos === 0 && !movs(q.id).length && q.estado === 'anulado');
r = await llamar('PATCH', `/supabase/pedidos?id=eq.${q.id}`, { ...A, cuerpo: { factura_num: '1', estado: 'facturado' } });
ok('una página vieja no lo revive', r.status === 400 && q.estado === 'anulado', r);
r = await llamar('PATCH', `/supabase/pedidos?id=eq.${q.id}`, { ...B, cuerpo: { estado: 'en-ruta' } });
ok('el encargado de bodega tampoco', r.status === 400 && q.estado === 'anulado');
ok('en el portal no se puede mandar un pedido anulado', (await llamar('POST', '/supabase/pedidos', { cuerpo: { emp: 'X', detalle: 'Y x1', estado: 'anulado', anulado_razon: 'z' } })).status === 201 && de('X').estado !== 'anulado' && !de('X').anulado_razon);

console.log('Repartidores');
nueva(); q = de('Surf Bowls Infiernillo');
r = await rep(COD.jessie, 'mover', { id: q.id, a: 'ruta' });
ok('en ruta desde su link descuenta su bodega', r.status === 200 && igual(neto(q.id), { '3/6': 4, '3/5': 2 }) && movs(q.id)[0].usuario === 'Jessie', [r, neto(q.id)]);
await rep(COD.jessie, 'mover', { id: q.id, a: 'entregado' }); ok('entregar no repite', movs(q.id).length === 2);
await rep(COD.jessie, 'mover', { id: q.id, a: 'despachar' }); ok('si lo devuelve, el stock vuelve', igual(neto(q.id), {}));
await rep(COD.jessie, 'mover', { id: q.id, a: 'ruta' }); ok('y sale de nuevo', igual(neto(q.id), { '3/6': 4, '3/5': 2 }));
await anular(q.id, { razon: 'Sin stock' });
r = await rep(COD.jessie, 'ver');
ok('en su link deja de estar y le avisa', !r.d.pedidos.some(p => p.id === q.id) && r.d.anulados.length === 1 && r.d.anulados[0].cliente === 'Surf Bowls Infiernillo' && !JSON.stringify(r.d.anulados).includes('Sin stock'), r.d.anulados);
ok('a otra persona no le aparece', !(await rep(COD.gabriela, 'ver')).d.anulados.length);
r = await rep(COD.jessie, 'mover', { id: q.id, a: 'entregado' }); ok('no lo puede entregar', r.status === 409 && /anuló/.test(r.d.error), r);
q = de('Kiosko El Faro'); await anular(q.id); ok('un entregado que se anula no le avisa', (await rep(COD.jessie, 'ver')).d.anulados.length === 1);
q = de('Hostal Punta de Lobos'); q.detalle = 'Nada Conocido (x) x1'; r = await rep(COD.jessie, 'mover', { id: q.id, a: 'ruta' });
ok('si no calza, igual lo puede mover', r.status === 200 && q.estado === 'en-ruta' && !movs(q.id).length);
db.sinFunciones = true; q = de('La Terraza del Mar'); r = await rep(COD.jessie, 'mover', { id: q.id, a: 'entregado' });
ok('sin el SQL nuevo, los repartos siguen funcionando', r.status === 200 && q.estado === 'entregado'); db.sinFunciones = false;

// ══ v82 ══
console.log('Choferes');
nueva();
db.tablas.bod_rutas.push({ id: 7, fecha: dia(0), camion: 'camion-1', chofer: 'Álvaro', chofer_id: 5, estado: 'en_bodega' }, { id: 8, fecha: dia(0), camion: 'camion-2', chofer: 'Michael', chofer_id: 6, estado: 'en_bodega' }, { id: 9, fecha: dia(-40), camion: 'camion-1', chofer: 'Álvaro', chofer_id: 5, estado: 'cerrada' });
de('Mercado Verde').ruta_id = 7; de('Traslado · Almafrigo → Bodega Pichilemu').ruta_id = 7; de('Traslado · Almafrigo → Bodega Pichilemu').guia_num = '50'; de('Cafetería Volcán').ruta_id = 8; de('Kiosko Caleta').ruta_id = 9;
de('Bowl Lab').reparto_id = 5;
r = await rep(COD.alvaro, 'ver'); let nom = r.d.pedidos.map(p => p.cliente).sort().join('|');
ok('un chofer ve lo de su camión y lo que le asignaron', nom === 'Bowl Lab|Mercado Verde|Traslado · Almafrigo → Bodega Pichilemu', nom);
ok('no dice que va en otro camión', r.d.pedidos.every(p => !p.camion));
ok('ni ve el RUT', !JSON.stringify(r.d).includes('76.543.210'));
ok('el de otro camión no', !nom.includes('Volcán') && (await rep(COD.michael, 'ver')).d.pedidos.map(p => p.cliente).join() === 'Cafetería Volcán');
r = await rep(COD.tono, 'ver'); ok('si su pedido va en un camión nuestro, lo ve pero no lo mueve', r.d.pedidos.length === 1 && r.d.pedidos[0].camion === true && (await rep(COD.tono, 'mover', { id: de('Cafetería Volcán').id, a: 'ruta' })).status === 409);
r = await rep(COD.alvaro, 'mover', { id: de('Mercado Verde').id, a: 'ruta' });
ok('mueve lo de su camión y descuenta', r.status === 200 && de('Mercado Verde').estado === 'en-ruta' && igual(neto(de('Mercado Verde').id), { '1/6': 6 }), r);
ok('un traslado lo mueve sin descontar', (await rep(COD.alvaro, 'mover', { id: de('Traslado · Almafrigo → Bodega Pichilemu').id, a: 'entregado' })).status === 200 && !movs(de('Traslado · Almafrigo → Bodega Pichilemu').id).length);
ok('lo del camión de otro no', (await rep(COD.alvaro, 'mover', { id: de('Cafetería Volcán').id, a: 'ruta' })).status === 409);
de('Mercado Verde').ruta_id = 8; ok('si bodega lo cambia de camión, cambia de chofer', !(await rep(COD.alvaro, 'ver')).d.pedidos.some(p => p.cliente === 'Mercado Verde') && (await rep(COD.michael, 'ver')).d.pedidos.some(p => p.cliente === 'Mercado Verde'));
de('Traslado · Almafrigo → Bodega Pichilemu').reparto_id = 3; ok('lo interno no lo ve quien tiene su bodega', !(await rep(COD.jessie, 'ver')).d.pedidos.some(p => /Traslado/.test(p.cliente)));
await llamar('PATCH', '/supabase/bod_rutas?id=eq.8', { ...B, cuerpo: { chofer: 'ALVARO' } }); ok('si bodega cambia el nombre del chofer, cambia quién lo ve', db.tablas.bod_rutas[1].chofer_id === 5 && (await rep(COD.alvaro, 'ver')).d.pedidos.some(p => p.cliente === 'Cafetería Volcán'));

console.log(`\n${bien} bien · ${mal.length} mal`);
process.exit(mal.length ? 1 : 0);
