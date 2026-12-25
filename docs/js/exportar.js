// Exportações. Todo arquivo leva a origem e o aviso de que o limite é reconstruído.
import { poligonos } from './geo.js';
import { esc } from './formato.js';
import { idTexto } from './dados.js';
const AVISO = 'Limite reconstruído a partir de endereços (CNEFE 2022) e CEPs de 2018. Não é oficial. Dados sob ODbL: © colaboradores do OpenStreetMap; IBGE; Zimmermann (2019).';
const props = b => ({ id: idTexto(b.id), bairro: b.nome, distrito: b.distrito, distritos: b.distritos.map(([n, p]) => `${n} ${p}%`).join('; '), subprefeitura: b.subprefeitura, regiao: b.regiao, area_km2: b.area_km2, perimetro_km: b.perimetro_km, partes: b.partes, enderecos_cep: b.enderecos, enderecos_no_poligono: b.enderecos_no_poligono ?? null, latitude: b.ponto[1], longitude: b.ponto[0], evidencia: b.evidencia?.classe ?? null });
const r6 = g => JSON.parse(JSON.stringify(g, (_, v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v));

export const geojson = bs => JSON.stringify({ type: 'FeatureCollection', aviso: AVISO, features: bs.map(b => ({ type: 'Feature', id: idTexto(b.id), properties: props(b), geometry: r6(b.geometry) })) });
export function kml(bs) {
  const an = (r, t) => `<${t}><LinearRing><coordinates>${r.map(c => c.map(v => v.toFixed(6)).join(',')).join(' ')}</coordinates></LinearRing></${t}>`;
  const pol = p => `<Polygon>${an(p[0], 'outerBoundaryIs')}${p.slice(1).map(h => an(h, 'innerBoundaryIs')).join('')}</Polygon>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Bairros SP</name><description>${esc(AVISO)}</description><Style id="b"><LineStyle><color>ff007ae0</color><width>2</width></LineStyle><PolyStyle><color>551ca1f5</color></PolyStyle></Style>${bs.map(b =>
    `<Placemark><name>${esc(b.nome)}</name><styleUrl>#b</styleUrl><ExtendedData>${Object.entries(props(b)).filter(([, v]) => v != null).map(([k, v]) => `<Data name="${k}"><value>${esc(v)}</value></Data>`).join('')}</ExtendedData><MultiGeometry>${poligonos(b.geometry).map(pol).join('')}</MultiGeometry></Placemark>`).join('')}</Document></kml>`;
}
/** Ponto e vírgula e BOM: abre direto no Excel em português. Neutraliza fórmulas. */
export function csv(linhas) {
  if (!linhas.length) return '';
  const c = v => { let s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); if (/^[=+\-@\t]/.test(s) && !/^-?[\d,]+$/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const k = Object.keys(linhas[0]);
  return '\ufeff' + [k, ...linhas.map(l => k.map(x => l[x]))].map(l => l.map(c).join(';')).join('\r\n');
}
export const csvBairros = bs => csv(bs.map(props));

export function lerCsv(t) {
  t = t.replace(/^\ufeff/, ''); const sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const ls = []; let l = [], v = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true; else if (c === sep) { l.push(v); v = ''; } else if (c === '\n') { l.push(v.replace(/\r$/, '')); ls.push(l); l = []; v = ''; } else v += c;
  }
  if (v || l.length) { l.push(v); ls.push(l); }
  const [k, ...r] = ls; return r.filter(x => x.some(Boolean)).map(x => Object.fromEntries(k.map((n, i) => [n.trim(), (x[i] ?? '').replace(/^'(?=[=+\-@])/, '')])));
}

const VAZIO = { textContent: '' };
const NIVEL = { Point: 0, MultiPoint: 1, LineString: 1, MultiLineString: 2, Polygon: 2, MultiPolygon: 3 };
/** Confere todas as geometrias antes de qualquer desenho. */
function conferir(fs) {
  const f = fs.filter(x => x?.geometry);
  if (!f.length) throw new Error('O arquivo não tem nenhuma geometria.');
  const ok = (c, n) => n ? Array.isArray(c) && c.length > 0 && c.every(x => ok(x, n - 1)) : Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]);
  const graus = (c, n) => n ? c.every(x => graus(x, n - 1)) : Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90;
  const geos = f.flatMap(x => x.geometry.type === 'GeometryCollection' ? x.geometry.geometries || [] : [x.geometry]);
  for (const g of geos) {
    if (!(g?.type in NIVEL) || !ok(g.coordinates, NIVEL[g.type])) throw new Error('O arquivo tem uma geometria incompleta ou com coordenada inválida.');
    if (!graus(g.coordinates, NIVEL[g.type])) throw new Error('As coordenadas precisam estar em graus (WGS84).');
  }
  return { type: 'FeatureCollection', features: f.map(x => ({ type: 'Feature', properties: x.properties || {}, geometry: x.geometry })) };
}
/** "R$ 2.500,00", "2.500", "2500.5" -> número; vazio -> null; texto -> NaN */
export function numeroBr(v) {
  let s = String(v ?? '').replace(/R\$|\s|m²/gi, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? +s : NaN;
}

/** GeoJSON ou KML -> FeatureCollection. Lança erro com mensagem para a pessoa. */
export function lerGeo(nome, texto) {
  if (/\.kml$/i.test(nome) || /^\s*<\?xml|<kml/i.test(texto)) {
    const d = new DOMParser().parseFromString(texto, 'text/xml');
    if (d.querySelector('parsererror')) throw new Error('O KML está com erro de formatação.');
    const cs = e => e.textContent.trim().split(/\s+/).map(p => p.split(',').slice(0, 2).map(Number)), f = [];
    for (const m of d.getElementsByTagName('Placemark')) {
      const add = g => f.push({ type: 'Feature', properties: { nome: m.getElementsByTagName('name')[0]?.textContent || '' }, geometry: g });
      for (const p of m.getElementsByTagName('Polygon')) add({ type: 'Polygon', coordinates: [...p.getElementsByTagName('coordinates')].map(cs) });
      for (const l of m.getElementsByTagName('LineString')) add({ type: 'LineString', coordinates: cs(l.getElementsByTagName('coordinates')[0] || VAZIO) });
      for (const p of m.getElementsByTagName('Point')) add({ type: 'Point', coordinates: cs(p.getElementsByTagName('coordinates')[0] || VAZIO)[0] });
    }
    if (!f.length) throw new Error('O KML não tem pontos, linhas nem áreas.');
    return conferir(f);
  }
  let j; try { j = JSON.parse(texto); } catch { throw new Error('O arquivo não é um GeoJSON nem um KML válido.'); }
  const fs = j.type === 'FeatureCollection' ? j.features : j.type === 'Feature' ? [j] : j.coordinates ? [{ type: 'Feature', properties: {}, geometry: j }] : null;
  if (!fs?.length) throw new Error('O arquivo não tem nenhuma geometria.');
  return conferir(fs);
}
