// Una base de datos de mentira para probar sin tocar la real. Responde como
// la API de Supabase (PostgREST) a lo que usan el Worker y las pantallas:
// filtros, orden, límite, alta, cambio y borrado. Vive en memoria.
//
// `columnas` permite declarar qué columnas tiene una tabla: escribir una que
// no está devuelve el mismo error 400 que la base real, para probar qué pasa
// cuando un SQL todavía no se corre.

const partirLista = t => {
  const out = []; let nivel = 0, com = false, act = '';
  for (const c of t) {
    if (c === '"') com = !com;
    if (!com && c === '(') nivel++;
    if (!com && c === ')') nivel--;
    if (c === ',' && !nivel && !com) { out.push(act); act = ''; continue; }
    act += c;
  }
  if (act !== '') out.push(act);
  return out.map(x => x.replace(/^"|"$/g, ''));
};
const comparar = (a, b) => {
  const na = Number(a), nb = Number(b);
  if (a !== '' && b !== '' && a != null && !isNaN(na) && !isNaN(nb)) return na - nb;
  return String(a ?? '').localeCompare(String(b ?? ''));
};
function cumple(valor, cond) {
  let no = false, c = cond;
  if (c.startsWith('not.')) { no = true; c = c.slice(4); }
  const i = c.indexOf('.'), op = c.slice(0, i), arg = c.slice(i + 1);
  let r;
  if (op === 'eq')       r = valor != null && String(valor) === arg;
  else if (op === 'neq') r = valor != null && String(valor) !== arg;
  else if (op === 'in')  r = valor != null && partirLista(arg.replace(/^\(|\)$/g, '')).includes(String(valor));
  else if (op === 'is')  r = arg === 'null' ? valor == null : String(valor) === arg;
  else if (op === 'gte') r = valor != null && comparar(valor, arg) >= 0;
  else if (op === 'lte') r = valor != null && comparar(valor, arg) <= 0;
  else if (op === 'gt')  r = valor != null && comparar(valor, arg) > 0;
  else if (op === 'lt')  r = valor != null && comparar(valor, arg) < 0;
  else throw new Error('operador sin simular: ' + cond);
  return no ? !r : r;
}
// Las dos reglas de la base real que tocan los documentos.
function reglaRota(tabla, f, tablas) {
  if (tabla === 'pedidos' && f.tipo && f.tipo !== 'venta' && String(f.factura_num || '').trim())
    return 'new row for relation "pedidos" violates check constraint "pedidos_cortesia_sin_factura"';
  if (tabla === 'bod_movimientos' && f.motivo_id && !String(f.doc || '').trim() &&
      (tablas.bod_motivos || []).some(m => String(m.id) === String(f.motivo_id) && m.es_venta))
    return 'una venta necesita número de factura';
  return '';
}
// v81 · un pedido se anula con su razón, y lo anulado no se retoma sin querer.
function reglaAnulado(antes, f) {
  if (f.estado === 'anulado' && !(String(f.anulado_razon || '').trim() && f.anulado_en))
    return { code: '23514', message: 'new row for relation "pedidos" violates check constraint "pedidos_anulado_con_razon"' };
  if (antes && antes.estado === 'anulado' && f.estado !== 'anulado' && f.anulado_en)
    return { code: 'P0001', message: 'Este pedido está anulado. Recarga la página; para retomarlo, reactívalo en la pestaña Anulados.' };
  return null;
}
// v81 · lo mismo que hacen las funciones de sql/v81-anular-y-stock.sql. Las de
// verdad se prueban aparte, en PostgreSQL.
const FUNCIONES = {
  vigentes(t, id) {
    const m = t.bod_movimientos, out = [];
    const bajar = (x, n) => { const r = m.find(y => y.revierte_a === x.id); if (r) bajar(r, n + 1); else if (n % 2 === 0) out.push(x); };
    m.filter(x => Number(x.pedido_id) === Number(id) && !x.revierte_a).forEach(x => bajar(x, 0));
    return out;
  },
  afuera(t, id) {
    const v = FUNCIONES.vigentes(t, id), n = {};
    v.forEach(x => { const k = [x.bodega_id, x.producto_id, x.medida].join(); n[k] = (n[k] || 0) + (x.tipo === 'salida' ? 1 : x.tipo === 'entrada' ? -1 : 0) * x.cantidad; });
    return v.some(x => x.tipo === 'traslado') || Object.values(n).some(x => x > 0.0001);
  },
  pedido_stock_salir(sim, { p_id, p_filas }) {
    const p = sim.tablas.pedidos.find(x => x.id === p_id);
    if (!p) throw new Error('Ese pedido ya no existe.');
    if (!['en-ruta', 'entregado', 'entregado-sin-facturar'].includes(p.estado) || FUNCIONES.afuera(sim.tablas, p_id)) return 0;
    const r = sim.pedir('POST', 'bod_movimientos', p_filas.map(f => ({ ...f, tipo: 'salida', bodega_destino_id: null, revierte_a: null, pedido_id: p_id })));
    if (r.status > 299) throw new Error(r.datos.message);
    return p_filas.length;
  },
  pedido_stock_volver(sim, { p_id, p_nota, p_quien }) {
    if (!FUNCIONES.afuera(sim.tablas, p_id)) return 0;
    const v = FUNCIONES.vigentes(sim.tablas, p_id);
    sim.pedir('POST', 'bod_movimientos', v.map(x => ({ fecha: new Date().toISOString().slice(0, 10), producto_id: x.producto_id, cantidad: x.cantidad, medida: x.medida,
      motivo_id: x.motivo_id, doc: x.doc, tipo: x.tipo === 'salida' ? 'entrada' : x.tipo === 'entrada' ? 'salida' : x.tipo,
      bodega_id: x.tipo === 'traslado' ? x.bodega_destino_id : x.bodega_id, bodega_destino_id: x.tipo === 'traslado' ? x.bodega_id : null,
      nota: 'Reverso: ' + p_nota, usuario: p_quien, pedido_id: p_id, revierte_a: x.id })));
    return v.length;
  },
  pedido_anular(sim, { p_id, p_razon, p_detalle, p_quien, p_nota_credito }) {
    const p = sim.tablas.pedidos.find(x => x.id === p_id);
    if (!p) throw new Error('Ese pedido ya no existe.');
    if (p.estado === 'anulado') throw new Error('Este pedido ya estaba anulado. Recarga la página.');
    const n = FUNCIONES.pedido_stock_volver(sim, { p_id, p_nota: `pedido #${p_id} anulado · ${p_razon}`, p_quien });
    Object.assign(p, { anulado_desde: p.estado, estado: 'anulado', anulado_en: new Date().toISOString(), anulado_por: p_quien, anulado_razon: p_razon,
      anulado_detalle: p_detalle || null, nota_credito: p_nota_credito || null, ruta_id: null, carga: null, cargado_en: null,
      devuelto_tipo: null, devuelto_motivo: null, devuelto_en: null });
    return n;
  },
  // v83 · lo mismo que hacen las de sql/v83-bodega-propia.sql.
  reparto_inventario(sim, { p_reparto, p_lineas, p_quien }) {
    const r = sim.tablas.repartos.find(x => x.id === p_reparto);
    if (!r || !r.maneja_stock || !r.bodega_id) throw new Error('Este link no maneja el stock de una bodega.');
    if (!p_lineas.length) throw new Error('No hay ningún producto contado.');
    if (new Set(p_lineas.map(l => l.id)).size !== p_lineas.length || p_lineas.some(l => !(l.contado >= 0) || !sim.tablas.bod_productos.some(p => p.id === l.id)))
      throw new Error('Hay un producto o una cantidad que no se entiende. Recarga la página y vuelve a contar.');
    const movidos = p_lineas.filter(l => Math.abs(sim.saldo(r.bodega_id, l.id).saldo - l.visto) > 0.0005).map(l => l.id);
    if (movidos.length) return { ok: false, movidos };
    const t = n => String(n).replace('.', ','), con = p_lineas.filter(l => l.contado !== l.visto);
    const doc = `Inventario ${sim.tablas.bod_bodegas.find(b => b.id === r.bodega_id).nombre} ${new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago' })}`;
    if (con.length) sim.pedir('POST', 'bod_movimientos', con.map(l => ({ fecha: new Date().toISOString().slice(0, 10), tipo: 'ajuste', producto_id: l.id, bodega_id: r.bodega_id,
      bodega_destino_id: null, cantidad: Math.round((l.contado - l.visto) * 1000) / 1000, medida: 'unidad', motivo_id: null, doc, nota: `antes ${t(l.visto)} → contado ${t(l.contado)}`,
      usuario: p_quien, pedido_id: null, revierte_a: null })));
    r.inventario_en = new Date().toISOString();
    return { ok: true, contados: p_lineas.length, cambios: con.length };
  },
  reparto_alertas(sim, { p_reparto, p_filas }) {
    const r = sim.tablas.repartos.find(x => x.id === p_reparto);
    if (!r || !r.maneja_stock || !r.bodega_id) throw new Error('Este link no maneja el stock de una bodega.');
    const t = sim.tablas;
    p_filas.forEach(f => {
      t.bod_minimos = t.bod_minimos.filter(m => !(m.bodega_id === r.bodega_id && m.producto_id === f.id));
      if (f.minimo > 0) t.bod_minimos.push({ id: sim.id('bod_minimos'), bodega_id: r.bodega_id, producto_id: f.id, minimo: f.minimo });
      sim.saldo(r.bodega_id, f.id).minimo = f.minimo > 0 ? f.minimo : null;
    });
    return t.bod_minimos.filter(m => m.bodega_id === r.bodega_id).length;
  }
};
// v82 · la regla que mantiene iguales el nombre y el chofer de una ruta.
const simple = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
function choferAlDia(tablas, antes, f) {
  if (!simple(f.chofer)) f.chofer_id = null;
  else if (antes ? simple(f.chofer) !== simple(antes.chofer) && f.chofer_id === antes.chofer_id : f.chofer_id == null)
    f.chofer_id = ((tablas.repartos || []).find(r => r.activo !== false && !r.propio && simple(r.encargado) === simple(f.chofer)) || { id: null }).id;
}
const RESERVADAS = new Set(['select', 'order', 'limit', 'offset', 'or', 'on_conflict']);

export class Sim {
  constructor(tablas, { columnas = {}, omision = {}, unicas = {} } = {}) {
    Object.assign(this, { tablas, columnas, unicas, bitacora: [], caida: false,
      omision: { bod_rutas: { estado: 'armada', chofer: '', chofer_id: null, notas: '', cerrada: null, resultado: null, salio_en: null }, ...omision } });
    this.sig = {};
    // La vista de verdad cruza todas las bodegas con todos los productos: lo
    // que nunca se ha tenido también aparece, en cero.
    if (tablas.bod_saldos && tablas.bod_bodegas && tablas.bod_productos)
      tablas.bod_bodegas.forEach(b => tablas.bod_productos.forEach(p => this.saldo(b.id, p.id)));
  }
  saldo(bod, prod) {
    const t = this.tablas.bod_saldos, p = this.tablas.bod_productos.find(x => x.id === prod) || {};
    let f = t.find(x => x.bodega_id === bod && x.producto_id === prod);
    if (!f) t.push(f = { bodega_id: bod, producto_id: prod, saldo: 0, minimo: null, unidades_caja: p.unidades_caja || 1 });
    f.producto_activo = p.activo !== false;
    return f;
  }
  // Un movimiento nuevo mueve el saldo, como la vista de verdad.
  mover(m) {
    if (!this.tablas.bod_saldos) return;
    const p = this.tablas.bod_productos.find(x => x.id === m.producto_id) || {}, q = Number(m.cantidad) * (m.medida === 'unidad' ? 1 : p.unidades_caja || 1);
    const sumar = (b, n) => { const f = this.saldo(b, m.producto_id); f.saldo = Math.round((Number(f.saldo) + n) * 1000) / 1000; };
    if (m.tipo === 'entrada') sumar(m.bodega_id, Math.abs(q));
    else if (m.tipo === 'ajuste') sumar(m.bodega_id, q);
    else { sumar(m.bodega_id, -Math.abs(q)); if (m.tipo === 'traslado') sumar(m.bodega_destino_id, Math.abs(q)); }
  }
  id(t) {
    this.sig[t] = Math.max(this.sig[t] || 0, ...this.tablas[t].map(f => Number(f.id) || 0)) + 1;
    return this.sig[t];
  }
  // { status, datos } para una ruta «tabla?filtros»
  pedir(metodo, ruta, cuerpo) {
    const [tabla, q = ''] = ruta.split(/\?(.*)/s);
    this.bitacora.push({ metodo, ruta, cuerpo });
    if (tabla.startsWith('rpc/')) {
      const fn = tabla.slice(4);
      if (!FUNCIONES[fn] || (this.sinFunciones)) return { status: 404, datos: { code: 'PGRST202', message: `Could not find the function public.${fn}` } };
      try { return { status: 200, datos: FUNCIONES[fn](this, cuerpo) }; } catch (e) { return { status: 400, datos: { code: 'P0001', message: e.message } }; }
    }
    if (!this.tablas[tabla]) return { status: 404, datos: { code: 'PGRST205', message: `Could not find the table 'public.${tabla}'` } };
    const ps = new URLSearchParams(q);
    const filas = this.tablas[tabla].filter(f => {
      for (const [k, v] of ps) {
        if (k === 'or') {
          const alguna = partirLista(v.replace(/^\(|\)$/g, '')).some(x => { const i = x.indexOf('.'); return cumple(f[x.slice(0, i)], x.slice(i + 1)); });
          if (!alguna) return false;
        } else if (!RESERVADAS.has(k) && !cumple(f[k], v)) return false;
      }
      return true;
    });
    const mala = c => { const cols = this.columnas[tabla]; return cols && Object.keys(c).find(k => !cols.includes(k)); };
    if (metodo === 'GET') {
      let out = filas.slice();
      if (ps.get('order')) out.sort((a, b) => {
        for (const o of ps.get('order').split(',')) {
          const [c, dir] = o.split('.'); const r = comparar(a[c], b[c]);
          if (r) return dir === 'desc' ? -r : r;
        }
        return 0;
      });
      const d = Number(ps.get('offset')) || 0, l = ps.get('limit') ? Number(ps.get('limit')) : Infinity;
      out = out.slice(d, d + l);
      const sel = ps.get('select');
      if (sel && sel !== '*') out = out.map(f => Object.fromEntries(sel.split(',').map(c => [c, f[c] === undefined ? null : f[c]])));
      return { status: 200, datos: JSON.parse(JSON.stringify(out)) };
    }
    if (metodo === 'POST') {
      const nuevas = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]).map(c => ({ ...c }));
      for (const c of nuevas) {
        const m = mala(c);
        if (m) return { status: 400, datos: { code: 'PGRST204', message: `Could not find the '${m}' column of '${tabla}' in the schema cache` } };
        const rota = reglaRota(tabla, c, this.tablas);
        if (rota) return { status: 400, datos: { code: '23514', message: rota } };
        for (const u of this.unicas[tabla] || [])
          if (c[u] && this.tablas[tabla].some(f => f[u] === c[u])) return { status: 409, datos: { code: '23505', message: `duplicate key value violates unique constraint "${tabla}_${u}_key"` } };
      }
      const creadas = nuevas.map(c => ({ id: this.id(tabla), created_at: new Date().toISOString(), ...(this.omision[tabla] || {}), ...c }));
      creadas.forEach((c, i) => { if (i) c.id = creadas[0].id + i; if (tabla === 'bod_rutas') choferAlDia(this.tablas, null, c); if (tabla === 'bod_movimientos') this.mover(c); this.tablas[tabla].push(c); });
      return { status: 201, datos: JSON.parse(JSON.stringify(creadas)) };
    }
    if (metodo === 'PATCH') {
      const m = mala(cuerpo);
      if (m) return { status: 400, datos: { code: 'PGRST204', message: `Could not find the '${m}' column` } };
      const rota = filas.map(f => reglaRota(tabla, { ...f, ...cuerpo }, this.tablas)).find(Boolean);
      if (rota) return { status: 400, datos: { code: '23514', message: rota } };
      const anul = tabla === 'pedidos' && filas.map(f => reglaAnulado(f, { ...f, ...cuerpo })).find(Boolean);
      if (anul) return { status: 400, datos: anul };
      filas.forEach(f => { const antes = { ...f }; Object.assign(f, JSON.parse(JSON.stringify(cuerpo))); if (tabla === 'bod_rutas') choferAlDia(this.tablas, antes, f); });
      return { status: 200, datos: JSON.parse(JSON.stringify(filas)) };
    }
    if (metodo === 'DELETE') {
      this.tablas[tabla] = this.tablas[tabla].filter(f => !filas.includes(f));
      // como el `on delete set null` de pedidos.link_id
      if (tabla === 'portal_links' && this.tablas.pedidos)
        this.tablas.pedidos.forEach(p => { if (filas.some(l => l.id === p.link_id)) p.link_id = null; });
      if (tabla === 'repartos') ['portal_links', 'pedidos'].forEach(t => (this.tablas[t] || []).forEach(f => { if (filas.some(r => r.id === f.reparto_id)) f.reparto_id = null; }));
      return { status: 200, datos: [] };
    }
    return { status: 405, datos: {} };
  }
  // Reemplaza a `fetch` dentro del Worker.
  fetch = async (url, init = {}) => {
    if (this.caida) throw new TypeError('fetch failed');
    const ruta = decodeURI(String(url).split('/rest/v1/')[1]);
    const r = this.pedir((init.method || 'GET').toUpperCase(), ruta, init.body ? JSON.parse(init.body) : undefined);
    const minimo = r.status < 300 && /minimal/.test((init.headers || {}).Prefer || '');
    return new Response(minimo ? null : JSON.stringify(r.datos), { status: minimo ? 204 : r.status, headers: { 'Content-Type': 'application/json' } });
  };
}
