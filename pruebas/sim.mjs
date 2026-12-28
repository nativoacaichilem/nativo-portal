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
const RESERVADAS = new Set(['select', 'order', 'limit', 'offset', 'or', 'on_conflict']);

export class Sim {
  constructor(tablas, { columnas = {}, omision = {}, unicas = {} } = {}) {
    Object.assign(this, { tablas, columnas, omision, unicas, bitacora: [], caida: false });
    this.sig = {};
  }
  id(t) {
    this.sig[t] = Math.max(this.sig[t] || 0, ...this.tablas[t].map(f => Number(f.id) || 0)) + 1;
    return this.sig[t];
  }
  // { status, datos } para una ruta «tabla?filtros»
  pedir(metodo, ruta, cuerpo) {
    const [tabla, q = ''] = ruta.split(/\?(.*)/s);
    this.bitacora.push({ metodo, ruta, cuerpo });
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
      creadas.forEach((c, i) => { if (i) c.id = creadas[0].id + i; this.tablas[tabla].push(c); });
      return { status: 201, datos: JSON.parse(JSON.stringify(creadas)) };
    }
    if (metodo === 'PATCH') {
      const m = mala(cuerpo);
      if (m) return { status: 400, datos: { code: 'PGRST204', message: `Could not find the '${m}' column` } };
      const rota = filas.map(f => reglaRota(tabla, { ...f, ...cuerpo }, this.tablas)).find(Boolean);
      if (rota) return { status: 400, datos: { code: '23514', message: rota } };
      filas.forEach(f => Object.assign(f, JSON.parse(JSON.stringify(cuerpo))));
      return { status: 200, datos: JSON.parse(JSON.stringify(filas)) };
    }
    if (metodo === 'DELETE') {
      this.tablas[tabla] = this.tablas[tabla].filter(f => !filas.includes(f));
      // como el `on delete set null` de pedidos.link_id
      if (tabla === 'portal_links' && this.tablas.pedidos)
        this.tablas.pedidos.forEach(p => { if (filas.some(l => l.id === p.link_id)) p.link_id = null; });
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
