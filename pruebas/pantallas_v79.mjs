// v79 a v85 · Las pantallas en un navegador de verdad, contra el Worker y una base
// de mentira. Requiere Playwright y Chrome:  node pruebas/pantallas_v79.mjs
// Con FOTOS=carpeta guarda capturas.
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Sim } from './sim.mjs';
import { datosBase, COD, dia } from './datos.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');

const raiz = new URL('../', import.meta.url);
const { default: worker } = await import('data:text/javascript;base64,' + readFileSync(new URL('worker.js', raiz)).toString('base64'));
const SITIO = 'https://nativoacaichilem.github.io/nativo-portal/';
const env = { SUPABASE_KEY: 'x', ADMIN_TOKEN: 'clave', BODEGA_TOKEN: 'b', PRODUCCION_TOKEN: 'p' };
const FOTOS = process.env.FOTOS; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
let bien = 0; const mal = [];
const ok = (t, c, x) => { if (c) bien++; else { mal.push(t); console.log('  ✗', t, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };

const nav = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let db, cortado = false;
const fetchReal = globalThis.fetch;
const nueva = () => { db = new Sim(datosBase()); globalThis.fetch = db.fetch; cortado = false; };
let ip = 0;
async function pagina(ancho, alto, movil) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: movil ? 2 : 1, isMobile: !!movil, hasTouch: !!movil,
    locale: 'es-CL', timezoneId: 'America/Santiago', permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  p.errores = []; p.dialogos = [];
  p.on('pageerror', e => p.errores.push(e.message));
  p.on('dialog', d => { p.dialogos.push(d.message()); d.accept(); });
  const miIp = '10.1.0.' + (++ip);
  await ctx.route('**/*', async ruta => {
    const u = new URL(ruta.request().url());
    if (u.href.startsWith(SITIO)) {
      const f = new URL(u.pathname.replace('/nativo-portal/', '') || 'index.html', raiz);
      return existsSync(f) ? ruta.fulfill({ body: readFileSync(f), contentType: 'text/html; charset=utf-8' }) : ruta.fulfill({ status: 404, body: '' });
    }
    if (u.host === 'nativo-proxy.mkitzing.workers.dev') {
      if (cortado) return ruta.abort();
      const q = ruta.request();
      const h = { ...q.headers(), origin: 'https://nativoacaichilem.github.io', 'cf-connecting-ip': miIp };
      const r = await worker.fetch(new Request(q.url(), { method: q.method(), headers: h, body: q.postData() || undefined }), env);
      return ruta.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
    }
    return ruta.abort();   // las fuentes
  });
  return p;
}
const llamarWorker = (ruta, c) => worker.fetch(new Request('https://nativo-proxy.mkitzing.workers.dev' + ruta, { method: 'POST', body: JSON.stringify(c),
  headers: { Origin: 'https://nativoacaichilem.github.io', 'CF-Connecting-IP': '10.9.9.9' } }), env);
const foto = async (p, n, op = {}) => { if (FOTOS) await p.screenshot({ path: `${FOTOS}/${n}.png`, ...op }); };
const ped = e => db.tablas.pedidos.find(p => p.emp === e);
const sinDesborde = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

// ══ Ventana de repartos ══
console.log('Ventana de repartos (celular)');
nueva();
let p = await pagina(390, 844, true);
await p.goto(SITIO + 'repartos.html#' + COD.jessie);
await p.waitForSelector('.tj');
ok('saluda con lo que falta entregar', /4 pedidos por entregar/.test(await p.textContent('#saludo')), await p.textContent('#saludo'));
ok('dice de quién es', /^Jessie$/.test(await p.textContent('#zonas')));
ok('las cuatro etapas con su cuenta', (await p.$$eval('.est .n', x => x.map(e => e.textContent).join())) === '1,3,1,1', await p.$$eval('.est .n', x => x.map(e => e.textContent)));
ok('parte en Por despachar, lo prioritario primero', (await p.textContent('.tj h2')) === 'Hostal Punta de Lobos');
ok('no se sale de la pantalla', await sinDesborde(p));
await foto(p, '1-reparto-despachar');
await foto(p, '1b-reparto-despachar-completa', { fullPage: true });
ok('los botones se alcanzan con el dedo', (await p.$$eval('.tj button, .tj a', x => Math.min(...x.map(e => e.getBoundingClientRect().height)))) >= 44);
ok('llama y abre WhatsApp con el número completo', await p.$eval('.tj a[href^="tel:"]', a => a.getAttribute('href')) === 'tel:+56955550103' && !!(await p.$('.tj a[href="https://wa.me/56955550103"]')));
await p.click('.carga summary');
ok('suma lo que hay que cargar', /10\s*Balde Açaí Nativo/.test((await p.textContent('.carga')).replace(/\s+/g, ' ')), await p.textContent('.carga'));
const t = e => p.locator('.tj', { hasText: e });
await t('Surf Bowls').getByRole('button', { name: 'Poner en ruta' }).click();
await p.waitForSelector('#toast:not([hidden])');
ok('pasa a en ruta', ped('Surf Bowls Infiernillo').estado === 'en-ruta' && /en ruta/.test(await p.textContent('#toast')));
await foto(p, '2-reparto-aviso');
await p.getByRole('button', { name: 'Deshacer' }).click();
await p.waitForFunction(() => document.querySelectorAll('.est .n')[1].textContent === '3');
ok('Deshacer lo devuelve', ped('Surf Bowls Infiernillo').estado === 'facturado');
await p.click('[data-etapa=ruta]');
await t('La Terraza del Mar').getByRole('button', { name: 'Marcar entregado' }).click();
await foto(p, '3-reparto-entregar');
await p.fill('.conf input', 'Pablo');
await p.getByRole('button', { name: 'Confirmar entrega' }).click();
await p.waitForSelector('.vacio');
ok('entrega con quién recibió', ped('La Terraza del Mar').estado === 'entregado' && ped('La Terraza del Mar').recibe === 'Pablo');
await p.click('[data-etapa=entregado]');
await p.waitForSelector('.dia');
await foto(p, '4-reparto-entregados');
await t('La Terraza del Mar').getByRole('button', { name: 'Volver a por despachar' }).click();
await p.waitForFunction(() => document.querySelectorAll('.est .n')[1].textContent === '4');
ok('el reverso completo desde entregado', ped('La Terraza del Mar').estado === 'facturado');
await p.click('[data-etapa=facturar]');
ok('sin factura no hay botones para moverlo', (await p.$$('.tj .acc')).length === 0 && /Esperando su factura/.test(await p.textContent('.tj')));
ok('la primera etapa se llama Por documentar', /Por documentar/.test(await p.textContent('[data-etapa=facturar]')));
await foto(p, '5-reparto-por-documentar');
// la oficina lo cambia mientras la lista está abierta
await p.click('[data-etapa=despachar]');
ped('Hostal Punta de Lobos').estado = 'entregado';
await t('Hostal Punta de Lobos').getByRole('button', { name: 'Poner en ruta' }).click();
await p.waitForSelector('.toast.mal:not([hidden])');
ok('si la oficina lo cambió antes, avisa y se pone al día', ped('Hostal Punta de Lobos').estado === 'entregado' && !(await t('Hostal Punta de Lobos').count()));
cortado = true;
await p.click('#act');
await p.waitForSelector('.aviso.mal');
ok('sin señal se queda con la lista que tenía', (await p.$$('.tj')).length > 0);
await foto(p, '6-reparto-sin-senal');
cortado = false;
await p.goto('about:blank'); await p.goto(SITIO + 'repartos.html');
await p.waitForSelector('.est');
ok('recuerda el link en ese celular', /Jessie/.test(await p.textContent('#zonas')));
db.tablas.repartos[2].codigo = 'e'.repeat(32);
await p.click('#act'); await p.waitForSelector('#puerta:not([hidden])');
ok('si se cambia el link, el anterior deja de servir', /ya no está activo/.test(await p.textContent('#puerta-txt')));
ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

nueva();
p = await pagina(390, 844, true);
await p.goto(SITIO + 'repartos.html#' + COD.tono); await p.waitForSelector('.tj');
ok('cada uno ve solo lo suyo', (await p.$$('.tj')).length === 1 && /Pucón/.test(await p.textContent('.tj')));
await p.context().close();
p = await pagina(320, 640, true);
await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('.tj');
ok('cabe en un celular chico', await sinDesborde(p));
await foto(p, '7-reparto-320');
await p.context().close();
p = await pagina(1280, 800);
await p.goto(SITIO + 'repartos.html#' + COD.nosotros); await p.waitForSelector('.tj');
ok('con varias zonas dice cuál es cada una', /Santiago Oriente|Litoral/.test(await p.textContent('.tj .marcas')));
await foto(p, '8-reparto-computador');
await p.context().close();

// ══ Portal por un link ══
console.log('Portal de clientes por un link');
nueva();
p = await pagina(390, 844, true);
await p.goto(SITIO + 'index.html?l=jessie-m4q7r');
await p.waitForSelector('#pich-nota:not([style*="none"])');
ok('dice de quién es el link', (await p.textContent('#pich-nota')) === 'Pedidos Pichilemu · te atiende Jessie', await p.textContent('#pich-nota'));
ok('no muestra el calendario de Santiago', await p.$eval('#cal-portal', e => e.hidden));
await foto(p, '9-portal-link');
await p.click('text=Ya tengo mis datos');
await p.fill('#r-rut', '76.543.210-3'); await p.fill('#r-pin', '1234'); await p.click('#b-rut');
await p.waitForSelector('text=Local San Vicente');
await p.locator('text=Local Pichilemu').first().click();
await p.waitForTimeout(300);
if (!(await p.isVisible('#screen-catalogo'))) { const b = p.locator('#ac-perfil button.btn-primary, #ac-perfil .btn-primary').first(); if (await b.count()) await b.click(); }
await p.waitForSelector('#screen-catalogo', { state: 'visible' });
ok('el catálogo es el del link', await p.evaluate(() => estadoDe('Nutella 3 kg') === 'agotado' && estadoDe('Té Matcha 1 kg') === 'oculto' && !document.body.innerHTML.includes('>Té Matcha 1 kg<')));
await p.evaluate(() => { qtys['Balde Açaí Nativo 3,6 L'] = 3; updateCart(); });
await p.evaluate(() => irAOC());
ok('la orden dice quién atiende', /Pichilemu · Jessie/.test(await p.textContent('#screen-oc')));
await p.click('#btn-enviar'); await p.waitForTimeout(200);
if (await p.isEnabled('#btn-enviar')) await p.click('#btn-enviar');
await p.waitForSelector('text=Número de pedido');
await foto(p, '9b-portal-confirmado');
const nuevo = db.tablas.pedidos.at(-1);
ok('el pedido entra con link, quién atiende y zona', nuevo.link_nombre === 'Pichilemu' && nuevo.vendedora === 'Jessie' && nuevo.zona === 'pichilemu' && nuevo.estado === 'pendiente' && /x3$/.test(nuevo.detalle), nuevo);
const lista = (await (await worker.fetch(new Request('https://w.test/reparto', { method: 'POST', headers: { origin: 'https://nativoacaichilem.github.io' }, body: JSON.stringify({ codigo: COD.jessie, accion: 'ver' }) }), env)).json()).pedidos;
ok('y queda asignado a Jessie, que ya lo ve', nuevo.reparto_id === 3 && lista.some(x => x.id === nuevo.id));
ok('sin errores', !p.errores.length, p.errores);
await p.goto(SITIO + 'index.html?pichilemu=gabriela-x8k2p');
await p.waitForSelector('#pich-nota:not([style*="none"])');
ok('un link antiguo sigue abriendo', /San Vicente · te atiende Gabriela/.test(await p.textContent('#pich-nota')));
await p.goto(SITIO + 'index.html?l=eliminado');
await p.waitForFunction(() => /ya no está activo/.test(document.getElementById('pich-nota').textContent));
ok('un link eliminado no deja entrar', await p.$eval('#ac-inicio .opcion', b => b.disabled));
await p.goto(SITIO + 'index.html');
await p.waitForSelector('#cal-portal:not([hidden])');
ok('el portal general queda como estaba', !(await p.isVisible('#pich-nota')));
await p.context().close();

// ══ Panel ══
console.log('Panel de la oficina');
nueva();
p = await pagina(1360, 900);
const entrar = async h => { await p.goto(SITIO + 'admin.html' + h); await p.fill('#pin', 'clave'); await p.click('#bentrar'); await p.waitForSelector('.fila-ped', { state: 'attached' }); await p.waitForTimeout(700); };
await entrar('#pedidos');
ok('Por documentar dice por qué link entró', /🔗 Pichilemu · Jessie/.test(await p.textContent('#tbody')), (await p.textContent('#tbody')).slice(0, 300));
await foto(p, '10-panel-por-documentar');
ok('un pedido sin zona se arregla en la fila', await p.locator('.fila-ped', { hasText: 'Local sin zona' }).locator('select.zona-pon').count() === 1);
await p.locator('.fila-ped', { hasText: 'Local sin zona' }).locator('select.zona-pon').selectOption('san-vicente');
await p.waitForFunction(() => /Local sin zona: San Vicente/.test(document.body.innerText));
ok('y queda guardada, sin decidir quién entrega', ped('Local sin zona').zona === 'san-vicente' && ped('Local sin zona').reparto_id === null);
const quien = e => p.locator('.fila-ped', { hasText: e }).locator('select.quien-ent');
ok('cada pedido dice quién lo entrega', await quien('Local sin zona').inputValue() === '' && await quien('Café Ola Norte').inputValue() === '3');
ok('un traslado solo lo llevamos nosotros', (await quien('Traslado · Almafrigo').locator('option').allTextContents()).join('|') === '— Quién entrega —|Nosotros|Álvaro|Michael|＋ Agregar a alguien de nosotros…', await quien('Traslado · Almafrigo').locator('option').allTextContents());
await quien('Local sin zona').selectOption('2');
await p.waitForFunction(() => /Local sin zona: Gabriela Ferrell\. Guardado/.test(document.body.innerText));
ok('se asigna a mano desde la fila', ped('Local sin zona').reparto_id === 2);
await quien('Local sin zona').selectOption('');
await p.waitForFunction(() => /Local sin zona: Guardado/.test(document.body.innerText));
ok('y se devuelve igual', ped('Local sin zona').reparto_id === null);
await p.click('.ptab:has-text("Por asignar")');
const grupos = await p.$$eval('#tbody tr.grupo', x => x.map(e => e.textContent.trim().replace(/\s+/g, ' ')));
ok('Por asignar se ordena por zona, los retiros al final', grupos.map(g => g.replace(/\d.*/, '')).join('|') === '📍 Santiago Oriente|📍 Litoral|📍 San Vicente|📍 Pichilemu|📍 Sur de Chile|🏢 Retiros en oficina', grupos);
await foto(p, '11-panel-por-asignar', { fullPage: true });
await p.selectOption('#sel-reparto select', 'sin');
ok('filtra lo que no tiene quién lo entregue', !(await p.textContent('#tbody')).includes('Hostal Punta de Lobos') && (await p.textContent('#tbody')).includes('Mercado Verde'));
await p.selectOption('#sel-reparto select', '3');
ok('o lo de uno', (await p.textContent('#tbody')).includes('Hostal Punta de Lobos') && !(await p.textContent('#tbody')).includes('Mercado Verde'));
await p.selectOption('#sel-reparto select', '');
await p.click('.ptab:has-text("En ruta")');
ok('dice quién lo puso en ruta', /🛵 Lo puso Jessie · hoy/.test(await p.textContent('#vista-chofer')), await p.textContent('#vista-chofer'));
await p.click('.ptab:has-text("Entregados")');
ok('lo que ya descontó no avisa', !(await p.textContent('#aviso-rep')).trim());
db.tablas.bod_movimientos = []; await p.evaluate(() => cargarBodega(true).then(render));   // como si no hubieran podido
ok('avisa lo entregado sin descontar bodega', /2 pedidos que movieron desde su link no pudieron descontar bodega/.test((await p.textContent('#aviso-rep')).replace(/\s+/g, ' ')), await p.textContent('#aviso-rep'));
await foto(p, '12-panel-entregados');
await p.click('#b-desc-rep');
await p.waitForFunction(() => /Bodega descontada en 2 pedidos/.test(document.body.innerText));
const mv = db.tablas.bod_movimientos;
ok('descuenta de la bodega de ese reparto', mv.length === 2 && mv.every(m => m.bodega_id === 3 && m.producto_id === 4) && mv.some(m => m.cantidad === 4 && m.doc === '3680'), mv);
ok('y el aviso se va', !(await p.textContent('#aviso-rep')).trim());
// guardar la tarjeta de un retiro no le borra la zona, y con el día queda asignado
await p.click('.ptab:has-text("Por asignar")');
await p.locator('.fila-ped', { hasText: 'Muestra Hotel Las Dunas' }).locator('.cli-ped b').first().click();
await p.waitForSelector('#modal.open');
ok('un retiro donde Jessie dice que es de ella', await p.isVisible('#mquien') && await p.inputValue('#mquien') === '3');
await p.fill('#mfentrega-dia', dia(2));
await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' });
ok('guardar un retiro conserva su zona', ped('Muestra Hotel Las Dunas').zona === 'pichilemu' && ped('Muestra Hotel Las Dunas').fecha_entrega === dia(2));
ped('Muestra Hotel Las Dunas').fecha_entrega = null; await p.evaluate(() => cargar()); await p.waitForTimeout(500);
// en lote, desde Por documentar
await p.click('.ptab:has-text("Por documentar")');
for (const e of ['Local sin zona', 'Bowl Lab']) await p.locator('.fila-ped', { hasText: e }).locator('.td-check input').check();
ok('la barra de seleccionados ofrece a todos los que entregan', (await p.$$eval('#ab-quien option', o => o.map(x => x.textContent).join('|'))) === '— Quién entrega —|Nosotros|Álvaro|Michael|Gabriela Ferrell|Jessie|Toño', await p.$$eval('#ab-quien option', o => o.map(x => x.textContent)));
await p.selectOption('#ab-quien', '4');
await p.click('#ab-btn'); await p.waitForTimeout(900);
ok('asigna varios de una vez', ped('Local sin zona').reparto_id === 4 && ped('Bowl Lab').reparto_id === 4);
await p.locator('.fila-ped', { hasText: 'Traslado · Almafrigo' }).locator('.td-check input').check(); const nd0 = p.dialogos.length;
await p.selectOption('#ab-quien', '4'); await p.click('#ab-btn'); await p.waitForTimeout(300);
ok('un traslado no se le pasa a quien tiene su bodega', p.dialogos.slice(nd0).some(d => /Toño no los lleva/.test(d)) && !ped('Traslado · Almafrigo → Bodega Pichilemu').reparto_id, p.dialogos.slice(nd0));
ped('Local sin zona').reparto_id = null; ped('Bowl Lab').reparto_id = null; await p.evaluate(() => { deselTabla(); return cargar(); }); await p.waitForTimeout(400);

console.log('Panel · links de compra');
await p.click('.lat-item:has-text("Portal de clientes")');
await p.waitForSelector('#pt-canales button');
await p.waitForTimeout(400);
ok('una lista por link', (await p.$$eval('#pt-canales button', x => x.map(e => e.textContent))).join('|') === 'Portal general|🔗 San Vicente · Gabriela|🔗 Pichilemu · Jessie|Pedidos a mano', await p.$$eval('#pt-canales button', x => x.map(e => e.textContent)));
await p.click('#ptv-links');
await p.waitForSelector('#lk-lista .lk');
await foto(p, '13-panel-links');
await p.click('#lk-crear');
await p.fill('#lk-nombre', 'Pucón'); await p.fill('#lk-atiende', 'Toño'); await p.selectOption('#lk-zona', 'sur-de-chile'); await p.selectOption('#lk-bod', '5'); await p.selectOption('#lk-base', 'link:1');
await foto(p, '14-panel-crear-link');
await p.click('#lk-guardar');
await p.waitForFunction(() => /Link Pucón creado/.test(document.body.innerText));
const nl = db.tablas.portal_links.at(-1);
ok('crea el link con su código, zona y catálogo copiado', /^tono-[a-z0-9]{6}$/.test(nl.slug) && nl.zona === 'sur-de-chile' && nl.bodega_id === 5 && nl.catalogo['cacao nibs 100 g'] === 'oculto', nl);
await p.locator('.lk', { hasText: 'Pucón' }).getByRole('button', { name: 'Editar catálogo' }).click();
await p.locator('.pt-fila', { hasText: 'Miel 1 kg' }).getByRole('button', { name: 'Agotado' }).click();
await p.waitForFunction(() => /Miel 1 kg: agotado en el link Pucón/.test(document.body.innerText));
ok('el catálogo se cambia solo en ese link', nl.catalogo['miel 1 kg'] === 'agotado' && !db.tablas.portal_links[0].catalogo['miel 1 kg'] && !db.tablas.portal_links[1].catalogo['miel 1 kg'] &&
  !JSON.parse(db.tablas.bod_config.find(c => c.clave === 'portal_disponibilidad').valor).general['miel 1 kg']);
await foto(p, '15-panel-catalogo-link');
await p.click('#pt-canales button:has-text("Jessie")');
await p.waitForFunction(() => /Bodega Pichilemu/.test(document.getElementById('pt-bod').textContent));
ok('ofrece ocultar lo que no pasó por su bodega', await p.isVisible('#pt-nunca'));
await p.click('#pt-canales button:has-text("Portal general")');
await p.locator('.pt-fila', { hasText: 'Miel 1 kg' }).getByRole('button', { name: 'Oculto' }).click();
await p.waitForFunction(() => /Miel 1 kg: oculto en el portal general/.test(document.body.innerText));
const pd = JSON.parse(db.tablas.bod_config.find(c => c.clave === 'portal_disponibilidad').valor);
ok('el general se guarda donde siempre y no arrastra los links', pd.general['miel 1 kg'] === 'oculto' && pd.general['nueces cuarto 2 kg'] === 'agotado' && pd.pichilemu['nutella 3 kg'] === 'agotado' && Object.keys(pd).sort().join() === 'general,panel,pichilemu', pd);
await p.click('#pt-crear-btn'); await p.fill('#pn-nombre', 'Açaí Especial Prueba'); await p.fill('#pn-formato', '5 L'); await p.click('#pn-guardar');
await p.waitForFunction(() => /creado, también en Bodega/.test(document.body.innerText));
ok('un producto nuevo nace oculto en todos los links', db.tablas.portal_links.every(l => l.catalogo['açaí especial prueba'] === 'oculto'));
await p.click('#ptv-links');
await p.locator('.lk', { hasText: 'Pucón' }).getByRole('button', { name: 'Desactivar' }).click();
await p.waitForFunction(() => /Link desactivado/.test(document.body.innerText));
ok('desactivar', nl.activo === false);
await p.locator('.lk', { hasText: 'Pichilemu' }).getByRole('button', { name: 'Eliminar' }).click();
await p.waitForFunction(() => /Link eliminado/.test(document.body.innerText));
ok('eliminar un link no toca sus pedidos', db.tablas.portal_links.length === 2 && ped('Café Ola Norte').link_nombre === 'Pichilemu' && ped('Café Ola Norte').link_id === null);

console.log('Panel · choferes');
await p.click('.lat-item[data-sec=repartos]');
await p.waitForSelector('#rp-lista .lk');
await p.waitForTimeout(400);
const jes = p.locator('#rp-lista .lk', { hasText: 'Jessie' });
ok('cada reparto con sus cuentas', /1Por documentar.*3Por entregar.*1En ruta.*1Entregados/.test((await jes.textContent()).replace(/\s+/g, ' ')), await jes.textContent());
ok('y cuándo lo abrió', /Lo abrió hoy/.test(await jes.textContent()));
ok('cada uno sale de su bodega', /Sale de Bodega Pichilemu/.test(await jes.textContent()) && /Sale de Bodega San Vicente/.test(await p.locator('#rp-lista .lk', { hasText: 'Gabriela' }).textContent()));
ok('avisa a quién le falta el stock de partida', /Bodega Sur de Chile \(Toño\)/.test(await p.textContent('#rp-avisos')) && !/Bodega San Vicente \(/.test(await p.textContent('#rp-avisos')), await p.textContent('#rp-avisos'));
ok('sin avisos de zonas: se elige a mano', !/zona/i.test(await p.textContent('#rp-avisos')) && !/zona/i.test(await p.textContent('#rp-lista')), await p.textContent('#rp-avisos'));
const nosC = p.locator('#rp-lista .lk').first();
ok('primero Nosotros, y después solo quienes tienen su bodega', (await p.$$eval('#rp-lista .lk-n', x => x.map(e => e.textContent.trim()))).join() === 'Nosotros,Gabriela Ferrell,Jessie,Toño', await p.$$eval('#rp-lista .lk-n', x => x.map(e => e.textContent.trim())));
ok('el equipo va adentro, sin ficha ni link propio', (await nosC.locator('.rp-eq button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).join('|') === 'Álvaro Camión 1|Michael Camión 2|＋ Agregar', await nosC.locator('.rp-eq button').allInnerTexts());
ok('Nosotros no se puede desactivar ni eliminar', await nosC.getByRole('button', { name: /Desactivar|Eliminar/ }).count() === 0 && !(await nosC.locator('.lk-url').isVisible()));
await foto(p, '16-panel-repartos', { fullPage: true });
await nosC.locator('.rp-eq button', { hasText: 'Michael' }).click(); await p.waitForSelector('#modal-chofer.open');
await p.fill('#ch-nombre', 'álvaro '); await p.click('#ch-ok'); await p.waitForTimeout(200);
ok('no deja dos con el mismo nombre', db.tablas.repartos[5].encargado === 'Michael' && /Ya está Álvaro en la lista/.test(await p.textContent('#ch-alert')), await p.textContent('#ch-alert'));
await p.fill('#ch-nombre', 'Michael'); await p.click('#ch-camion button:has-text("Camión 1")'); await foto(p, '17-panel-editar-chofer'); await p.click('#ch-ok'); await p.waitForSelector('#modal-chofer.open', { state: 'hidden' });
ok('se cambia su camión', db.tablas.repartos[5].camion === 'camion-1'); db.tablas.repartos[5].camion = 'camion-2';
// quien tiene su bodega se agrega aparte, y su bodega es obligatoria
await p.click('#rp-crear'); await p.fill('#ch-nombre', 'Persona Nueva'); await p.click('#ch-ok');
ok('una persona con bodega propia pide su bodega', /Elige su bodega/.test(await p.textContent('#ch-alert')) && db.tablas.repartos.length === 6);
await p.selectOption('#ch-bod', '2'); await p.click('#ch-ok'); await p.waitForSelector('#modal-chofer.open', { state: 'hidden' }); await p.waitForTimeout(300);
ok('y queda con su ficha y su link', db.tablas.repartos[6].bodega_id === 2 && /^[0-9a-f]{32}$/.test(db.tablas.repartos[6].codigo) && await p.locator('#rp-lista .lk', { hasText: 'Persona Nueva' }).locator('.lk-url').isVisible());
db.tablas.repartos.pop(); await p.evaluate(() => renderRepartos()); await p.waitForTimeout(300);
const cod = db.tablas.repartos[2].codigo;
await jes.getByRole('button', { name: 'Cambiar link' }).click();
await p.waitForFunction(() => /Link cambiado/.test(document.body.innerText));
ok('cambiar el link', db.tablas.repartos[2].codigo !== cod && /^[0-9a-f]{32}$/.test(db.tablas.repartos[2].codigo));
await jes.getByRole('button', { name: 'Desactivar' }).click();
await p.waitForFunction(() => /Desactivado/.test(document.body.innerText));
await p.click('.lat-item:has-text("Pedidos")'); await p.waitForSelector('.fila-ped');
await p.waitForTimeout(500);
await p.click('.ptab:has-text("Por asignar")');
ok('desactivado, sus pedidos vuelven a Por asignar', /Hostal Punta de Lobos/.test(await p.textContent('#tbody')) && /Surf Bowls Infiernillo/.test(await p.textContent('#tbody')));
ok('la ruta sigue abriendo', await (async () => { await p.click('.lat-item:has-text("Rutas")'); await p.waitForTimeout(300); return p.isVisible('#page-rutas'); })());
ok('zonas sigue abriendo, con San Vicente en las comunas', await (async () => { await p.click('#lat-mas'); await p.click('.lat-item:has-text("Zonas y comunas")'); await p.waitForTimeout(300); return /san vicente/.test(await p.textContent('#zn-comunas')); })());
ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

p = await pagina(390, 844, true);
await p.goto(SITIO + 'admin.html#repartos'); await p.waitForTimeout(500);
ok('sin haber entrado no dice que la sesión expiró', !/expiró/.test(await p.textContent('#lerr')) && await p.isVisible('#login'));
await entrar('#repartos'); await p.waitForSelector('#rp-lista .lk'); await p.waitForTimeout(600);
ok('al entrar, Repartos trae sus cuentas', /[1-9]\d*Por entregar/.test((await p.locator('#rp-lista .lk', { hasText: 'Toño' }).textContent()).replace(/\s+/g, ' ')), await p.locator('#rp-lista .lk', { hasText: 'Toño' }).textContent());
ok('repartos en el celular no se desborda', await sinDesborde(p));
await foto(p, '18-panel-repartos-celular');
await p.context().close();

// ══ Por documentar ══
console.log('Por documentar: todo sale con su papel');
nueva(); db.tablas.bod_movimientos = [];
p = await pagina(1360, 900);
await entrar('#pedidos');
const filaDe = e => p.locator('.fila-ped', { hasText: e });
const tabs = async () => (await p.$$eval('#ped-tabs button', x => x.map(b => b.textContent.replace(/\s+/g, ' ').trim()))).join('|');
ok('ventas, muestras, traslados y tareas esperan juntos', await tabs() === 'Por documentar7|Por asignar6|Asignados1|En ruta1|Devueltos0|Entregados1|Anulados0', await tabs());
ok('por orden de llegada', (await p.$$eval('.fila-ped .cli-ped > b', x => x.map(b => b.textContent))).slice(0, 3).join('|') === 'Degustación Feria Vitacura|Gimnasio Tagua|Café Ola Norte');
ok('a la venta le pide factura y al resto guía', await filaDe('Gimnasio Tagua').getByPlaceholder('N° factura').count() === 1 && await filaDe('Degustación').getByPlaceholder('N° guía').count() === 1 &&
  await filaDe('Traslado · Almafrigo').getByPlaceholder('N° guía').count() === 1);
ok('«No lleva guía» solo en la tarea', await p.getByRole('button', { name: 'No lleva guía' }).count() === 1 && await filaDe('Buscar etiquetas').getByRole('button', { name: 'No lleva guía' }).count() === 1);
await filaDe('Degustación').getByPlaceholder('N° guía').fill('90'); await p.keyboard.press('Enter');
await p.waitForFunction(() => /guía N° 90\. Pasó a Por asignar/.test(document.body.innerText));
ok('la guía se guarda en su columna y no toca la factura', ped('Degustación Feria Vitacura').guia_num === '90' && ped('Degustación Feria Vitacura').factura_num === '' && ped('Degustación Feria Vitacura').estado === 'pendiente');
await filaDe('Gimnasio Tagua').getByPlaceholder('N° factura').fill('3710'); await filaDe('Gimnasio Tagua').getByTitle('Poner factura').click();
await p.waitForFunction(() => /factura N° 3710\. Pasó a Por asignar/.test(document.body.innerText));
ok('la factura sigue como siempre', ped('Gimnasio Tagua').factura_num === '3710' && ped('Gimnasio Tagua').estado === 'facturado');
await filaDe('Buscar etiquetas').getByRole('button', { name: 'No lleva guía' }).click();
await p.waitForFunction(() => /no lleva guía/.test(document.body.innerText));
ok('la tarea pasa sin guía', ped('Buscar etiquetas en la imprenta').sin_guia === true && await tabs() === 'Por documentar4|Por asignar9|Asignados1|En ruta1|Devueltos0|Entregados1|Anulados0', await tabs());
await p.fill('#buscar', '90'); await p.waitForTimeout(150);
ok('se busca por N° de guía', /También en: ?Por asignar/.test(await p.textContent('#ped-otras')), await p.textContent('#ped-otras'));
await p.fill('#buscar', '');
// sacarlo a la calle sin guía: avisa
await filaDe('Traslado · Almafrigo').locator('.cli-ped b').first().click();
await p.waitForSelector('#modal.open');
ok('la tarjeta de lo que no es venta pide guía y no factura', await p.isVisible('#mguia') && !(await p.isVisible('#mfact')) && !(await p.isVisible('#msinguia')));
await foto(p, '20-tarjeta-guia');
await p.evaluate(() => elegirEstadoModal('en-ruta'));
const nd = p.dialogos.length;
await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' });
ok('si sale sin guía, lo advierte', p.dialogos.slice(nd).some(d => /no tiene guía de despacho/.test(d)), p.dialogos.slice(nd));
await p.click('.ptab:has-text("En ruta")');
ok('y en ruta queda en rojo', /Falta guía/.test(await p.locator('.cl', { hasText: 'Traslado · Almafrigo' }).textContent()));
// al entregar, la guía queda en el libro de bodega
await p.click('.ptab:has-text("Por asignar")');
ok('en Por asignar no está la semana: el día se elige al lado', !(await p.isVisible('#b-semana')) && await p.isVisible('#pa-lado'));
await filaDe('Degustación').locator('.cli-ped b').first().click(); await p.waitForSelector('#modal.open');
await p.evaluate(() => elegirEstadoModal('entregado')); await p.click('#bguardar');
await p.waitForSelector('#modal.open', { state: 'hidden' }); await p.waitForTimeout(500);
ok('el descuento de bodega lleva «Guía 90»', db.tablas.bod_movimientos.length === 2 && db.tablas.bod_movimientos.every(m => m.doc === 'Guía 90' && m.motivo_id === 2), db.tablas.bod_movimientos);
// en lote
await p.click('.ptab:has-text("Por documentar")');
ok('la semana está plegada en Por documentar', !(await p.isVisible('#card-semana')));
await p.click('#b-semana'); ok('y se abre con su botón', await p.isVisible('#card-semana')); await p.click('#b-semana');
await p.selectOption('#ftipo', 'muestra'); await p.waitForTimeout(100);
ok('filtra por tipo', /Sin resultados/.test(await p.textContent('#tbody')) && /Quitar filtros/.test(await p.textContent('#conteo-ped')));
await p.click('#conteo-ped button'); ok('y se quita de un clic', (await p.$$('.fila-ped')).length === 3, (await p.$$('.fila-ped')).length);
ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

console.log('Bodega: traslados y movimientos con guía');
nueva(); db.tablas.bod_movimientos = [];
p = await pagina(1360, 900);
await p.addInitScript(() => { try { sessionStorage.setItem('nativo_token', 'clave'); localStorage.setItem('nativo_bodega_quien', 'Martín'); } catch (_) {} });
await p.goto(SITIO + 'bodega.html#traslados');
await p.waitForSelector('.tr-card');
ok('llegar a Traslados desde otra pantalla no pide la clave de nuevo', !(await p.isVisible('#login')));
ok('dice qué traslado espera su guía', /Falta la guía/.test(await p.textContent('.tr-card')));
await foto(p, '22-traslados');
await p.click('.tr-card >> text=Registrar recepción');
await p.waitForFunction(() => /Falta el N° de la guía/.test(document.getElementById('toast').textContent));
ok('sin guía no se registra', db.tablas.bod_movimientos.length === 0);
await p.fill('.tr-guia input', '455'); await p.keyboard.press('Tab');
await p.waitForFunction(() => /Guía N° 455 guardada/.test(document.getElementById('toast').textContent));
await p.click('.tr-card >> text=Registrar recepción');
await p.waitForFunction(() => /registrado en stock/.test(document.getElementById('toast').textContent));
ok('con guía sí, y queda en el libro', db.tablas.bod_movimientos[0].doc === 'Guía 455' && db.tablas.bod_movimientos[0].bodega_destino_id === 3 && ped('Traslado · Almafrigo → Bodega Pichilemu').estado === 'entregado' && ped('Traslado · Almafrigo → Bodega Pichilemu').guia_num === '455', db.tablas.bod_movimientos);
await p.evaluate(() => { irA('movimientos'); abrirMov('traslado'); });
await p.fill('#mv-cantidad', '3'); await p.click('#mv-guardar');
ok('un traslado directo pide guía', /Falta el N° de la guía/.test(await p.textContent('#mv-alert')) && /guía de despacho \*/.test(await p.textContent('#mv-lbl-doc')));
await p.evaluate(() => { mvTipo('salida'); const m = document.getElementById('mv-motivo'); m.value = '2'; m.onchange(); });
await p.click('#mv-guardar'); ok('una salida que no es venta, también', /Falta el N° de la guía/.test(await p.textContent('#mv-alert')));
await p.evaluate(() => { const m = document.getElementById('mv-motivo'); m.value = '1'; m.onchange(); });
ok('una venta pide factura', /factura \*/.test(await p.textContent('#mv-lbl-doc')));
await p.evaluate(() => mvTipo('entrada')); ok('una entrada no obliga', (await p.textContent('#mv-lbl-doc')) === 'Documento');
ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

console.log('Encargado de bodega');
nueva();
db.tablas.bod_rutas.push({ id: 7, fecha: dia(0), camion: 'camion-1', chofer: 'Michael', estado: 'en_bodega', bodega_id: 1, resultado: null, notas: '' });
['Degustación Feria Vitacura', 'Traslado · Almafrigo → Bodega Pichilemu', 'Buscar etiquetas en la imprenta', 'Mercado Verde'].forEach(e => { ped(e).ruta_id = 7; ped(e).fecha_entrega = dia(0); });
db.tablas.bod_config.push({ clave: 'bodega_bodeguero', valor: '1' });
p = await pagina(390, 844, true);
await p.goto(SITIO + 'bodeguero.html');
await p.fill('#in-nombre', 'Carlos'); await p.fill('#in-clave', 'b'); await p.evaluate(() => entrar());
await p.waitForFunction(() => pedidos.length > 0);
await p.evaluate(() => { vistaRuta = { id: 7, modo: 'cargar' }; const c = document.createElement('div'); c.id = 'prueba-carga'; document.body.prepend(c); renderCargar(c); });
const car = async e => (await p.locator('#prueba-carga .parada', { hasText: e }).textContent()).replace(/\s+/g, ' ');
ok('la muestra sin guía no se puede cargar', /Falta la guía de despacho/.test(await car('Degustación')) && /Esperando guía de despacho/.test(await car('Degustación')), await car('Degustación'));
ok('ni el traslado', /Esperando guía de despacho/.test(await car('Traslado')), await car('Traslado'));
ok('la tarea no espera nada', /no lleva producto/.test(await car('Buscar etiquetas')), await car('Buscar etiquetas'));
ok('la venta facturada se carga como siempre', /Factura 3702/.test(await car('Mercado Verde')) && /Cargar/.test(await car('Mercado Verde')));
ok('lo que no tiene guía no cuenta como subido', await p.evaluate(() => pedidos.filter(cargado).map(x => x.emp).join()) === 'Buscar etiquetas en la imprenta');
ped('Degustación Feria Vitacura').guia_num = '91'; ped('Traslado · Almafrigo → Bodega Pichilemu').guia_num = '92';
await p.evaluate(async () => { await cargarTodo(); renderCargar(document.getElementById('prueba-carga')); });
ok('con la guía puesta se cargan', /Guía 91/.test(await car('Degustación')) && /📦 Cargar/.test(await car('Degustación')) && /súbelo al camión/.test(await car('Traslado')), await car('Traslado'));
await foto(p, '23-encargado-carga', { fullPage: true });
ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

// ══ Un solo menú ══
console.log('Un solo menú en las seis pantallas');
nueva();
for (const f of ['admin', 'bodega', 'compras', 'kpi', 'maquinas', 'planner']) for (const ancho of [390, 950, 1360]) {
  p = await pagina(ancho, 800, ancho < 500);
  await p.addInitScript(() => { try { sessionStorage.setItem('nativo_token', 'clave'); localStorage.setItem('nativo_bodega_quien', 'Martín'); } catch (_) {} });
  await p.goto(SITIO + f + '.html'); await p.waitForTimeout(700);
  const v = await p.evaluate(() => {
    const ve = s => [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width && r.height && c.visibility !== 'hidden' && r.right > 0; }).length;
    return { viejos: document.querySelectorAll('.modbar,.secbar,.sin-secbar,#app>nav').length, lateral: ve('#lat-comun'), barra: ve('#top-comun'), pestanas: ve('.tabs-pag'), titulo: document.getElementById('top-tit').textContent, act: document.querySelectorAll('.lat-item.act').length, ancho: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  ok(`${f} a ${ancho}: un menú, a lo más una fila de pestañas`, v.viejos === 0 && v.lateral === (ancho >= 1000 ? 1 : 0) && v.barra === (ancho < 1000 ? 1 : 0) && v.pestanas <= 1 && v.titulo && v.act === 1, v);
  ok(`${f} a ${ancho}: no se desborda`, v.ancho);
  if (ancho === 390) {
    await p.click('#top-menu'); await p.waitForTimeout(250);
    ok(`${f}: ☰ abre el menú y Esc lo cierra`, await p.locator('.lat-item.act').isVisible() && await (async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(250); return !(await p.locator('.lat-item.act').isVisible()); })());
  }
  ok(`${f} a ${ancho}: sin errores`, !p.errores.length, p.errores);
  await p.context().close();
}
p = await pagina(950, 800);
await entrar('#pedidos');
await p.click('#top-menu'); await p.waitForTimeout(250); await foto(p, '24-menu-abierto');
await p.click('.lat-item:has-text("Rutas")'); await p.waitForTimeout(300);
ok('elegir en el menú cambia de sección y lo cierra', await p.isVisible('#page-rutas') && (await p.textContent('#top-tit')) === 'Rutas' && !(await p.evaluate(() => document.body.classList.contains('lat-abierta'))));
await p.click('#top-menu'); await p.waitForTimeout(250); await p.click('.lat-quien'); await p.fill('.lat-pie input', 'Mariela'); await p.keyboard.press('Enter');
ok('el nombre se pone en un solo lugar', await p.evaluate(() => localStorage.getItem('nativo_bodega_quien')) === 'Mariela' && /Mariela/.test(await p.textContent('.lat-quien')));
await p.goto(SITIO + 'compras.html'); await p.waitForTimeout(600);
ok('y vale en las otras pantallas', await p.evaluate(() => quien) === 'Mariela');
await p.goto(SITIO + 'admin.html#rutas'); await p.waitForTimeout(900);
ok('llegar a Rutas desde otra pantalla trae los pedidos', await p.evaluate(() => pedidos.length) === 16, await p.evaluate(() => pedidos.length));
await p.context().close();

// sin el SQL
nueva(); delete db.tablas.portal_links; delete db.tablas.repartos;
p = await pagina(1360, 900);
await entrar('#portal');
ok('sin el SQL el panel funciona igual y lo dice', (await p.$$('#pt-lista .pt-fila')).length > 50 && await (async () => { await p.click('#ptv-links'); return /Falta correr/.test(await p.textContent('#lk-lista')); })() && !p.errores.length, p.errores);
await p.context().close();

// las otras pantallas abren
nueva();
for (const f of ['bodega', 'compras', 'kpi', 'maquinas', 'planner']) {
  p = await pagina(1360, 900);
  await p.addInitScript(() => { try { sessionStorage.setItem('nativo_token', 'clave'); } catch (_) {} });
  await p.goto(SITIO + f + '.html'); await p.waitForTimeout(900);
  ok(f + ': la barra lateral trae Choferes', await p.locator('.lat-item[data-sec=repartos]').textContent().then(t => /Choferes$/.test(t.trim())));
  if (f === 'bodega') {
    await p.evaluate(() => { const m = document.getElementById('mod-quien'); if (m) m.classList.remove('open'); });
    await p.click('#lat-mas'); await p.click('.lat-item:has-text("Bodegas y productos")'); await p.waitForTimeout(400);
    await foto(p, '19-bodega');
    ok('bodega: la tarjeta del portal quedó con la bodega del camión', (await p.$eval('#pc-general', s => s.value)) === '1' && !(await p.$('#pc-vendedoras')) && !(await p.$('#pc-pich')));
    ok('bodega: sin errores', !p.errores.length, p.errores);
  }
  await p.context().close();
}

// ══ v81 · anular, y el stock que sale solo ══
console.log('Anular y stock');
nueva();
p = await pagina(1360, 900);
await entrar('#pedidos');
const tab = t => p.click(`.ptab:has-text("${t}")`);
const fila = e => p.locator('.fila-ped, .cl', { hasText: e });
const movsDe = e => db.tablas.bod_movimientos.filter(m => m.pedido_id === ped(e).id);
const netoDe = e => { const n = {}; movsDe(e).forEach(m => { const k = m.bodega_id + '/' + m.producto_id; n[k] = (n[k] || 0) + (m.tipo === 'salida' ? 1 : -1) * m.cantidad; }); return JSON.stringify(Object.fromEntries(Object.entries(n).filter(([, v]) => v))); };
const espera = re => p.waitForFunction(x => new RegExp(x).test(document.body.innerText), re.source);
const abrirFicha = async e => { await fila(e).locator('.cli-ped b, .cl-m b').first().click(); await p.waitForSelector('#modal.open'); };

// la ficha: En ruta descuenta; volver atrás devuelve
await tab('Por asignar'); await abrirFicha('Mercado Verde');
await p.click('#mp-estados button:has-text("En ruta")'); await p.click('#bguardar');
await espera(/Mercado Verde: bodega descontada/);
ok('al guardar «En ruta» descuenta solo', netoDe('Mercado Verde') === '{"1/6":6}', netoDe('Mercado Verde'));
await tab('En ruta');
ok('la tarjeta lo dice', /✔ stock descontado/.test(await p.locator('.ch', { hasText: 'Mercado Verde' }).textContent()));
await abrirFicha('Mercado Verde'); await p.click('#mp-estados button:has-text("Facturado")'); await p.click('#bguardar');
await espera(/Mercado Verde: el stock volvió a la bodega/);
ok('si vuelve a Facturado, el stock vuelve', netoDe('Mercado Verde') === '{}' && movsDe('Mercado Verde').length === 2);
await tab('Por asignar'); await fila('Mercado Verde').locator('.sale-de').click();
ok('y se puede elegir la bodega de nuevo', await fila('Mercado Verde').locator('.pf-bod').count() === 1);
await fila('Mercado Verde').locator('.pf-bod').selectOption('2'); await espera(/Sale de Almafrigo/);

// varios a la vez
ped('Cafetería Volcán').detalle = 'Producto Raro (1 kg) x2';
Object.assign(ped('Mercado Verde'), { reparto_id: 5, fecha_entrega: dia(0) }); ped('Cafetería Los Castaños').fecha_entrega = dia(0); ped('Cafetería Volcán').fecha_entrega = dia(0);
await p.evaluate(() => cargar()); await tab('Asignados'); await p.waitForTimeout(500);
for (const e of ['Mercado Verde', 'Cafetería Los Castaños', 'Cafetería Volcán']) await fila(e).locator('> input').check();
p.dialogos.length = 0; await p.click('#asb-mas button:has-text("Pasar a En ruta")');
await espera(/Sin descontar bodega: Cafetería Volcán \(no calza con bodega: Producto Raro/);
ok('varios a la vez: pregunta, descuenta los que puede y dice cuál no', p.dialogos.length === 1 && /¿Pasar 3 pedidos a «En ruta»\?/.test(p.dialogos[0]), p.dialogos);
ok('cada uno de su bodega', netoDe('Mercado Verde') === '{"2/6":6}' && netoDe('Cafetería Los Castaños') === '{"4/4":8}', [netoDe('Mercado Verde'), netoDe('Cafetería Los Castaños')]);
await tab('En ruta');
ok('el que no pudo queda con su botón', await fila('Cafetería Volcán').locator('.btn-desc').count() === 1);
await foto(p, '30-en-ruta', { fullPage: true });
await abrirFicha('Cafetería Los Castaños'); await p.selectOption('#mquien', ''); await p.click('#bguardar');
await espera(/el stock ahora sale de la otra bodega/);
ok('cambiar quién entrega con el pedido afuera cambia la bodega', netoDe('Cafetería Los Castaños') === '{"1/4":8}', netoDe('Cafetería Los Castaños'));

// anular uno que ya descontó
await abrirFicha('Cafetería Los Castaños');
ok('la ficha ya no elimina: anula', await p.locator('#modal .mp-pie button:has-text("Eliminar")').count() === 0);
await foto(p, '31-ficha');
await p.click('#modal .mp-pie button:has-text("Anular")'); await p.waitForSelector('#modal-anular.open'); await p.waitForTimeout(250);
ok('dice qué vuelve a bodega y que va en ruta', /8 cajas de Balde Açaí Nativo 3,6 L a Bodega Oficina/.test(await p.textContent('#an-info')) && /Va en ruta/.test(await p.textContent('#an-info')), await p.textContent('#an-info'));
await p.click('#an-ok');
ok('sin razón no deja', /Elige por qué se anula/.test(await p.textContent('#an-alert')) && ped('Cafetería Los Castaños').estado === 'en-ruta');
await p.click('#an-razones button:has-text("Otra")'); await p.click('#an-ok');
ok('«Otra» pide escribir cuál', /Escribe cuál es la razón/.test(await p.textContent('#an-alert')));
await p.click('#an-razones button:has-text("Cliente canceló")'); await p.fill('#an-detalle', 'Cerró el local <b>'); await p.fill('#an-quien', 'Mariela');
await foto(p, '32-anular');
await p.click('#an-ok'); await espera(/Cafetería Los Castaños anulado\. El stock volvió a la bodega\. Falta la nota de crédito/);
let x = ped('Cafetería Los Castaños');
ok('queda anulado, con todo guardado y el stock devuelto', x.estado === 'anulado' && x.anulado_razon === 'Cliente canceló' && x.anulado_detalle === 'Cerró el local <b>' && x.anulado_por === 'Mariela' && netoDe('Cafetería Los Castaños') === '{}', [x, netoDe('Cafetería Los Castaños')]);
await p.waitForTimeout(600);
ok('sale de la lista y se cierra la ficha', await fila('Cafetería Los Castaños').count() === 0 && !(await p.$('#modal.open')) && !(await p.$('#modal-anular.open')));

// uno que no había descontado, sin factura
await tab('Por documentar'); await abrirFicha('Bowl Lab'); await p.click('#modal .mp-pie button:has-text("Anular")');
ok('si no había descontado, lo dice y no pide nota de crédito', /No ha descontado stock/.test(await p.textContent('#an-info')) && await p.isHidden('#an-nc-caja') && await p.inputValue('#an-quien') === 'Mariela');
await p.click('#an-razones button:has-text("Pedido duplicado")'); await p.click('#an-ok'); await espera(/Bowl Lab anulado\. No había stock que devolver/);
await p.waitForTimeout(600);

// la pestaña
await tab('Anulados');
const cuerpo = (await p.textContent('#tbody')).replace(/\s+/g, ' ');
ok('Anulados: primero lo que falta de nota de crédito', /Falta la nota de crédito1.*Cafetería Los Castaños.*Los demás1.*Bowl Lab/.test(cuerpo), cuerpo);
ok('con razón, detalle y quién', /Cliente cancelóCerró el local <b>/.test(cuerpo) && /por Mariela/.test(cuerpo) && /Stock devuelto/.test(cuerpo));
ok('resume por qué se anula', /1 Cliente canceló/.test((await p.textContent('#aviso-dev')).replace(/\s+/g, ' ')) && /1 Pedido duplicado/.test((await p.textContent('#aviso-dev')).replace(/\s+/g, ' ')));
ok('la pestaña avisa', /1 sin nota de crédito/.test(await p.textContent('#ped-tabs')));
await foto(p, '33-anulados');
await fila('Cafetería Los Castaños').locator('.fact-inline input').fill('55'); await fila('Cafetería Los Castaños').locator('.fact-inline button').click(); await espera(/nota de crédito N° 55/);
ok('la nota de crédito se anota en la fila', ped('Cafetería Los Castaños').nota_credito === '55' && !/sin nota/.test(await p.textContent('#ped-tabs')));
await p.fill('#buscar', 'Bowl'); await tab('Por documentar'); await p.waitForTimeout(200);
ok('al buscar dice que está en Anulados', /Anulados \(1\)/.test(await p.textContent('#ped-otras')));
await p.click('#ped-otras button:has-text("Anulados")'); ok('y lleva ahí', await fila('Bowl Lab').count() === 1); await p.fill('#buscar', ''); await p.waitForTimeout(200);
await tab('Anulados'); await fila('Cafetería Los Castaños').locator('.cli-ped b').first().click(); await p.waitForSelector('#modal-anular.open');
ok('se abre y se puede corregir', /estaba «En ruta»/.test(await p.textContent('#an-ver')) && await p.inputValue('#an-nc') === '55');
await foto(p, '34-ver-anulado');
await p.click('#an-razones button:has-text("Sin stock")'); await p.click('#an-ok'); await espera(/Guardado/);
ok('corregir la razón', ped('Cafetería Los Castaños').anulado_razon === 'Sin stock' && ped('Cafetería Los Castaños').estado === 'anulado');
const [bajada] = await Promise.all([p.waitForEvent('download'), p.click('.descargas-per button:has-text("Resumen")')]);
const csv = readFileSync(await bajada.path(), 'utf8');
ok('la descarga trae la razón y la nota de crédito', /Razón de la anulación/.test(csv) && /"Sin stock"/.test(csv) && /"55"/.test(csv), csv.slice(0, 300));

// reactivar
p.dialogos.length = 0; await fila('Cafetería Los Castaños').locator('button:has-text("Reactivar")').click(); await espera(/Cafetería Los Castaños reactivado\. Está en Por documentar/);
x = ped('Cafetería Los Castaños');
ok('reactivar con nota de crédito vuelve a Por documentar, sin factura y con rastro', x.estado === 'pendiente' && x.factura_num === '' && x.anulado_en === null && /Sin stock/.test(x.comentario) && /nota de crédito N° 55/.test(x.comentario) && /necesitar una nueva/.test(p.dialogos[0]), [x, p.dialogos]);
await p.waitForTimeout(500);
ok('no cuenta en rutas ni avisos', await p.evaluate(() => pedidos.every(p => p.estado !== 'anulado') && anulados.length === 1));

// una página vieja no revive un anulado
await tab('Por documentar');
db.pedir('POST', 'rpc/pedido_anular', { p_id: ped('Local sin zona').id, p_razon: 'Otra', p_detalle: 'x', p_quien: 'Otro', p_nota_credito: '' });
await fila('Local sin zona').locator('.fact-inline input').fill('99'); await fila('Local sin zona').locator('.fact-inline button').click(); await espera(/Este pedido está anulado\. Recarga la página/);
ok('ponerle factura desde una página vieja no lo revive', ped('Local sin zona').estado === 'anulado');

// entregado sin factura -> con factura descuenta
ped('Gimnasio Tagua').estado = 'entregado-sin-facturar'; await p.evaluate(() => cargar()); await p.waitForTimeout(700);
await fila('Gimnasio Tagua').locator('.fact-inline input').fill('3900'); await fila('Gimnasio Tagua').locator('.fact-inline button').click(); await espera(/Gimnasio Tagua: bodega descontada/);
ok('al llegar la factura de algo entregado, descuenta', netoDe('Gimnasio Tagua') === '{"4/6":2,"4/7":3}', netoDe('Gimnasio Tagua'));

// lo que mueve otra persona se ve al actualizar, sin recargar la página
await llamarWorker('/reparto', { codigo: COD.jessie, accion: 'mover', id: ped('Surf Bowls Infiernillo').id, a: 'ruta' });
await p.evaluate(() => cargar()); await tab('En ruta'); await p.waitForTimeout(700);
ok('lo que descontó un reparto se ve al actualizar', await fila('Surf Bowls Infiernillo').locator('.btn-desc').count() === 0, await fila('Surf Bowls Infiernillo').textContent());
await llamarWorker('/reparto', { codigo: COD.jessie, accion: 'mover', id: ped('Surf Bowls Infiernillo').id, a: 'despachar' });
await p.evaluate(() => cargar()); await tab('Asignados'); await p.waitForTimeout(700); await fila('Surf Bowls Infiernillo').locator('.cl-v').click();
ok('y lo que devolvió también', await fila('Surf Bowls Infiernillo').locator('.pf-bod').count() === 2 && netoDe('Surf Bowls Infiernillo') === '{}');

// devueltos
Object.assign(ped('Mercado Verde'), { devuelto_tipo: 'no-entregado', devuelto_motivo: 'Local cerrado' }); await p.evaluate(() => cargar()); await p.waitForTimeout(700);
await tab('Devueltos'); await fila('Mercado Verde').locator('button:has-text("Reprogramar")').click(); await p.click('#dev-ok'); await espera(/Reingreso a bodega aprobado/);
ok('un devuelto reprogramado devuelve el stock', netoDe('Mercado Verde') === '{}' && ped('Mercado Verde').estado === 'facturado', netoDe('Mercado Verde'));
await p.waitForTimeout(500); await tab('Por asignar'); await abrirFicha('Mercado Verde'); await p.click('#mp-estados button:text-is("Entregado")'); await p.click('#bguardar'); await espera(/Mercado Verde: bodega descontada/);
ok('y al salir de nuevo, descuenta de nuevo', netoDe('Mercado Verde') === '{"2/6":6}', netoDe('Mercado Verde'));
// cambiar lo pedido con el stock afuera
await tab('Entregados'); await p.waitForTimeout(300); await abrirFicha('Mercado Verde');
await p.evaluate(() => { document.getElementById('mdet').value = 'Balde Açaí Blue Monkey 5 L (5 L) x4'; }); await p.click('#bguardar'); await espera(/bodega ajustada/);
ok('quitar productos devuelve solo la diferencia', netoDe('Mercado Verde') === '{"2/6":4}', netoDe('Mercado Verde'));
await abrirFicha('Mercado Verde'); await p.click('#modal .mp-pie button:has-text("Anular")'); await p.click('#an-razones button:has-text("Producto con problema")'); await p.fill('#an-nc', '60'); await p.click('#an-ok'); await espera(/Mercado Verde anulado/);
ok('anular un entregado que tuvo cambios deja todo en cero', netoDe('Mercado Verde') === '{}' && ped('Mercado Verde').nota_credito === '60', netoDe('Mercado Verde'));
await p.waitForTimeout(500); await tab('Anulados'); await fila('Bowl Lab').locator('.cli-ped b').first().click(); await p.click('#an-acciones button:has-text("Eliminar para siempre")'); await espera(/Pedido eliminado/);
ok('solo un anulado se puede borrar', !ped('Bowl Lab'));
ok('sin errores en el panel', !p.errores.length, p.errores);
await p.context().close();

// a 390 px
p = await pagina(390, 844, true); await entrar('#pedidos'); await tab('Anulados'); await p.waitForTimeout(300);
ok('Anulados cabe en el celular', await sinDesborde(p)); await foto(p, '35-anulados-celu');
await fila('Mercado Verde').locator('.cli-ped b').first().click(); await p.waitForSelector('#modal-anular.open'); ok('y su ventana también', await sinDesborde(p)); await foto(p, '36-ver-anulado-celu');
await p.context().close();

// repartidor
db.pedir('POST', 'rpc/pedido_anular', { p_id: ped('Surf Bowls Infiernillo').id, p_razon: 'Sin stock', p_detalle: '', p_quien: 'Otro', p_nota_credito: '' });
p = await pagina(390, 844, true); await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('.tj');
ok('el repartidor ve que se anuló', /Pedido anulado: no lo entregues.*Surf Bowls Infiernillo/.test((await p.textContent('#anulados')).replace(/\s+/g, ' ')) && !/Sin stock/.test(await p.innerText('body')), await p.textContent('#anulados'));
ok('y cabe', await sinDesborde(p) && !p.errores.length, p.errores); await foto(p, '37-reparto-anulado');
await p.context().close();

// encargado de bodega
nueva();
db.tablas.bod_rutas.push({ id: 1, fecha: dia(0), camion: 1, estado: 'en_bodega', bodega_id: 1, chofer: 'Álvaro' });
Object.assign(ped('Mercado Verde'), { ruta_id: 1, carga: [{ producto_id: 6, cantidad: 6, medida: 'caja' }] });
Object.assign(ped('Cafetería Volcán'), { ruta_id: 1, detalle: 'Producto Raro (1 kg) x2', carga: [{ producto_id: 6, cantidad: 2, medida: 'caja' }] });
p = await pagina(390, 844, true);
await p.addInitScript(() => { try { sessionStorage.setItem('nativo_bod_token', 'b'); localStorage.setItem('nativo_bod_quien', 'Pedro'); } catch (_) {} });
await p.goto(SITIO + 'bodeguero.html'); await p.waitForTimeout(1200);
await p.evaluate(() => pedirSalio(1)); 
ok('bodega: avisa que el stock sale al confirmar', /se descuentan solas del stock/.test(await p.textContent('#hoja-cuerpo')), await p.textContent('#hoja-cuerpo')); await foto(p, '38-bodega-salio');
await p.click('#hoja-ok'); await p.waitForTimeout(900);
ok('bodega: «Salió» descuenta solo', netoDe('Mercado Verde') === '{"1/6":6}' && movsDe('Mercado Verde')[0].usuario === 'Pedro' && ped('Mercado Verde').estado === 'en-ruta', movsDe('Mercado Verde'));
ok('bodega: y dice cuál no pudo', /sin descontar del stock: Cafetería Volcán/.test(await p.textContent('#aviso-global')), await p.textContent('#aviso-global'));
await p.evaluate(() => { localStorage.setItem('nativo_bod_vuelta_1', JSON.stringify(Object.fromEntries(paradasDe(rutaPorId(1)).map(p => [p.id, { res: p.emp === 'Mercado Verde' ? 'entregado' : 'no', motivo: 'Cerrado' }])))); pedirCerrarRuta(1); });
await p.click('#hoja-ok'); await p.waitForTimeout(900);
ok('bodega: al cerrar la ruta no descuenta de nuevo', ped('Mercado Verde').estado === 'entregado' && movsDe('Mercado Verde').length === 1 && ped('Cafetería Volcán').devuelto_tipo === 'no-entregado', [ped('Mercado Verde').estado, movsDe('Mercado Verde').length]);
ok('bodega: sin errores', !p.errores.length, p.errores);
await p.context().close();

// ══ v82 · por asignar, asignados y choferes ══
console.log('Por asignar y Asignados');
nueva(); let R = db.tablas.bod_rutas;
R.push({ id: 90, fecha: dia(-4), camion: 'camion-2', chofer: 'MARTIN', estado: 'cerrada', chofer_id: null }, { id: 91, fecha: dia(-3), camion: 'camion-2', chofer: 'Martín', estado: 'cerrada', chofer_id: null },
  { id: 92, fecha: dia(-3), camion: 'camion-1', chofer: 'alvaro', estado: 'cerrada', chofer_id: null });
db.tablas.agenda_dias.push({ fecha: dia(1), nota: 'Oriente y centro' });
p = await pagina(1360, 900); await entrar('#pedidos'); await tab('Por asignar');
const lado = t => p.locator('#pa-lado .pa-op, #pa-lado .pa-chips button', { hasText: t }), okA = p.locator('#pa-lado .pa-ok'), marca = e => fila(e).locator('.td-check input').check();
const chof = n => p.locator('#vista-chofer .ch', { has: p.locator('.ch-n b', { hasText: n }) });
const rutaDe = e => R.find(r => r.id === ped(e).ruta_id);
ok('sin marcar nada, el botón dice qué hacer', await okA.textContent() === 'Marca pedidos en la lista' && await okA.isDisabled());
ok('el día muestra su nota', /Oriente y centro/.test(await lado('Mañana').textContent()));
await marca('Mercado Verde'); await marca('Kiosko Caleta');
ok('con pedidos marcados pide día y quién entrega', await okA.textContent() === '2 pedidos: elige día y quién entrega' && await okA.isDisabled());
await lado('Mañana').click(); await lado('Álvaro').click();
ok('y dice exactamente qué va a hacer', await okA.textContent() === 'Asignar 2 pedidos a Álvaro · mañana' && await okA.isEnabled());
ok('el botón Asignar se ve sin bajar', await okA.evaluate(e => { const b = e.getBoundingClientRect(); return b.bottom <= innerHeight && b.top > 0; }));
await foto(p, '40-por-asignar'); await okA.click(); await espera(/2 pedidos: Álvaro · mañana\. En Asignados/);
ok('los dos van en una sola ruta de su camión, ese día', ped('Mercado Verde').ruta_id === ped('Kiosko Caleta').ruta_id && rutaDe('Mercado Verde').camion === 'camion-1' && rutaDe('Mercado Verde').fecha === dia(1) && rutaDe('Mercado Verde').chofer === 'Álvaro' && rutaDe('Mercado Verde').chofer_id === 5 && rutaDe('Mercado Verde').bodega_id === 1 && ped('Kiosko Caleta').fecha_entrega === dia(1), R);
ok('salen de Por asignar', await fila('Mercado Verde').count() === 0 && /Asignados3/.test((await p.textContent('#ped-tabs')).replace(/\s+/g, '')));
// de a uno, en la fila: no pasa hasta que tiene los dos
await fila('Cafetería Volcán').locator('.as-ctl select').selectOption('6'); await espera(/Cafetería Volcán: Michael\. Falta el día/);
ok('sin día sigue en Por asignar', await fila('Cafetería Volcán').count() === 1 && ped('Cafetería Volcán').reparto_id === 6 && !ped('Cafetería Volcán').ruta_id);
await fila('Cafetería Volcán').locator('.as-ctl input').fill(dia(1)); await espera(/Cafetería Volcán: Michael · mañana\. En Asignados/);
ok('con el día entra a la ruta de su camión', rutaDe('Cafetería Volcán').camion === 'camion-2' && ped('Cafetería Volcán').reparto_id === null);
await fila('Hostal Punta de Lobos').locator('.as-ctl input').fill(dia(1)); await espera(/Hostal Punta de Lobos: Jessie · mañana/);
ok('quien va por su cuenta no usa camión', ped('Hostal Punta de Lobos').reparto_id === 3 && !ped('Hostal Punta de Lobos').ruta_id && R.length === 5, R.length);
// agregar a alguien ahí mismo
await marca('Cafetería Los Castaños'); await p.click('#pa-lado .pa-chips .mas'); await p.waitForSelector('#modal-chofer.open');
ok('ofrece los nombres ya usados, una vez cada uno y sin los que ya existen', (await p.$$eval('#ch-usados button', x => x.map(b => b.textContent))).join() === 'Martín', await p.$$eval('#ch-usados button', x => x.map(b => b.textContent)));
await p.fill('#ch-nombre', 'ALVARO'); await p.click('#ch-ok'); ok('no crea a «ALVARO» si ya está Álvaro', /Ya está Álvaro en la lista/.test(await p.textContent('#ch-alert')) && db.tablas.repartos.length === 6);
await p.click('#ch-usados button'); await foto(p, '41-nuevo-chofer');
ok('propone el camión en que más salió', await p.locator('#ch-camion button', { hasText: 'Camión 2' }).getAttribute('aria-pressed') === 'true');
await p.click('#ch-ok'); await p.waitForSelector('#modal-chofer.open', { state: 'hidden' });
const martin = db.tablas.repartos.find(r => r.encargado === 'Martín');
ok('queda agregado, y sus rutas de antes pasan a ser suyas', martin && martin.camion === 'camion-2' && /^[0-9a-f]{32}$/.test(martin.codigo) && R[0].chofer_id === martin.id && R[1].chofer_id === martin.id && R[2].chofer_id === null, [martin, R.slice(0, 3)]);
ok('y elegido para asignar', await okA.textContent() === 'Asignar 1 pedido a Martín · mañana', await okA.textContent());
// otro camión solo por hoy; el camión 1 ya lo lleva Álvaro
await p.click('#pa-lado .pa-chips button:has-text("Camión 1")'); await okA.click(); await espera(/Cafetería Los Castaños: Martín · mañana/);
ok('dos choferes en el mismo camión son dos viajes', rutaDe('Cafetería Los Castaños').camion === 'camion-1' && rutaDe('Cafetería Los Castaños').id !== rutaDe('Mercado Verde').id && rutaDe('Mercado Verde').chofer === 'Álvaro');

// asignados
await tab('Asignados'); await p.waitForTimeout(300); await foto(p, '42-asignados', { fullPage: true });
ok('por día', (await p.$$eval('.chd-t b', x => x.map(e => e.textContent))).join() === 'Hoy,Mañana');
ok('y por chofer, primero los camiones', (await p.$$eval('.chd:nth-child(2) .ch-n b', x => x.map(e => e.textContent))).join() === 'Álvaro,Martín,Michael,Jessie', await p.$$eval('.chd:nth-child(2) .ch-n b', x => x.map(e => e.textContent)));
ok('cada tarjeta suma sus cajas', /Camión 1 · 2 pedidos · 11 cajas/.test(await chof('Álvaro').textContent()), await chof('Álvaro').textContent());
await chof('Álvaro').getByRole('button', { name: 'Total a cargar' }).click();
ok('y el total por producto', /6Balde Açaí Blue Monkey 5 L5Balde Açaí Nativo 3,6 L/.test((await chof('Álvaro').locator('.ch-tot').textContent()).replace(/\s+/g, ' ')), await chof('Álvaro').locator('.ch-tot').textContent());
await chof('Álvaro').getByRole('button', { name: 'Mandar a bodega' }).click(); await espera(/Bodega ya ve el Camión 1 de Álvaro/);
ok('se manda a bodega desde la tarjeta', rutaDe('Mercado Verde').estado === 'en_bodega' && /✔ En bodega/.test(await chof('Álvaro').textContent()));
// mover a otro día: ruta nueva, la vacía desaparece
const rMichael = ped('Cafetería Volcán').ruta_id;
await chof('Michael').getByRole('button', { name: 'Cambiar día o quién entrega' }).click(); await p.waitForSelector('#modal-asig.open');
await p.locator('#ma-cuerpo .pa-op').nth(2).click(); ok('dice a qué día los pasa', /^Pasar 1 pedido al /.test(await p.textContent('#ma-cuerpo .pa-ok')), await p.textContent('#ma-cuerpo .pa-ok')); await foto(p, '43-cambiar'); await p.click('#ma-cuerpo .pa-ok'); await p.waitForSelector('#modal-asig.open', { state: 'hidden' }); await p.waitForTimeout(400);
R = db.tablas.bod_rutas;
ok('cambiar solo el día conserva chofer y camión', rutaDe('Cafetería Volcán').fecha === dia(2) && rutaDe('Cafetería Volcán').chofer === 'Michael' && ped('Cafetería Volcán').fecha_entrega === dia(2), rutaDe('Cafetería Volcán'));
ok('y la ruta que quedó vacía se borra', !R.some(r => r.id === rMichael));
// ya cargado: pregunta
ped('Kiosko Caleta').carga = [{ producto_id: 4, cantidad: 5, medida: 'caja' }]; await p.evaluate(() => cargar()); await p.waitForTimeout(600);
await fila('Kiosko Caleta').locator('> input').check(); p.dialogos.length = 0; await p.click('#asb-mas button:has-text("Volver a Por asignar")'); await espera(/Kiosko Caleta de vuelta en Por asignar/);
ok('si bodega ya lo cargó, pregunta antes', /ya está cargado en el camión/.test(p.dialogos[0] || ''), p.dialogos);
ok('vuelve sin día, chofer ni carga', !ped('Kiosko Caleta').ruta_id && !ped('Kiosko Caleta').fecha_entrega && !ped('Kiosko Caleta').carga && rutaDe('Mercado Verde').estado === 'en_bodega');
// la ficha
await abrirFicha('Mercado Verde'); ok('la ficha dice chofer y día', await p.inputValue('#mquien') === '5' && await p.inputValue('#mfentrega-dia') === dia(1));
const rAlv = ped('Mercado Verde').ruta_id; await p.fill('#mcom', 'ok'); await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' }); await p.waitForTimeout(300);
ok('guardar otra cosa no lo mueve de ruta', ped('Mercado Verde').ruta_id === rAlv && ped('Mercado Verde').reparto_id === null);
await abrirFicha('Mercado Verde'); await p.selectOption('#mquien', '3'); await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' }); await p.waitForTimeout(500); R = db.tablas.bod_rutas;
ok('cambiar el chofer en la ficha lo saca del camión', ped('Mercado Verde').reparto_id === 3 && ped('Mercado Verde').ruta_id === null && ped('Mercado Verde').fecha_entrega === dia(1) && !R.some(r => r.id === rAlv));
await abrirFicha('Mercado Verde'); await p.selectOption('#mquien', '5'); await p.fill('#mfentrega-dia', dia(0)); await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' }); await p.waitForTimeout(500);
ok('y de vuelta, con otro día', rutaDe('Mercado Verde').fecha === dia(0) && rutaDe('Mercado Verde').chofer_id === 5);
// en ruta
await chof('Álvaro').getByRole('button', { name: 'Pasar a En ruta' }).click(); await espera(/Mercado Verde a En ruta\. Stock al día/);
ok('uno solo no pregunta, y descuenta', netoDe('Mercado Verde') === '{"1/6":6}');
await tab('Por asignar'); await marca('Kiosko Caleta'); await p.evaluate(d => { asig = { dia: d, ch: 5, camion: undefined }; pintarAsig(); }, dia(0)); rutaDe('Mercado Verde').estado = 'cargada'; await okA.click(); await espera(/Kiosko Caleta: Álvaro · hoy/);
ok('si su camión ya salió, es un segundo viaje', rutaDe('Kiosko Caleta').id !== rutaDe('Mercado Verde').id && rutaDe('Kiosko Caleta').estado === 'armada');
await tab('En ruta'); await p.waitForTimeout(300); await foto(p, '44-en-ruta', { fullPage: true });
await fila('Mercado Verde').getByRole('button', { name: 'Entregado' }).click(); await espera(/Mercado Verde a Entregado/);
ok('Entregado con un clic, sin descontar de nuevo', ped('Mercado Verde').estado === 'entregado' && movsDe('Mercado Verde').length === 1);
await tab('Entregados'); ok('lo entregado, día por día', (await p.$$eval('#tbody tr.grupo', x => x.map(e => e.textContent.trim().replace(/\s+/g, ' ')))).some(t => /^✅ Hoy ?1/.test(t)), await p.$$eval('#tbody tr.grupo', x => x.map(e => e.textContent.trim())));
// una ruta de antes: nombre a mano y sin día en el pedido
R = db.tablas.bod_rutas; R.push({ id: 300, fecha: dia(1), camion: 'camion-2', chofer: 'JAÑA', estado: 'en_bodega', chofer_id: null, bodega_id: 1 });
Object.assign(ped('Cafetería Los Castaños'), { ruta_id: 300, fecha_entrega: null }); await p.evaluate(() => cargar()); await tab('Asignados'); await p.waitForTimeout(600);
ok('las rutas armadas antes siguen en su día', /Camión 2 · 1 pedido/.test(await chof('JAÑA').textContent()));
await abrirFicha('Cafetería Los Castaños'); ok('con el chofer escrito a mano', await p.inputValue('#mquien') === 'actual' && await p.inputValue('#mfentrega-dia') === dia(1)); await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' });
ok('y guardar no lo cambia', ped('Cafetería Los Castaños').ruta_id === 300 && R.find(r => r.id === 300).chofer === 'JAÑA');
// atrasado
R.find(r => r.id === 300).fecha = dia(-1); await p.evaluate(() => cargar()); await p.waitForTimeout(600);
ok('lo que no salió su día se ve atrasado', /Ayer.*no salió ese día/.test((await p.textContent('.chd.atrasado')).replace(/\s+/g, ' ')));
await chof('JAÑA').locator('summary').click(); await chof('JAÑA').getByRole('button', { name: 'Ruta con Claude' }).click(); await p.waitForTimeout(400);
ok('la ruta para Claude sale de la tarjeta', /Cafetería Los Castaños/.test(await p.textContent('#pout')) && await p.isVisible('#page-rutas'));
ok('sin errores', !p.errores.length, p.errores); await p.context().close();

for (const [an, al, mv2] of [[390, 844, true], [950, 800, false]]) {
  p = await pagina(an, al, mv2); await entrar('#pedidos');
  for (const t of ['Por asignar', 'Asignados', 'En ruta']) { await tab(t); await p.waitForTimeout(250); ok(`${t} a ${an}: no se desborda`, await sinDesborde(p)); }
  await tab('Por asignar'); await fila('Hostal').or(fila('Muestra Hotel')).first().locator('.td-check input').check(); await p.click('#asb-asignar'); await p.waitForSelector('#modal-asig.open'); await p.waitForTimeout(200);
  ok(`asignar a ${an}: se abre en una ventana`, await sinDesborde(p) && await p.isVisible('#ma-cuerpo .pa-ok')); await foto(p, `45-asignar-${an}`); ok('sin errores', !p.errores.length, p.errores); await p.context().close();
}
// ══ v85 · Nosotros ══
console.log('Nosotros');
nueva(); R = db.tablas.bod_rutas; const N = 1;
// como estaba el panel real: varios con día, sin quién
Object.assign(ped('Kiosko Caleta'), { fecha_entrega: dia(1) }); Object.assign(ped('Bowl Lab'), { estado: 'facturado', factura_num: '3710', fecha_entrega: dia(2) });
Object.assign(ped('Traslado · Almafrigo → Bodega Pichilemu'), { guia_num: '51', fecha_entrega: null });
p = await pagina(1360, 900); await entrar('#pedidos'); await tab('Por asignar');
const okN = p.locator('#pa-lado .pa-ok');
const av = p.locator('#aviso-asig');
ok('avisa cuáles ya tienen día y solo esperan quién entrega', /3 pedidos ya tienen día, solo falta quién entrega/.test((await av.innerText()).replace(/\s+/g, ' ')), await av.innerText()); await foto(p, '79-aviso-con-dia');
await av.getByRole('button', { name: 'Marcarlos' }).click(); ok('los marca de una vez', await p.locator('#tbody .td-check input:checked').count() === 3 && !(await av.innerText()).trim());
await foto(p, '80-nosotros'); await lado('Nosotros').click();
ok('Nosotros basta: cada uno conserva su día', await okN.textContent() === 'Asignar 3 pedidos a Nosotros, en su día' && await okN.isEnabled(), await okN.textContent());
await foto(p, '81-nosotros-elegido'); await okN.click(); await espera(/3 pedidos: Nosotros · cada uno en su día\. En Asignados/);
ok('pasan a Asignados sin camión, sin ruta y sin crear a nadie', ['Mercado Verde', 'Kiosko Caleta', 'Bowl Lab'].every(e => ped(e).reparto_id === N && !ped(e).ruta_id) && ped('Bowl Lab').fecha_entrega === dia(2) && ped('Mercado Verde').fecha_entrega === dia(1) && R.length === 0 && db.tablas.repartos.length === 6);
// o de un clic
await p.evaluate(async ids => { for (const id of ids) { await sbPatch(id, { reparto_id: null }); pedidos.find(p => p.id === id).reparto_id = null; } render(); }, ['Mercado Verde', 'Kiosko Caleta', 'Bowl Lab'].map(e => ped(e).id)); p.dialogos.length = 0;
await av.getByRole('button', { name: 'Los entregamos nosotros' }).click(); await p.waitForFunction(() => !document.getElementById('aviso-asig').innerText.trim());
ok('con un clic quedan en Nosotros, y antes dice cuáles son', /Los 3 los entregamos nosotros/.test(p.dialogos[0]) && /Bowl Lab · miércoles|Bowl Lab · /.test(p.dialogos[0]) && ['Mercado Verde', 'Kiosko Caleta', 'Bowl Lab'].every(e => ped(e).reparto_id === N) && !(await av.innerText()).trim(), p.dialogos);
// en la fila, en cualquier orden
await fila('Cafetería Volcán').locator('.as-ctl select').selectOption('1'); await espera(/Cafetería Volcán: Nosotros\. Falta el día/);
await fila('Cafetería Volcán').locator('.as-ctl input').fill(dia(1)); await espera(/Cafetería Volcán: Nosotros · mañana\. En Asignados/);
await fila('Traslado').locator('.as-ctl input').fill(dia(1)); await espera(/Falta quién entrega/); await fila('Traslado').locator('.as-ctl select').selectOption('1'); await espera(/Traslado.*: Nosotros · mañana\. En Asignados/);
ok('desde la fila también, y un traslado igual', ped('Cafetería Volcán').reparto_id === N && ped('Traslado · Almafrigo → Bodega Pichilemu').reparto_id === N && !R.length);
await tab('Asignados'); await p.waitForTimeout(300); await foto(p, '82-nosotros-asignados', { fullPage: true });
const nosT = p.locator('#vista-chofer .ch', { has: p.locator('.ch-n b', { hasText: 'Nosotros' }) }).first();
ok('una tarjeta «Nosotros» por día', (await p.$$eval('#vista-chofer .ch-n b', x => x.map(e => e.textContent))).filter(t => t === 'Nosotros').length === 2 && /Sin camión · 4 pedidos/.test(await nosT.textContent()), await nosT.textContent());
await p.selectOption('#sel-reparto select', 'nos'); ok('se filtra lo nuestro', !/Jessie/.test(await p.textContent('#vista-chofer')) && /Mercado Verde/.test(await p.textContent('#vista-chofer'))); await p.selectOption('#sel-reparto select', '');
// cambiar solo el día la conserva
await p.evaluate(async id => { await asignar([id], { dia: mas(3) }); render(); }, ped('Bowl Lab').id); ok('cambiar el día no la saca de Nosotros', ped('Bowl Lab').reparto_id === N && ped('Bowl Lab').fecha_entrega === dia(3) && !R.length);
// decir quién y en qué camión, después y solo si hace falta
await nosT.getByRole('button', { name: 'Poner en un camión' }).click(); await p.waitForSelector('#modal-asig.open'); const ma = p.locator('#ma-cuerpo');
ok('ya viene con Nosotros y el día', await ma.locator('.pa-ok').textContent() === 'Pasar 4 pedidos a Nosotros · mañana', await ma.locator('.pa-ok').textContent());
await ma.locator('.pa-chips button', { hasText: 'Camión 2' }).click(); await ma.locator('.pa-chips button', { hasText: 'Álvaro' }).click();
ok('el camión elegido a mano se respeta', await ma.locator('.pa-chips button', { hasText: 'Camión 2' }).getAttribute('aria-pressed') === 'true'); await foto(p, '83-poner-camion');
await ma.locator('.pa-ok').click(); await espera(/4 pedidos: Álvaro · mañana/); R = db.tablas.bod_rutas;
ok('quedan en una ruta de ese camión, con quien maneja', R.length === 1 && R[0].camion === 'camion-2' && R[0].chofer === 'Álvaro' && R[0].chofer_id === 5 && ['Mercado Verde', 'Kiosko Caleta', 'Cafetería Volcán'].every(e => ped(e).ruta_id === R[0].id && ped(e).reparto_id === null), R);
// un camión sin decir quién va
await p.evaluate(async a => { await asignar([a.id], { dia: a.d, chofer: choferObj(1), camion: 'camion-1' }); render(); }, { id: ped('Bowl Lab').id, d: dia(1) }); R = db.tablas.bod_rutas;
const sinN = p.locator('#vista-chofer .ch', { has: p.locator('.ch-n b', { hasText: 'Nosotros' }) });
ok('se puede subir a un camión sin decir quién va', R.length === 2 && R[1].camion === 'camion-1' && !R[1].chofer && R[1].chofer_id === null && /Camión 1 · 1 pedido/.test(await sinN.textContent()), R);
await sinN.getByRole('button', { name: 'Mandar a bodega' }).click(); await espera(/Falta quién va en el camión/);
await sinN.getByRole('button', { name: 'Elegir quién va' }).click(); await p.waitForSelector('#modal-asig.open'); await ma.locator('.pa-chips button', { hasText: 'Michael' }).click(); await ma.locator('.pa-ok').click(); await espera(/Bowl Lab: Michael · mañana/); R = db.tablas.bod_rutas;
ok('al elegirlo, la misma ruta queda con su nombre', R.length === 2 && R[1].chofer === 'Michael' && R[1].camion === 'camion-1' && ped('Bowl Lab').ruta_id === R[1].id, R);
await p.evaluate(async a => { await asignar([a.id], { dia: a.d, chofer: choferObj(1), camion: 'camion-1' }); render(); }, { id: ped('Hostal Punta de Lobos').id, d: dia(1) });
ok('sin decir quién va, se suma a la ruta que ya está en ese camión', ped('Hostal Punta de Lobos').ruta_id === R[1].id && db.tablas.bod_rutas[1].chofer === 'Michael' && ped('Hostal Punta de Lobos').reparto_id === null);
// tarjeta, ficha y stock
await p.evaluate(async a => { await asignar([a.id], { dia: a.d, chofer: choferObj(1) }); render(); }, { id: ped('Mercado Verde').id, d: dia(0) });
await abrirFicha('Mercado Verde'); ok('la ficha dice Nosotros', await p.inputValue('#mquien') === '1' && /Lo llevamos nosotros/.test(await p.textContent('#mp-seg')), await p.textContent('#mp-seg'));
await p.fill('#mcom', 'ok'); await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' }); await p.waitForTimeout(300); ok('y guardar otra cosa no lo cambia', ped('Mercado Verde').reparto_id === N && ped('Mercado Verde').fecha_entrega === dia(0));
await fila('Mercado Verde').locator('.cl-m').waitFor(); await p.locator('#vista-chofer .ch', { hasText: 'Mercado Verde' }).getByRole('button', { name: 'Pasar a En ruta' }).click(); await espera(/Mercado Verde a En ruta\. Stock al día/);
ok('sale de la bodega del camión', netoDe('Mercado Verde') === '{"1/6":6}', netoDe('Mercado Verde'));
// quitar a alguien: lo suyo queda en Nosotros
await p.evaluate(async id => { await asignar([id], { dia: mas(1), chofer: choferObj(6), camion: '' }); render(); }, ped('Kiosko Caleta').id); ok('alguien nuestro sin camión', ped('Kiosko Caleta').reparto_id === 6 && !ped('Kiosko Caleta').ruta_id);
await p.click('.lat-item[data-sec=repartos]'); await p.waitForSelector('#rp-lista .lk'); await p.locator('.rp-eq button', { hasText: 'Michael' }).click(); await p.click('#ch-quitar'); await espera(/Michael ya no está en la lista/);
ok('lo que tenía sigue asignado, a Nosotros', db.tablas.repartos[5].activo === false && ped('Kiosko Caleta').reparto_id === N && ped('Bowl Lab').ruta_id === R[1].id && !(await p.locator('.rp-eq').textContent()).includes('Michael'));
await p.click('.rp-eq .mas'); await p.fill('#ch-nombre', 'michael'); await p.click('#ch-ok'); await espera(/michael agregado/); ok('y si vuelve, es el mismo', db.tablas.repartos.length === 6 && db.tablas.repartos[5].activo === true && db.tablas.repartos[5].encargado === 'Michael');
ok('sin errores', !p.errores.length, p.errores); await p.context().close();
for (const [an, al, mv2] of [[390, 844, true], [950, 800, false]]) {
  p = await pagina(an, al, mv2); await entrar('#repartos'); await p.waitForSelector('.rp-eq'); ok(`Choferes a ${an}: no se desborda`, await sinDesborde(p)); await foto(p, `84-choferes-${an}`, { fullPage: true });
  await p.goto(SITIO + 'admin.html#pedidos'); await p.waitForTimeout(700); await tab('Por asignar'); Object.assign(ped('Mercado Verde'), { ruta_id: null, reparto_id: null, estado: 'facturado', fecha_entrega: dia(1) }); await p.evaluate(() => cargar()); await p.waitForTimeout(600);
  ok(`el aviso se ve también a ${an}`, await p.isVisible('#aviso-asig .btn') && await sinDesborde(p)); await foto(p, `86-aviso-${an}`); await p.locator('#tbody .td-check input').first().check(); await p.click('#asb-asignar'); await p.waitForSelector('#modal-asig.open'); await p.locator('#ma-cuerpo .pa-op', { hasText: 'Nosotros' }).click(); ok(`Nosotros a ${an}: cabe`, await sinDesborde(p)); await foto(p, `85-nosotros-${an}`); await p.context().close();
}
// la ventana del chofer
nueva(); db.tablas.bod_rutas.push({ id: 7, fecha: dia(0), camion: 'camion-1', chofer: 'Álvaro', chofer_id: 5, estado: 'en_bodega', bodega_id: 1 });
Object.assign(ped('Mercado Verde'), { ruta_id: 7 }); Object.assign(ped('Traslado · Almafrigo → Bodega Pichilemu'), { ruta_id: 7, guia_num: '50' });
p = await pagina(390, 844, true); await p.goto(SITIO + 'repartos.html#' + COD.alvaro); await p.waitForSelector('.tj');
ok('el chofer ve en su link lo que va en su camión', /2 pedidos por entregar/.test(await p.textContent('#saludo')) && /Mercado Verde/.test(await p.textContent('#lista')) && /Traslado/.test(await p.textContent('#lista')), await p.textContent('#lista'));
await foto(p, '46-chofer-link'); await p.locator('.tj', { hasText: 'Mercado Verde' }).getByRole('button', { name: 'Poner en ruta' }).click(); await p.waitForTimeout(500);
ok('y lo mueve, descontando de la bodega del camión', ped('Mercado Verde').estado === 'en-ruta' && netoDe('Mercado Verde') === '{"1/6":6}'); ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

// ══ v83 · Jessie maneja su bodega ══
console.log('Mi bodega (celular)');
nueva();
p = await pagina(390, 844, true); await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('.tj');
const B$ = s => p.locator('#bod ' + s), fila$ = n => p.locator('#bod .pr', { hasText: n }), saldoJ = id => db.saldo(3, id).saldo;
ok('parte en Pedidos, con las dos secciones y sus alertas', /Pedidos.*Mi bodega.*1/.test((await p.textContent('#secc')).replace(/\s+/g, ' ')) && await p.isVisible('#rec') && !(await p.isVisible('#bod')), await p.textContent('#secc'));
ok('y cabe', await sinDesborde(p)); await foto(p, '50-jessie-pedidos');
await p.click('[data-secc=bodega]'); await p.waitForSelector('#bod .pr');
ok('no se mezclan los pedidos con la bodega', !(await p.isVisible('#rec')) && !(await p.isVisible('#lista')) && /1 producto por acabarse/.test(await p.textContent('#saludo')) && /Jessie · Bodega Pichilemu/.test(await p.textContent('#zonas')));
ok('lo que está por acabarse va primero', /Por acabarse/.test(await B$('.grupo').first().textContent()) && /Scoopable/.test(await B$('.pr').first().textContent()));
ok('lo que viene en caja se lee en cajas y sueltas', /2 cajas \+ 6/.test((await fila$('Scoopable').innerText()).replace(/\s+/g, ' ')), await fila$('Scoopable').innerText());
ok('dice lo comprometido y lo libre', /16 para pedidos · quedan 14 libres/.test(await fila$('Açaí Nativo 3,6').innerText()), await fila$('Açaí Nativo 3,6').innerText());
ok('y la alerta de cada uno', /Avisa con 5/.test(await fila$('Açaí Nativo 3,6').innerText()) && /Poner alerta/.test(await fila$('Granola').innerText()));
ok('no aparece lo que no vende', !(await fila$('Saco').count()));
ok('cuándo fue el último inventario', /Último inventario: .+ a las 18:20/.test(await B$('.bod-cab').innerText()));
ok('se alcanza con el dedo', (await p.$$eval('#bod button, #secc button', x => Math.min(...x.map(e => e.getBoundingClientRect().height)))) >= 44, await p.$$eval('#bod button, #secc button', x => x.map(e => [e.textContent, e.getBoundingClientRect().height])));
ok('cabe', await sinDesborde(p)); await foto(p, '51-jessie-bodega', { fullPage: true });

await p.click('[data-modo=contar]'); await p.waitForSelector('#bod .cas');
ok('el inventario trae sus productos y espera que cuente', /0 de 7 contados/.test(await p.textContent('#barra')) && await p.isDisabled('[data-barra=si]'), await p.textContent('#barra'));
const casilla = (n, i = 0) => fila$(n).locator('input').nth(i);
await casilla('Açaí Nativo 3,6').fill('28'); ok('muestra la diferencia al escribir', /Faltan 2/.test(await fila$('Açaí Nativo 3,6').innerText()));
await casilla('Scoopable').fill('2'); await casilla('Scoopable', 1).fill('6'); ok('cajas más sueltas', /Calza/.test(await fila$('Scoopable').innerText()), await fila$('Scoopable').innerText());
await casilla('Pitaya').fill('siete'); ok('si no es un número, lo dice y no deja seguir', /Escribe solo números/.test(await fila$('Pitaya').innerText()) && await p.isDisabled('[data-barra=si]')); await casilla('Pitaya').fill('7');
ok('Sobran', /Sobran 1/.test(await fila$('Pitaya').innerText()));
await p.fill('#busca', 'saco'); await p.waitForSelector('#halla button'); await p.click('#halla button'); await casilla('Saco').fill('3');
ok('agrega un producto que no estaba, sin perder lo escrito', await casilla('Açaí Nativo 3,6').inputValue() === '28' && /4 de 8 contados/.test(await p.textContent('#barra')), await p.textContent('#barra'));
ok('cabe', await sinDesborde(p)); await foto(p, '52-jessie-contar', { fullPage: true });
await p.reload(); await p.waitForSelector('.tj'); await p.click('[data-secc=bodega]'); await p.click('[data-modo=contar]'); await p.waitForSelector('#bod .cas');
ok('si se recarga la página, sigue donde iba', await casilla('Açaí Nativo 3,6').inputValue() === '28' && await casilla('Saco').inputValue() === '3' && /Seguimos con lo que llevabas/.test(await p.textContent('#toast')));
await p.click('[data-barra=si]');
ok('antes de guardar muestra qué cambia', /Revisa antes de guardar/.test(await p.textContent('#saludo')) && await B$('.pr').count() === 3 && /El sistema decía 30/.test(await fila$('Açaí Nativo 3,6').innerText()) && /1 producto calza/.test(await p.innerText('#bod')) && /Dejaste 4 productos en blanco/.test(await p.innerText('#bod')), await p.innerText('#bod'));
await foto(p, '53-jessie-revisar', { fullPage: true });
await p.click('[data-barra=no]'); ok('se puede seguir contando', await casilla('Pitaya').inputValue() === '7'); await p.click('[data-barra=si]');
// mientras contaba salió un pedido con pitaya y Blue Monkey
await llamarWorker('/reparto', { codigo: COD.jessie, accion: 'mover', id: ped('Surf Bowls Infiernillo').id, a: 'ruta' });
await p.click('[data-barra=si]'); await p.waitForFunction(() => /vuelve a contar/.test(document.getElementById('toast').textContent));
ok('si salió producto mientras contaba, no guarda y pide ese de nuevo', saldoJ(4) === 30 && saldoJ(5) === 4 && /Se movió mientras contabas/.test(await fila$('Pitaya').innerText()) && await casilla('Pitaya').inputValue() === '' && await casilla('Açaí Nativo 3,6').inputValue() === '28', await fila$('Pitaya').innerText());
await foto(p, '54-jessie-movido');
await casilla('Pitaya').fill('4'); await p.click('[data-barra=si]'); await p.click('[data-barra=si]'); await p.waitForFunction(() => /Inventario guardado/.test(document.getElementById('toast').textContent));
await p.waitForSelector('.bod-cab');
ok('guarda, y el stock queda en lo contado', saldoJ(4) === 28 && saldoJ(5) === 4 && saldoJ(90) === 3 && saldoJ(10) === 30 && /2 productos corregidos/.test(await p.textContent('#toast')), [saldoJ(4), saldoJ(5), saldoJ(90), await p.textContent('#toast')]);
ok('la fecha se actualiza y lo nuevo aparece', /Último inventario: hoy/.test(await B$('.bod-cab').innerText()) && await fila$('Saco').count() === 1);
ok('no queda borrador', await p.evaluate(() => localStorage.getItem('nativo_conteo')) === null);

await fila$('Granola').locator('[data-alerta]').click(); await p.waitForSelector('#bod [data-aviso]');
ok('tocar una alerta abre la suya', await p.evaluate(() => document.activeElement.closest('[data-prod]').textContent.includes('Granola')));
await p.keyboard.type('4'); await casilla('Açaí Nativo 3,6').fill('30'); await casilla('Pitaya').fill('');
await foto(p, '55-jessie-alertas', { fullPage: true });
await p.click('[data-barra=si]'); await p.waitForFunction(() => /Alertas guardadas/.test(document.getElementById('toast').textContent)); await p.waitForSelector('.bod-cab');
ok('las alertas quedan', JSON.stringify(db.tablas.bod_minimos.filter(m => m.bodega_id === 3).map(m => [m.producto_id, m.minimo]).sort((a, b) => a[0] - b[0])) === '[[4,30],[6,2],[7,4],[10,3]]', db.tablas.bod_minimos);
ok('y se reflejan al tiro', /3 productos por acabarse/.test(await p.textContent('#saludo')) && /3/.test(await p.textContent('#secc')), await p.textContent('#saludo'));
await p.click('[data-secc=pedidos]'); ok('vuelve a sus pedidos', await p.isVisible('.tj') && /por entregar/.test(await p.textContent('#saludo')));
await p.click('[data-secc=bodega]'); await p.waitForSelector('.bod-cab'); await p.click('[data-modo=contar]'); await p.waitForSelector('.cas'); await casilla('Granola').fill('2'); await p.click('[data-barra=no]');
ok('Cancelar no guarda nada', saldoJ(7) === 0 && await p.isVisible('.bod-cab') && await p.evaluate(() => localStorage.getItem('nativo_conteo')) === null);
cortado = true; await p.click('#act'); await p.waitForSelector('.aviso.mal'); ok('sin señal, sigue viendo lo último', await fila$('Granola').count() === 1); cortado = false;
ok('sin errores', !p.errores.length, p.errores); await p.context().close();
p = await pagina(1360, 860); await p.goto(SITIO + 'bodega.html'); await p.evaluate(() => { sessionStorage.setItem('nativo_token', 'clave'); localStorage.setItem('nativo_bodega_quien', 'Martín'); }); await p.goto(SITIO + 'bodega.html#conteo'); await p.reload(); await p.waitForFunction(() => /Inventario/.test((document.getElementById('tabla-cuadraturas') || {}).textContent || ''));
const cua = (await p.innerText('#tabla-cuadraturas')).replace(/\s+/g, ' ');
ok('la oficina ve su inventario en Conteos, con su nombre y las diferencias', /Inventario Bodega Pichilemu .*Jessie Bodega Pichilemu 2 1 faltó · 1 sobró/.test(cua), cua); await foto(p, '59c-oficina-conteos'); await p.context().close();

console.log('Mi bodega: primera vez, y quien no la tiene');
nueva(); db.tablas.bod_movimientos = db.tablas.bod_movimientos.filter(m => m.tipo !== 'ajuste'); db.tablas.repartos[2].inventario_en = null; db.tablas.bod_saldos.forEach(s => { if (s.bodega_id === 3) { s.saldo = 0; s.minimo = null; } });
p = await pagina(390, 844, true); await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('.tj'); await p.click('[data-secc=bodega]'); await p.waitForSelector('[data-modo=contar]');
ok('la primera vez invita a contar y explica qué pasa después', /Parte contando tu bodega/.test(await p.textContent('#saludo')) && /va a ver cuánto queda/.test(await p.innerText('#bod')) && !(await B$('.pr').count())); await foto(p, '56-jessie-primera');
await p.click('[data-modo=contar]'); await p.waitForSelector('.cas'); await casilla('Açaí Nativo 3,6').fill('40'); await p.click('[data-barra=si]');
ok('avisa cómo se verá lo que deja en blanco', /Dejaste 6 productos en blanco: tus clientes los verán «sin stock»/.test(await p.innerText('#bod')) && /Primer conteo/.test(await p.innerText('#bod')), await p.innerText('#bod')); await foto(p, '57-jessie-primera-revisar');
await p.click('[data-barra=si]'); await p.waitForSelector('.bod-cab'); ok('queda contada', saldoJ(4) === 40); await p.context().close();
p = await pagina(390, 844, true); await p.goto(SITIO + 'repartos.html#' + COD.gabriela); await p.waitForSelector('.tj');
ok('Gabriela ve lo mismo de siempre', !(await p.isVisible('#secc')) && await p.isVisible('#rec') && !p.errores.length); await foto(p, '58-gabriela'); await p.context().close();
nueva(); p = await pagina(1360, 860); await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('.tj'); await p.click('[data-secc=bodega]'); await p.waitForSelector('#bod .pr');
await foto(p, '59-jessie-ancha'); await p.click('[data-modo=contar]'); await p.waitForSelector('.cas'); await foto(p, '59b-jessie-ancha-contar'); await p.context().close();

console.log('El cliente ve el stock en el link de Jessie');
nueva();
const entrarPortal = async (slug, w = 390, h = 844, m = true) => { const q = await pagina(w, h, m); await q.goto(SITIO + 'index.html' + (slug ? '?l=' + slug : '')); await q.click('text=Ya tengo mis datos'); await q.fill('#r-rut', '76.543.210-3'); await q.fill('#r-pin', '1234'); await q.click('#b-rut');
  await q.locator('text=Local Pichilemu').first().click(); await q.waitForSelector('#screen-catalogo', { state: 'visible' }); await q.evaluate(() => document.querySelectorAll('.sec-body').forEach(x => { if (!x.classList.contains('open')) toggleSec(x.id.replace('body-', '')); })); return q; };
p = await entrarPortal('jessie-m4q7r');
const card = n => p.locator(`.prod-card[data-prod="${n}"]`);
ok('cada producto dice cuánto queda', /Quedan 14/.test(await card('Balde Açaí Nativo 3,6 L').innerText()) && /Quedan 2 cajas/.test(await card('Scoopable Açaí Nativo 500 ml').innerText()), await card('Balde Açaí Nativo 3,6 L').innerText());
ok('lo que no tiene', /Sin stock por ahora/.test(await card('Granola Zero 1 kg').innerText()));
ok('lo agotado por la oficina no lo repite', /No disponible por ahora/.test(await card('Nutella 3 kg').innerText()) && !/stock/i.test(await card('Nutella 3 kg').innerText()));
ok('de lo que no se sabe, no inventa', !/stock|Quedan/i.test(await card('Miel 1 kg').innerText()));
ok('cabe', await sinDesborde(p)); await card('Balde Açaí Nativo 3,6 L').scrollIntoViewIfNeeded(); await foto(p, '60-portal-stock');
await card('Balde Açaí Nativo 3,6 L').locator('input').fill('20'); await card('Balde Açaí Nativo 3,6 L').locator('input').blur();
await card('Granola Zero 1 kg').locator('[data-mas]').click();
ok('si pide más, avisa ahí mismo', /Quedan 14[^]*Jessie te confirma el resto/.test(await card('Balde Açaí Nativo 3,6 L').innerText()) && /Jessie te confirma cuándo llega/.test(await card('Granola Zero 1 kg').innerText()), await card('Balde Açaí Nativo 3,6 L').innerText());
await card('Balde Açaí Nativo 3,6 L').scrollIntoViewIfNeeded(); await foto(p, '61-portal-pasa'); await p.click('#btn-oc'); await p.waitForSelector('#oc-stock:not([hidden])');
ok('y en la orden', /Pides más de lo que hay/.test(await p.innerText('#oc-stock')) && /pides 20, hay 14/.test(await p.innerText('#oc-stock')) && /Granola Zero 1 kg: pides 1, sin stock/.test(await p.innerText('#oc-stock')), await p.innerText('#oc-stock')); await foto(p, '62-portal-orden');
await p.click('#btn-enviar'); await p.waitForTimeout(200); await p.click('#btn-enviar'); await p.waitForSelector('text=Número de pedido');
ok('el pedido entra igual', /Açaí Nativo 3,6 L \(3,6 L\) x20/.test(db.tablas.pedidos.at(-1).detalle));
await p.getByRole('button', { name: /nuevo pedido|otro pedido/i }).first().click(); await p.waitForFunction(() => /Sin stock/.test(document.querySelector('.prod-card[data-prod="Balde Açaí Nativo 3,6 L"] .st').textContent));
ok('en el siguiente pedido ya está descontado', true); ok('sin errores', !p.errores.length, p.errores); await p.context().close();
for (const [q, n] of [['gabriela-x8k2p', 'Gabriela'], ['', 'general']]) { p = await entrarPortal(q); ok(`en el portal ${n} no se ve ningún stock`, !/Quedan|Sin stock/.test(await p.innerText('#catalogo-wrap')) && !p.errores.length); await p.context().close(); }
p = await entrarPortal('jessie-m4q7r', 1360, 860, false); await foto(p, '63-portal-ancho'); await p.context().close();

console.log('Panel · encender y apagar');
nueva(); p = await pagina(1360, 860); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await p.waitForSelector('.lat-item[data-sec=repartos]', { state: 'visible' });
await p.click('.lat-item[data-sec=repartos]'); await p.waitForSelector('#rp-lista .lk'); await p.waitForTimeout(500);
const rj = n => p.locator('#rp-lista .lk', { hasText: n });
ok('dice quién maneja su stock y cuándo contó', /Maneja su stock · último inventario/.test(await rj('Jessie').innerText()) && !/Maneja su stock/.test(await rj('Gabriela').innerText()), await rj('Jessie').innerText()); await foto(p, '64-panel-choferes');
await rj('Gabriela').getByRole('button', { name: 'Editar' }).click(); ok('viene apagado en los demás', !(await p.isChecked('#rp-stock'))); await foto(p, '65-panel-editar-stock');
await p.selectOption('#rp-bod', ''); ok('sin bodega no se puede encender', await p.isDisabled('#rp-stock') && /Elige arriba su bodega/.test(await p.textContent('#rp-stock-txt'))); await p.click('#rp-form >> text=Cancelar');
await rj('Jessie').getByRole('button', { name: 'Editar' }).click(); await p.uncheck('#rp-stock'); await p.click('#rp-guardar'); await p.waitForTimeout(400); ok('se apaga', db.tablas.repartos[2].maneja_stock === false && db.tablas.repartos[2].bodega_id === 3); db.tablas.repartos[2].maneja_stock = true;
await p.click('.lat-item:has-text("Portal de clientes")'); await p.click('#ptv-links'); await p.waitForSelector('#lk-lista .lk');
const lk = n => p.locator('#lk-lista .lk', { hasText: n });
ok('el link de Jessie dice que muestra el stock', /el cliente ve el stock/.test(await lk('Atiende Jessie').innerText()) && !/el cliente ve/.test(await lk('Atiende Gabriela').innerText()));
await lk('Atiende Jessie').getByRole('button', { name: 'Editar datos' }).click(); await foto(p, '66-panel-link-stock'); await p.uncheck('#lk-stock'); await p.click('#lk-guardar'); await p.waitForTimeout(400); ok('y se apaga desde ahí', db.tablas.portal_links[1].stock_visible === false && db.tablas.portal_links[1].bodega_id === 3);
ok('sin errores', !p.errores.length, p.errores); await p.context().close();
console.log('Lo que entra por un link queda asignado');
nueva(); p = await pagina(1360, 860); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await p.waitForSelector('.lat-item[data-sec=repartos]', { state: 'visible' });
await p.click('.lat-item:has-text("Portal de clientes")'); await p.click('#ptv-links'); await p.waitForSelector('#lk-lista .lk');
ok('cada link dice a quién se le asigna', /se asigna a Jessie/.test(await lk('Atiende Jessie').innerText()) && /se asigna a Gabriela Ferrell/.test(await lk('Atiende Gabriela').innerText()));
await p.click('#lk-crear'); await p.fill('#lk-nombre', 'Pucón'); await p.selectOption('#lk-quien', { label: 'Toño' });
ok('al elegir quién entrega, propone su bodega y su nombre', await p.inputValue('#lk-bod') === '5' && await p.inputValue('#lk-atiende') === 'Toño'); await foto(p, '67-panel-link-quien');
await p.click('#lk-guardar'); await p.waitForTimeout(500); ok('el link nuevo queda con su encargado', db.tablas.portal_links.at(-1).reparto_id === 4 && db.tablas.portal_links.at(-1).stock_visible === false, db.tablas.portal_links.at(-1));
await lk('Atiende Gabriela').getByRole('button', { name: 'Editar datos' }).click(); await p.selectOption('#lk-quien', ''); await p.click('#lk-guardar'); await p.waitForTimeout(400);
ok('se puede quitar', db.tablas.portal_links[0].reparto_id === null && /sin encargado: ustedes eligen quién entrega/.test(await lk('Atiende Gabriela').innerText()));
db.tablas.repartos[2].activo = false; await p.reload(); await p.waitForSelector('.lat-item[data-sec=repartos]', { state: 'visible' }); await p.click('.lat-item:has-text("Portal de clientes")'); await p.click('#ptv-links'); await p.waitForSelector('#lk-lista .lk');
ok('avisa si su encargado está desactivado', /Jessie está desactivado/.test(await lk('Atiende Jessie').innerText()), await lk('Atiende Jessie').innerText()); db.tablas.repartos[2].activo = true;
await p.context().close();
// un pedido a domicilio y un retiro, pedidos en el link de Jessie
nueva(); const base0 = { ...ped('Hostal Punta de Lobos'), detalle: 'Balde Açaí Nativo 3,6 L (3,6 L) x2', prioritario: false, factura_num: '3801', estado: 'facturado', fecha_entrega: null };
db.tablas.pedidos.push({ ...base0, id: 1501, folio: 'NTV-R1', emp: 'Retira Con Jessie', entrega: 'retiro' }, { ...base0, id: 1502, folio: 'NTV-R2', emp: 'Retira En Oficina', entrega: 'retiro', reparto_id: null, link_id: null, link_nombre: null, zona: '' }, { ...base0, id: 1503, folio: 'NTV-R3', emp: 'A Domicilio', factura_num: '3803' });
p = await pagina(1360, 860); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await p.waitForSelector('.ptab', { state: 'visible' });
const tabP = n => p.locator('.ptab', { hasText: n }), fp = n => p.locator('.fila-ped', { hasText: n });
await tabP('Por asignar').click(); await fp('Retira Con Jessie').waitFor();
ok('en Por asignar ya viene con Jessie: falta solo el día', await fp('A Domicilio').locator('.as-ctl select').inputValue() === '3' && await fp('Retira Con Jessie').locator('.as-ctl select').inputValue() === '3');
ok('un retiro con ella solo puede pasar a alguien con bodega propia', !/Álvaro|Michael/.test(await fp('Retira Con Jessie').locator('.as-ctl select').innerText()) && /Gabriela/.test(await fp('Retira Con Jessie').locator('.as-ctl select').innerText()));
ok('el de la oficina sigue igual', !(await fp('Retira En Oficina').locator('.as-ctl select').count())); await foto(p, '68-por-asignar-retiros', { fullPage: true });
for (const n of ['Retira Con Jessie', 'Retira En Oficina', 'A Domicilio']) { await fp(n).locator('.as-ctl input[type=date]').fill(dia(0)); await fp(n).locator('.as-ctl input[type=date]').dispatchEvent('change'); await fp(n).waitFor({ state: 'detached' }); }
await tabP('Asignados').click(); await p.waitForSelector('.ch');
const cj = p.locator('.ch', { hasText: 'Jessie' }).first(), cof = p.locator('.ch', { hasText: 'Retiros en oficina' });
ok('el retiro va en la tarjeta de Jessie, y el otro en la oficina', /Retira Con Jessie/.test(await cj.innerText()) && /Lo retira el cliente/.test(await cj.innerText()) && /Retira En Oficina/.test(await cof.innerText()) && !/Con Jessie/.test(await cof.innerText()), [await cj.innerText(), await cof.innerText()]); await foto(p, '69-asignados-retiros', { fullPage: true });
await cj.locator('text=Pasar a En ruta').click(); await p.waitForTimeout(700);
ok('al pasar la tarjeta a En ruta, el retiro no sale', ped('A Domicilio').estado === 'en-ruta' && ped('Retira Con Jessie').estado === 'facturado', [ped('A Domicilio').estado, ped('Retira Con Jessie').estado]);
await p.locator('.cl', { hasText: 'Retira Con Jessie' }).locator('text=Lo retiró').click(); await p.waitForTimeout(600); await p.locator('.cl', { hasText: 'Retira En Oficina' }).locator('.cl-m').click(); await p.waitForSelector('#modal.open'); ok('un retiro en la oficina no pide chofer', !(await p.isVisible('#mquien'))); await p.keyboard.press('Escape'); await p.evaluate(() => document.getElementById('modal').classList.remove('open')); await p.locator('.cl', { hasText: 'Retira En Oficina' }).locator('text=Lo retiró').click(); await p.waitForTimeout(600);
ok('el de Jessie sale de su bodega, y el de la oficina de la nuestra', netoDe('Retira Con Jessie') === '{"3/4":2}' && netoDe('Retira En Oficina') === '{"1/4":2}', [netoDe('Retira Con Jessie'), netoDe('Retira En Oficina')]);
ok('sin errores', !p.errores.length, p.errores); await p.context().close();
// asignar en grupo a un camión no se lleva un retiro de Jessie
nueva(); db.tablas.pedidos.push({ ...base0, id: 1501, folio: 'NTV-R1', emp: 'Retira Con Jessie', entrega: 'retiro' });
p = await pagina(1360, 860); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await tabP('Por asignar').click(); await fp('Retira Con Jessie').waitFor();
await p.evaluate(async () => { window._r = await asignar([1501], { dia: '2030-01-05', chofer: choferObj(5), camion: 'camion-1' }); }); 
ok('un retiro con Jessie no se sube a un camión', ped('Retira Con Jessie').reparto_id === 3 && !ped('Retira Con Jessie').ruta_id && /es un retiro/.test(await p.evaluate(() => window._r.mal.join())), await p.evaluate(() => window._r.mal));
await fp('Retira Con Jessie').locator('.cli-ped b').first().click(); await p.waitForSelector('#modal.open'); ok('en la ficha se ve y se cambia quién lo entrega', await p.isVisible('#mquien') && await p.inputValue('#mquien') === '3'); await p.selectOption('#mquien', '2'); await p.click('#modal >> text=/^Guardar$/'); await p.waitForTimeout(700); ok('y se guarda', ped('Retira Con Jessie').reparto_id === 2, ped('Retira Con Jessie').reparto_id);
ok('sin errores', !p.errores.length, p.errores); await p.context().close();
// en su ventana, un retiro se marca retirado
nueva(); p = await pagina(390, 844, true); Object.assign(ped('Muestra Hotel Las Dunas'), { reparto_id: 3 }); await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('.tj');
const dunas = p.locator('.tj', { hasText: 'Las Dunas' }); ok('un retiro no ofrece «Poner en ruta»', /Lo retira el cliente/.test(await dunas.innerText()) && !/Poner en ruta/.test(await dunas.innerText()) && /Ya lo retiró/.test(await dunas.innerText())); await dunas.scrollIntoViewIfNeeded(); await foto(p, '70-jessie-retiro');
await p.context().close();

console.log('Unidad o caja');
nueva();
p = await entrarPortal('jessie-m4q7r');
const SC = 'Scoopable Açaí Nativo 500 ml', ST = 'Strong Chocolate Barra 40 gr – Caja x12', bMed = (n, m) => card(n).locator(`[data-med=${m}]`);
ok('los productos de caja traen el botón, y los demás no', await card(SC).locator('.med').count() === 1 && await card('Açaí Puro Nativo 4x100 g').locator('.med').count() === 1 && await card(ST).locator('.med').count() === 1 && !(await card('Balde Açaí Nativo 3,6 L').locator('.med').count()) && !(await card('Miel 1 kg').locator('.med').count()));
ok('parte en caja y dice cuántas trae', await bMed(SC, 'caja').getAttribute('aria-pressed') === 'true' && /12 un/.test(await bMed(SC, 'caja').innerText()) && /15 un/.test(await bMed('Açaí Puro Nativo 4x100 g', 'caja').innerText()));
ok('la barra no dice «Caja x12» en el nombre', (await card(ST).locator('.prod-name').innerText()) === 'Strong Chocolate Barra 40 gr');
ok('sin cajas completas pero con unidades, lo explica', /Sin cajas completas\. Quedan 7 unidades/.test(await card(ST).innerText()), await card(ST).innerText());
await card(SC).locator('[data-mas]').click(); await card(SC).locator('[data-mas]').click();
ok('por caja, dice a cuántas unidades equivale', /2 cajas = 24 unidades/.test(await card(SC).innerText()) && /Quedan 2 cajas/.test(await card(SC).innerText()), await card(SC).innerText());
await bMed(SC, 'unidad').click();
ok('por unidad, el stock también', /Quedan 30 unidades/.test(await card(SC).innerText()) && !/=/.test(await card(SC).innerText()) && await bMed(SC, 'unidad').getAttribute('aria-pressed') === 'true', await card(SC).innerText());
await card(SC).locator('input').fill('5'); await card(SC).locator('input').blur();
await bMed(ST, 'unidad').click(); await card(ST).locator('input').fill('9'); await card(ST).locator('input').blur();
await card('Açaí Puro Nativo 4x100 g').locator('[data-mas]').click();
ok('el tope se mira en la misma medida', /Quedan 7 unidades[^]*te confirma el resto/.test(await card(ST).innerText()) && !/te confirma/.test(await card(SC).innerText()));
ok('el resumen de abajo dice la medida', /Scoopable Açaí Nativo 500 ml ×5 unidades/.test(await p.textContent('#cart-preview')) && /Açaí Puro Nativo 4x100 g ×1 caja/.test(await p.textContent('#cart-preview')), await p.textContent('#cart-preview'));
ok('se toca con el dedo', (await p.$$eval('.med button', x => Math.min(...x.map(e => e.getBoundingClientRect().height).filter(Boolean)))) >= 40);
ok('cabe', await sinDesborde(p)); await card(SC).scrollIntoViewIfNeeded(); await foto(p, '80-unidad-caja'); await card(ST).scrollIntoViewIfNeeded(); await foto(p, '81-unidad-barras');
await p.click('#btn-oc'); await p.waitForSelector('#oc-doc table'); const oc = (await p.innerText('#oc-doc')).replace(/\s+/g, ' ');
ok('la orden lo escribe', /Scoopable Açaí Nativo 500 ml Por unidad 5 unidades/.test(oc) && /Açaí Puro Nativo 4x100 g Caja de 15 1 caja/.test(oc) && /Strong Chocolate Barra 40 gr Por unidad 9 unidades/.test(oc), oc);
ok('y avisa en unidades lo que falta', /Strong Chocolate Barra 40 gr: pides 9 unidades, hay 7 unidades/.test(await p.innerText('#oc-stock')), await p.innerText('#oc-stock')); ok('cabe', await sinDesborde(p)); await foto(p, '82-orden-unidades', { fullPage: true });
await p.click('#btn-enviar'); await p.waitForTimeout(200); await p.click('#btn-enviar'); await p.waitForSelector('text=Número de pedido');
const pu = db.tablas.pedidos.at(-1);
ok('el pedido llega con la medida escrita', pu.detalle === 'Scoopable Açaí Nativo 500 ml (500 ml) x5 un, Açaí Puro Nativo 4x100 g (4×100 g) x1 caja, Strong Chocolate Barra 40 gr – Caja x12 (12 un) x9 un', pu.detalle);
ok('la confirmación también', /Strong Chocolate Barra 40 gr[^]*×9 unidades/.test(await p.innerText('#oc-doc'))); await foto(p, '83-confirmacion-unidades', { fullPage: true });
await p.getByRole('button', { name: /otro pedido/i }).click(); ok('el pedido siguiente parte de nuevo en caja', await bMed(SC, 'caja').getAttribute('aria-pressed') === 'true' && await bMed(ST, 'caja').getAttribute('aria-pressed') === 'true');
ok('sin errores', !p.errores.length, p.errores); await p.context().close();
for (const [q, n] of [['gabriela-x8k2p', 'el de Gabriela'], ['', 'el general']]) { p = await entrarPortal(q); await card(SC).locator('[data-mas]').click(); ok(`en ${n} sigue solo por caja`, !(await p.locator('.med').count()) && /por caja de 12/i.test(await card(SC).innerText()) && /Caja x12/.test(await card(ST).innerText()) && await p.evaluate(() => lineasPedido().join()) === 'Scoopable Açaí Nativo 500 ml (500 ml) x1', await card(SC).innerText()); await p.context().close(); }
// con precio publicado, es el de la caja
db.tablas.bod_config.push({ clave: 'portal_precios', valor: JSON.stringify({ 'scoopable açaí nativo 500 ml': 60000 }) });
p = await entrarPortal('jessie-m4q7r'); ok('el precio publicado es el de la caja', /\$60\.000 neto la caja/.test(await card(SC).innerText())); await card(SC).locator('[data-mas]').click(); ok('y suma', /\$60\.000/.test(await p.textContent('#cart-count'))); await bMed(SC, 'unidad').click();
ok('por unidad no muestra un precio que no es', !/60\.000/.test(await card(SC).innerText()) && !/60\.000/.test(await p.textContent('#cart-count'))); await p.context().close();
db.tablas.bod_config.pop();
// Jessie y la oficina ven lo mismo
Object.assign(pu, { prioritario: true });
p = await pagina(390, 844, true); await p.goto(SITIO + 'repartos.html#' + COD.jessie); await p.waitForSelector('#rec [data-etapa=facturar]'); await p.click('[data-etapa=facturar]');
const tju = p.locator('.tj', { hasText: 'por unidad' }).first(); ok('Jessie ve cuáles van por unidad y cuáles por caja', /5\s*Scoopable Açaí Nativo 500 ml por unidad/.test((await tju.innerText()).replace(/\n/g, ' ')) && /1\s*Açaí Puro Nativo 4[x×]100 g por caja/.test((await tju.innerText()).replace(/\n/g, ' ')), await tju.innerText()); ok('cabe', await sinDesborde(p)); await foto(p, '84-jessie-unidades'); await p.context().close();
for (const [w, h, m] of [[1360, 860, false], [390, 844, true]]) {
  p = await pagina(w, h, m); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await p.waitForSelector('.fila-ped', { state: 'visible' });
  const fu = p.locator('.fila-ped', { hasText: '9 un.' }).first(), tx = (await fu.innerText()).replace(/\s+/g, ' ');
  ok(`quien factura ve «5 un.» y «1 caja» (${w} px)`, /5 un\. Scoopable/.test(tx) && /1 caja Açaí Puro/.test(tx) && /9 un\. Strong Chocolate Barra 40 gr(?! – Caja)/.test(tx) && /7809600075/.test(tx), tx);
  ok('cabe', await sinDesborde(p)); await fu.scrollIntoViewIfNeeded(); await foto(p, `85-facturar-unidades-${w}`);
  if (!m) {
    await fu.locator('.cli-ped b').first().click(); await p.waitForSelector('#modal.open');
    ok('la ficha también, y no suma cajas con unidades', /5 un\./.test(await p.innerText('#mp-prods')) && /1 caja \+ 14 un\. en total/.test((await p.innerText('#mp-prods')).replace(/\s+/g, ' ')), await p.innerText('#mp-prods')); await foto(p, '86-ficha-unidades');
    const cop = await p.evaluate(async () => { let t = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async x => { t = x; } }, configurable: true }); copiarParaFacturar(); await new Promise(r => setTimeout(r, 50)); return t; });
    ok('lo que se copia para facturar dice unidades', /5 unidades × Scoopable/.test(cop) && /1 caja × Açaí Puro/.test(cop) && /9 unidades × Strong Chocolate Barra 40 gr/.test(cop) && !/unidades × [^\n]*Caja x/.test(cop), cop);
    ok('el pedido de una barra a mano parte en caja', await p.evaluate(() => { const d = medDe('wz', 'Strong Chocolate Barra 40 gr – Caja x12'); const c = CTX.wz.canalWeb; CTX.wz.canalWeb = () => true; const w = [medDe('wz', 'Strong Chocolate Barra 40 gr – Caja x12'), medDe('wz', 'Scoopable Açaí Nativo 500 ml')]; CTX.wz.canalWeb = c; return [d, ...w].join(); }) === 'caja,caja,unidad');
  }
  ok('sin errores', !p.errores.length, p.errores); await p.context().close();
}
p = await pagina(1360, 860); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await p.waitForSelector('.lat-item[data-sec=repartos]', { state: 'visible' });
await p.click('.lat-item:has-text("Portal de clientes")'); await p.click('#ptv-links'); await p.waitForSelector('#lk-lista .lk');
ok('la lista de links lo dice', /unidad o caja/.test(await lk('Atiende Jessie').innerText()) && !/unidad o caja/.test(await lk('Atiende Gabriela').innerText()));
await lk('Atiende Gabriela').getByRole('button', { name: 'Editar datos' }).click(); ok('viene apagado en los demás', !(await p.isChecked('#lk-unidad'))); await p.check('#lk-unidad'); await foto(p, '87-link-unidad'); await p.click('#lk-guardar'); await p.waitForTimeout(400);
ok('se puede encender en otro link', db.tablas.portal_links[0].por_unidad === true && db.tablas.portal_links[0].reparto_id === 2); ok('sin errores', !p.errores.length, p.errores); await p.context().close();

// sin el SQL de la v83, el panel no ofrece ni manda lo nuevo
nueva(); db.tablas.repartos.forEach(x => { delete x.maneja_stock; delete x.inventario_en; }); db.tablas.portal_links.forEach(x => { delete x.stock_visible; delete x.reparto_id; delete x.por_unidad; });
db.columnas = { repartos: ['encargado', 'bodega_id', 'camion', 'activo', 'codigo', 'propio'], portal_links: ['nombre', 'atiende', 'zona', 'bodega_id', 'catalogo', 'activo', 'slug'] };
p = await pagina(1360, 860); await p.goto(SITIO + 'admin.html'); await p.fill('#login-pass, input[type=password]', 'clave'); await p.keyboard.press('Enter'); await p.waitForSelector('.lat-item[data-sec=repartos]', { state: 'visible' });
await p.click('.lat-item[data-sec=repartos]'); await p.waitForSelector('#rp-lista .lk'); await rj('Jessie').getByRole('button', { name: 'Editar' }).click(); ok('sin el SQL no aparece la casilla', !(await p.locator('#rp-stock').count())); await p.fill('#rp-enc', 'Jessie P'); await p.click('#rp-guardar'); await p.waitForTimeout(400); ok('y se guarda como siempre', db.tablas.repartos[2].encargado === 'Jessie P');
await p.context().close();

await nav.close();
console.log(`\n${bien} bien · ${mal.length} mal`);
process.exit(mal.length ? 1 : 0);
