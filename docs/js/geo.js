// Geometria pura, sem dependência do mapa. Medidas em SIRGAS 2000 / UTM 23S (EPSG:31983).

const A = 6378137, F = 1 / 298.257222101, K0 = 0.9996, LON0 = -45 * Math.PI / 180;
const E2 = F * (2 - F), EP2 = E2 / (1 - E2);
const M1 = 1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256;
const M2 = 3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024;
const M3 = 15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024;
const M4 = 35 * E2 ** 3 / 3072;

/** lon/lat em graus -> [E, N] em metros. Erro abaixo de 1 cm dentro da cidade. */
export function utm([lon, lat]) {
  const f = lat * Math.PI / 180, s = Math.sin(f), c = Math.cos(f), t = Math.tan(f) ** 2;
  const n = A / Math.sqrt(1 - E2 * s * s), k = EP2 * c * c, a = (lon * Math.PI / 180 - LON0) * c;
  const m = A * (M1 * f - M2 * Math.sin(2 * f) + M3 * Math.sin(4 * f) - M4 * Math.sin(6 * f));
  const x = K0 * n * (a + (1 - t + k) * a ** 3 / 6 + (5 - 18 * t + t * t + 72 * k - 58 * EP2) * a ** 5 / 120) + 500000;
  const y = K0 * (m + n * Math.tan(f) * (a * a / 2 + (5 - t + 9 * k + 4 * k * k) * a ** 4 / 24
    + (61 - 58 * t + t * t + 600 * k - 330 * EP2) * a ** 6 / 720)) + 10000000;
  return [x, y];
}

/** Ponto a `r` metros de `c` no azimute `ang` (radianos). Boa até dezenas de km. */
function destino([lon, lat], r, ang) {
  const R = 6371008.8, d = r / R, f = lat * Math.PI / 180, l = lon * Math.PI / 180;
  const f2 = Math.asin(Math.sin(f) * Math.cos(d) + Math.cos(f) * Math.sin(d) * Math.cos(ang));
  const l2 = l + Math.atan2(Math.sin(ang) * Math.sin(d) * Math.cos(f), Math.cos(d) - Math.sin(f) * Math.sin(f2));
  return [l2 * 180 / Math.PI, f2 * 180 / Math.PI];
}

export function circulo(c, r, n = 96) {
  // corrige o raio para que a distância em UTM seja exatamente r em cada direção
  const o = utm(c), an = [];
  for (let i = 0; i < n; i++) {
    const ang = 2 * Math.PI * i / n, p = destino(c, r, ang);
    an.push(destino(c, r * r / dist(o, utm(p)), ang));
  }
  an.push(an[0]);
  return { type: 'Polygon', coordinates: [an] };
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distância em linha reta, em metros, entre dois pontos lon/lat. */
export const distancia = (a, b) => dist(utm(a), utm(b));

/** Lista de polígonos (cada um é uma lista de anéis) de Polygon ou MultiPolygon. */
export const poligonos = g => g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates
  : g.type === 'GeometryCollection' ? g.geometries.flatMap(poligonos) : [];

function noAnel(p, r) {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
export const contem = (g, p) => poligonos(g).some(pol => noAnel(p, pol[0]) && !pol.slice(1).some(h => noAnel(p, h)));

export function caixa(g) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  const v = c => typeof c[0] === 'number'
    ? (b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]) : c.forEach(v);
  g.type === 'GeometryCollection' ? g.geometries.forEach(x => v(x.coordinates)) : v(g.coordinates);
  return b;
}
export const unirCaixas = l => l.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

function aoSegmento(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy;
  const t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Metros do ponto até a borda do polígono (0 só em cima da linha). */
export function ateBorda(g, p) {
  const o = utm(p);
  let m = Infinity;
  for (const pol of poligonos(g)) for (const r of pol) {
    let a = utm(r[0]);
    for (let i = 1; i < r.length; i++) { const b = utm(r[i]); m = Math.min(m, aoSegmento(o, a, b)); a = b; }
  }
  return m;
}
/** Metros até a linha mais próxima de LineString/MultiLineString, ou até o ponto. */
export function ateGeometria(g, p) {
  if (g.type === 'Point') return distancia(g.coordinates, p);
  if (/Polygon/.test(g.type)) return contem(g, p) ? 0 : ateBorda(g, p);
  const o = utm(p), ls = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
  let m = Infinity;
  for (const l of ls) for (let i = 1; i < l.length; i++) m = Math.min(m, aoSegmento(o, utm(l[i - 1]), utm(l[i])));
  return m;
}

const areaAnel = r => { let s = 0; for (let i = 1; i < r.length; i++) s += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; return s / 2; };
export function area(g) {
  return poligonos(g).reduce((s, pol) => s + pol.reduce((q, r, i) => q + (i ? -1 : 1) * Math.abs(areaAnel(r.map(utm))), 0), 0);
}
export const comprimento = l => l.slice(1).reduce((s, p, i) => s + distancia(l[i], p), 0);

/** Área exata da interseção entre polígono e círculo, somada aresta por aresta (m²). */
export function areaNoCirculo(g, c, r) {
  const o = utm(c);
  const setor = (a, b) => r * r / 2 * Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
  const aresta = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy;
    if (!q) return 0;
    const h = (a[0] * dx + a[1] * dy) / q, disc = h * h - (a[0] ** 2 + a[1] ** 2 - r * r) / q;
    const na = Math.hypot(...a) <= r, nb = Math.hypot(...b) <= r;
    if (na && nb) return (a[0] * b[1] - a[1] * b[0]) / 2;
    if (disc <= 0) return setor(a, b);
    const s = Math.sqrt(disc), t1 = -h - s, t2 = -h + s, pt = t => [a[0] + t * dx, a[1] + t * dy];
    if (t1 >= 1 || t2 <= 0) return setor(a, b);
    const p = na ? a : pt(Math.max(0, t1)), w = nb ? b : pt(Math.min(1, t2));
    return (na ? 0 : setor(a, p)) + (p[0] * w[1] - p[1] * w[0]) / 2 + (nb ? 0 : setor(w, b));
  };
  let tot = 0;
  for (const pol of poligonos(g)) pol.forEach((an, i) => {
    const q = an.map(utm).map(p => [p[0] - o[0], p[1] - o[1]]);
    let s = 0;
    for (let k = 1; k < q.length; k++) s += aresta(q[k - 1], q[k]);
    tot += (i ? -1 : 1) * Math.abs(s);
  });
  return tot;
}

/** TopoJSON -> Map(id -> {geometry, properties}). Quantização desfeita uma vez por arco. */
export function lerTopo(t, nome) {
  const { scale: [kx, ky], translate: [tx, ty] } = t.transform;
  t._arcos ||= t.arcs.map(a => { let x = 0, y = 0; return a.map(d => [(x += d[0]) * kx + tx, (y += d[1]) * ky + ty]); });
  const anel = ids => {
    const out = [];
    for (const i of ids) {
      const p = i >= 0 ? t._arcos[i] : t._arcos[~i].slice().reverse();
      for (let k = out.length ? 1 : 0; k < p.length; k++) out.push(p[k]);
    }
    return out;
  };
  return new Map(t.objects[nome].geometries.map(g => [g.id, {
    properties: g.properties,
    geometry: { type: g.type, coordinates: g.type === 'Polygon' ? g.arcs.map(anel) : g.arcs.map(p => p.map(anel)) },
  }]));
}

/** Índice em grade para achar polígonos por ponto sem varrer todos. */
export class Grade {
  constructor(itens, n = 72) {
    this.b = unirCaixas(itens.map(i => i.caixa)); this.n = n; this.cel = Array.from({ length: n * n }, () => []);
    for (const it of itens) for (const pol of poligonos(it.geometry)) {
      const c = caixa({ type: 'Polygon', coordinates: pol }), [x0, y0] = this._c(c[0], c[1]), [x1, y1] = this._c(c[2], c[3]);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const l = this.cel[y * n + x]; if (l.at(-1) !== it) l.push(it); }
    }
  }
  _c(x, y) {
    const [a, b, c, d] = this.b, n = this.n, k = v => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
    return [k((x - a) / (c - a)), k((y - b) / (d - b))];
  }
  em(p) {
    const [a, b, c, d] = this.b;
    if (p[0] < a || p[0] > c || p[1] < b || p[1] > d) return undefined;
    const [x, y] = this._c(...p);
    return this.cel[y * this.n + x].find(i => p[0] >= i.caixa[0] && p[0] <= i.caixa[2] && p[1] >= i.caixa[1] && p[1] <= i.caixa[3] && contem(i.geometry, p));
  }
}
