// v79 y v80 · Worker: links de compra con catálogo propio y repartos.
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
ok('/salud dice v80', /^v80/.test((await llamar('GET', '/salud')).d.version));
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

console.log(`\n${bien} bien · ${mal.length} mal`);
process.exit(mal.length ? 1 : 0);
