// v79 · El menú es el mismo bloque en las seis pantallas de oficina. Si se
// cambia en una y no en las otras, esto lo dice:  node pruebas/prueba_menu.mjs
import { readFileSync } from 'node:fs';
const P = ['admin', 'bodega', 'compras', 'kpi', 'maquinas', 'planner'];
const leer = f => readFileSync(new URL(`../${f}.html`, import.meta.url), 'utf8');
const corte = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); return i < 0 || j < 0 ? null : s.slice(i, j + b.length); };
const PARTES = { estilos: ['/* ══ MENÚ COMÚN (v79)', '/* ══ fin del menú común ══ */'], script: ['  <!-- ══ MENÚ COMÚN (v79) ══', '  })();\n  </script>\n'] };
let mal = 0;
for (const [n, [a, b]] of Object.entries(PARTES)) {
  const base = corte(leer(P[0]), a, b);
  for (const f of P) { const x = corte(leer(f), a, b); if (!x || x !== base) { mal++; console.log(`  ✗ ${f}.html: ${n} del menú ${x ? 'distintos a los de admin.html' : 'no están'}`); } }
}
for (const f of P) if (/class="(modbar|secbar)"/.test(leer(f))) { mal++; console.log(`  ✗ ${f}.html todavía trae un menú antiguo`); }
console.log(mal ? `${mal} mal` : 'El menú es igual en las seis pantallas');
process.exit(mal ? 1 : 0);
