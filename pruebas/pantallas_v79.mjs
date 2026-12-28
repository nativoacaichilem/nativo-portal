// v79 · Las pantallas en un navegador de verdad, contra el Worker y una base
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
ok('y nadie lo tiene asignado: lo elige la oficina', nuevo.reparto_id == null && !lista.some(x => x.id === nuevo.id));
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
ok('cada pedido dice quién lo entrega', await quien('Local sin zona').inputValue() === '' && await quien('Café Ola Norte').inputValue() === '3' && await quien('Traslado · Almafrigo').count() === 0);
await quien('Local sin zona').selectOption('2');
await p.waitForFunction(() => /lo entrega Gabriela Ferrell\. Ya lo ve en su link/.test(document.body.innerText));
ok('se asigna a mano desde la fila', ped('Local sin zona').reparto_id === 2);
await quien('Local sin zona').selectOption('');
await p.waitForFunction(() => /Local sin zona: lo entregamos nosotros/.test(document.body.innerText));
ok('y se devuelve igual', ped('Local sin zona').reparto_id === null);
await p.click('.ptab:has-text("Por despachar")');
const grupos = await p.$$eval('#tbody tr.grupo', x => x.map(e => e.textContent.trim().replace(/\s+/g, ' ')));
ok('Por despachar separa lo de cada reparto', grupos.some(g => /Reparto de Jessie3/.test(g)) && grupos.some(g => /Reparto de Gabriela Ferrell1/.test(g)) && grupos.some(g => /Reparto de Toño1/.test(g)), grupos);
ok('y lo nuestro sigue por día y camión', grupos.some(g => /sin camión|Sin día/.test(g)));
await foto(p, '11-panel-por-despachar', { fullPage: true });
await p.selectOption('#sel-reparto select', 'propio');
ok('filtra solo lo nuestro', !(await p.textContent('#tbody')).includes('Hostal Punta de Lobos') && (await p.textContent('#tbody')).includes('Mercado Verde'));
await p.selectOption('#sel-reparto select', '');
await p.click('.ptab:has-text("En ruta")');
ok('dice quién lo puso en ruta', /🛵 Jessie · hoy/.test(await p.textContent('#tbody')), await p.textContent('#tbody'));
await p.click('.ptab:has-text("Entregados")');
ok('avisa lo entregado sin descontar bodega', /Un pedido entregado por los repartos todavía no descuenta bodega/.test((await p.textContent('#aviso-rep')).replace(/\s+/g, ' ')), await p.textContent('#aviso-rep'));
await foto(p, '12-panel-entregados');
await p.click('#b-desc-rep');
await p.waitForFunction(() => /Bodega descontada en 1 pedido/.test(document.body.innerText));
const mv = db.tablas.bod_movimientos;
ok('descuenta de la bodega de ese reparto', mv.length === 1 && mv[0].bodega_id === 3 && mv[0].producto_id === 4 && mv[0].cantidad === 4 && mv[0].doc === '3680', mv);
ok('y el aviso se va', !(await p.textContent('#aviso-rep')).trim());
// guardar la tarjeta de un retiro de un reparto no le borra la zona
await p.click('.ptab:has-text("Por despachar")');
await p.locator('.fila-ped', { hasText: 'Muestra Hotel Las Dunas' }).locator('.cli-ped b').first().click();
await p.waitForSelector('#modal.open');
ok('la tarjeta dice quién lo reparte', /Lo reparte Jessie/.test(await p.textContent('#mp-seg')) && await p.inputValue('#mquien') === '3');
await p.selectOption('#mquien', '4');
await p.click('#bguardar'); await p.waitForSelector('#modal.open', { state: 'hidden' });
ok('guardar un retiro conserva su zona, y la tarjeta también asigna', ped('Muestra Hotel Las Dunas').zona === 'pichilemu' && ped('Muestra Hotel Las Dunas').reparto_id === 4);
ped('Muestra Hotel Las Dunas').reparto_id = 3; await p.evaluate(() => cargar()); await p.waitForTimeout(500);
// en lote, y con uno que va en un camión nuestro
await p.click('.ptab:has-text("Por despachar")');
ped('Mercado Verde').ruta_id = 77; await p.evaluate(() => cargar()); await p.waitForTimeout(500);
for (const e of ['Mercado Verde', 'Kiosko Caleta']) await p.locator('.fila-ped', { hasText: e }).locator('.td-check input').check();
ok('la barra de seleccionados ofrece quién entrega', (await p.$$eval('#ab-quien option', o => o.map(x => x.textContent).join('|'))) === '— Quién entrega —|🚚 Nosotros|🛵 Gabriela Ferrell|🛵 Jessie|🛵 Toño', await p.$$eval('#ab-quien option', o => o.map(x => x.textContent)));
await p.selectOption('#ab-quien', '4'); const nd0 = p.dialogos.length;
await p.click('#ab-btn'); await p.waitForTimeout(900);
ok('asigna varios de una vez y los saca de nuestro camión, preguntando', ped('Mercado Verde').reparto_id === 4 && ped('Mercado Verde').ruta_id === null && ped('Kiosko Caleta').reparto_id === 4 && p.dialogos.slice(nd0).some(d => /camión nuestro/.test(d)), p.dialogos.slice(nd0));
ped('Mercado Verde').reparto_id = null; ped('Kiosko Caleta').reparto_id = null; await p.evaluate(() => { deselTabla(); return cargar(); }); await p.waitForTimeout(400);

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

console.log('Panel · repartos');
await p.click('.lat-item[data-sec=repartos]');
await p.waitForSelector('#rp-lista .lk');
await p.waitForTimeout(400);
const jes = p.locator('#rp-lista .lk', { hasText: 'Jessie' });
ok('cada reparto con sus cuentas', /1Por documentar.*3Por despachar.*1En ruta.*1Entregados/.test((await jes.textContent()).replace(/\s+/g, ' ')), await jes.textContent());
ok('y cuándo lo abrió', /Lo abrió hoy/.test(await jes.textContent()));
ok('cada uno sale de su bodega', /Sale de Bodega Pichilemu/.test(await jes.textContent()) && /Sale de Bodega San Vicente/.test(await p.locator('#rp-lista .lk', { hasText: 'Gabriela' }).textContent()));
ok('avisa a quién le falta el stock de partida', /Bodega Sur de Chile \(Toño\)/.test(await p.textContent('#rp-avisos')) && !/Bodega San Vicente \(/.test(await p.textContent('#rp-avisos')), await p.textContent('#rp-avisos'));
ok('sin avisos de zonas: se elige a mano', !/zona/i.test(await p.textContent('#rp-avisos')) && !/zona/i.test(await p.textContent('#rp-lista')), await p.textContent('#rp-avisos'));
ok('lo nuestro es todo lo que no tiene a otra persona', /Todo lo que no tiene a otra persona/.test(await p.locator('#rp-lista .lk', { hasText: 'Nosotros' }).textContent()));
await foto(p, '16-panel-repartos', { fullPage: true });
await p.click('#rp-crear');
ok('crear un reparto no pide zonas', !(await p.$('.rp-zonas')));
await foto(p, '17-panel-crear-reparto');
await p.click('.lk-form >> text=Cancelar');
const cod = db.tablas.repartos[2].codigo;
await jes.getByRole('button', { name: 'Cambiar link' }).click();
await p.waitForFunction(() => /Link cambiado/.test(document.body.innerText));
ok('cambiar el link', db.tablas.repartos[2].codigo !== cod && /^[0-9a-f]{32}$/.test(db.tablas.repartos[2].codigo));
await jes.getByRole('button', { name: 'Desactivar' }).click();
await p.waitForFunction(() => /Reparto desactivado/.test(document.body.innerText));
await p.click('.lat-item:has-text("Pedidos")'); await p.waitForSelector('.fila-ped');
await p.waitForTimeout(500);
await p.click('.ptab:has-text("Por despachar")');
ok('desactivado, sus pedidos vuelven a la lista normal', !/Reparto de Jessie/.test(await p.textContent('#tbody')) && /Hostal Punta de Lobos/.test(await p.textContent('#tbody')));
ok('la ruta sigue abriendo', await (async () => { await p.click('.lat-item:has-text("Rutas")'); await p.waitForTimeout(300); return p.isVisible('#page-rutas'); })());
ok('zonas sigue abriendo, con San Vicente en las comunas', await (async () => { await p.click('#lat-mas'); await p.click('.lat-item:has-text("Zonas y comunas")'); await p.waitForTimeout(300); return /san vicente/.test(await p.textContent('#zn-comunas')); })());
ok('sin errores', !p.errores.length, p.errores);
await p.context().close();

p = await pagina(390, 844, true);
await p.goto(SITIO + 'admin.html#repartos'); await p.waitForTimeout(500);
ok('sin haber entrado no dice que la sesión expiró', !/expiró/.test(await p.textContent('#lerr')) && await p.isVisible('#login'));
await entrar('#repartos'); await p.waitForSelector('#rp-lista .lk'); await p.waitForTimeout(600);
ok('al entrar, Repartos trae sus cuentas', /[1-9]\d*Por despachar/.test((await p.locator('#rp-lista .lk', { hasText: 'Toño' }).textContent()).replace(/\s+/g, ' ')), await p.locator('#rp-lista .lk', { hasText: 'Toño' }).textContent());
ok('repartos en el celular no se desborda', await sinDesborde(p));
await foto(p, '18-panel-repartos-celular');
await p.context().close();

// ══ Por documentar ══
console.log('Por documentar: todo sale con su papel');
nueva();
p = await pagina(1360, 900);
await entrar('#pedidos');
const filaDe = e => p.locator('.fila-ped', { hasText: e });
const tabs = async () => (await p.$$eval('#ped-tabs button', x => x.map(b => b.textContent.replace(/\s+/g, ' ').trim()))).join('|');
ok('ventas, muestras, traslados y tareas esperan juntos', await tabs() === 'Por documentar7|Por despachar7|En ruta1|Devueltos0|Entregados1', await tabs());
ok('por orden de llegada', (await p.$$eval('.fila-ped .cli-ped > b', x => x.map(b => b.textContent))).slice(0, 3).join('|') === 'Degustación Feria Vitacura|Gimnasio Tagua|Café Ola Norte');
ok('a la venta le pide factura y al resto guía', await filaDe('Gimnasio Tagua').getByPlaceholder('N° factura').count() === 1 && await filaDe('Degustación').getByPlaceholder('N° guía').count() === 1 &&
  await filaDe('Traslado · Almafrigo').getByPlaceholder('N° guía').count() === 1);
ok('«No lleva guía» solo en la tarea', await p.getByRole('button', { name: 'No lleva guía' }).count() === 1 && await filaDe('Buscar etiquetas').getByRole('button', { name: 'No lleva guía' }).count() === 1);
await filaDe('Degustación').getByPlaceholder('N° guía').fill('90'); await p.keyboard.press('Enter');
await p.waitForFunction(() => /guía N° 90\. Pasó a Por despachar/.test(document.body.innerText));
ok('la guía se guarda en su columna y no toca la factura', ped('Degustación Feria Vitacura').guia_num === '90' && ped('Degustación Feria Vitacura').factura_num === '' && ped('Degustación Feria Vitacura').estado === 'pendiente');
await filaDe('Gimnasio Tagua').getByPlaceholder('N° factura').fill('3710'); await filaDe('Gimnasio Tagua').getByTitle('Poner factura').click();
await p.waitForFunction(() => /factura N° 3710\. Pasó a Por despachar/.test(document.body.innerText));
ok('la factura sigue como siempre', ped('Gimnasio Tagua').factura_num === '3710' && ped('Gimnasio Tagua').estado === 'facturado');
await filaDe('Buscar etiquetas').getByRole('button', { name: 'No lleva guía' }).click();
await p.waitForFunction(() => /no lleva guía/.test(document.body.innerText));
ok('la tarea pasa sin guía', ped('Buscar etiquetas en la imprenta').sin_guia === true && await tabs() === 'Por documentar4|Por despachar10|En ruta1|Devueltos0|Entregados1', await tabs());
await p.fill('#buscar', '90'); await p.waitForTimeout(150);
ok('se busca por N° de guía', /También en: ?Por despachar/.test(await p.textContent('#ped-otras')), await p.textContent('#ped-otras'));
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
ok('y en ruta queda en rojo', /Falta guía/.test(await filaDe('Traslado · Almafrigo').textContent()));
// al entregar, la guía queda en el libro de bodega
await p.click('.ptab:has-text("Por despachar")');
ok('la semana se abre en Por despachar', await p.isVisible('#card-semana'));
await foto(p, '21-panel-despachar');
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
nueva();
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
  ok(f + ': la barra lateral trae Repartos', await p.locator('.lat-item[data-sec=repartos]').textContent().then(t => /Repartos$/.test(t.trim())));
  if (f === 'bodega') {
    await p.evaluate(() => { const m = document.getElementById('mod-quien'); if (m) m.classList.remove('open'); });
    await p.click('#lat-mas'); await p.click('.lat-item:has-text("Bodegas y productos")'); await p.waitForTimeout(400);
    await foto(p, '19-bodega');
    ok('bodega: la tarjeta del portal quedó con la bodega del camión', (await p.$eval('#pc-general', s => s.value)) === '1' && !(await p.$('#pc-vendedoras')) && !(await p.$('#pc-pich')));
    ok('bodega: sin errores', !p.errores.length, p.errores);
  }
  await p.context().close();
}

await nav.close();
console.log(`\n${bien} bien · ${mal.length} mal`);
process.exit(mal.length ? 1 : 0);
