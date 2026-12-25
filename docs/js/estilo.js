// Cartografia: um só conjunto de regras, com valores para claro e escuro.
export const TEMAS = {
  claro: {
    fundo: '#e9ece8', fora: '#dfe4e0', agua: '#a9c9d3', rio: '#8fb8c5', verde: '#b9d1ae', rua: '#ffffff', ruaBorda: '#c9cfca', via: '#ffffff', viaBorda: '#aeb8b2',
    trilho: '#8b9590', predio: '#d3d8d3', predio3d: '#dfe3df', texto: '#18241f', halo: '#ffffffd9', textoRua: '#55615b', textoAgua: '#3f7486',
    divisa: '#51635b', distrito: '#12342c', sub: '#12342c', sel: '#e07a00', selFundo: '#f5a11c', comp: '#0b6b5b', luz: '#ffffff',
    tons: h => [84, 79, 74, 88].map((l, i) => `hsl(${h[0]},${h[1] - i * 2}%,${l}%)`), opacidade: [.95, .82, .46, .3],
  },
  escuro: {
    fundo: '#141a18', fora: '#0e1312', agua: '#12303a', rio: '#1b4350', verde: '#1f3a2a', rua: '#4a5652', ruaBorda: '#161d1b', via: '#6a7873', viaBorda: '#141a18',
    trilho: '#7d8b86', predio: '#26302c', predio3d: '#38443f', texto: '#eef3f0', halo: '#0e1312d9', textoRua: '#b3beb9', textoAgua: '#7fb6c6',
    divisa: '#92a49c', distrito: '#d6e4dd', sub: '#d6e4dd', sel: '#ffb13d', selFundo: '#ff9f1a', comp: '#4fd0b5', luz: '#9fb0a9',
    tons: h => [24, 29, 20, 33].map((l, i) => `hsl(${h[0]},${Math.round(h[1] * .52) - i}%,${l}%)`), opacidade: [.95, .85, .55, .4],
  },
};
// petróleo, musgo, areia, barro, malva, ardósia
const MATIZES = [[174, 30], [92, 28], [44, 46], [18, 40], [318, 18], [214, 30]];

export const BASES = {
  mapa: { nome: 'Mapa', credito: 'OpenFreeMap © OpenMapTiles, dados do OpenStreetMap' },
  foto: { nome: 'Foto aérea 2020', credito: 'Ortofoto 2020, GeoSampa / Prefeitura de São Paulo (CC BY-SA 4.0)' },
  limpo: { nome: 'Sem ruas', credito: '' },
};

const RAMPAS = {
  densidade: { titulo: 'Endereços por km²', prop: 'dens', cortes: [2000, 5000, 8000, 12000, 20000], claro: ['#edf3ee', '#c9ddd2', '#94c0b0', '#549d8b', '#1f7565', '#0a4a3f'], escuro: ['#1c2825', '#24443c', '#2c6457', '#388a77', '#58b49d', '#a0e3d0'] },
  area: { titulo: 'Área do bairro (km²)', prop: 'area', cortes: [.1, .3, .8, 2, 5], claro: ['#f6efe1', '#ecd9b4', '#dfbb7d', '#c99647', '#a36d20', '#6b430c'], escuro: ['#2a241a', '#4a3a20', '#6e5328', '#987233', '#c79a4c', '#f0cd8c'] },
  partes: { titulo: 'Partes separadas', prop: 'partes', cortes: [2, 3, 4, 6], rotulos: ['1', '2', '3', '4 ou 5', '6 ou mais'], claro: ['#e7ebe8', '#e8cdbd', '#dc9f82', '#c56b48', '#8f3a1c'], escuro: ['#222a27', '#573a2d', '#865039', '#bb6a48', '#f09a74'] },
};
export const CORES = {
  distrito: { nome: 'Por distrito' }, densidade: { nome: 'Densidade de endereços' }, area: { nome: 'Área' }, partes: { nome: 'Fragmentação' },
};

export function corBairros(modo, tema) {
  const T = TEMAS[tema], r = RAMPAS[modo];
  if (r) return ['step', ['get', r.prop], r[tema][0], ...r.cortes.flatMap((c, i) => [c, r[tema][i + 1]])];
  return ['match', ['get', 'c'], ...MATIZES.flatMap((h, i) => T.tons(h).flatMap((c, j) => [i * 4 + j, c])), T.fundo];
}
export function legendaCor(modo, tema) {
  const r = RAMPAS[modo];
  if (!r) return null;
  const f = v => v.toLocaleString('pt-BR');
  return { titulo: r.titulo, itens: r[tema].map((c, i) => [c, r.rotulos?.[i] ?? (i === 0 ? `até ${f(r.cortes[0])}` : i === r.cortes.length ? `mais de ${f(r.cortes.at(-1))}` : `${f(r.cortes[i - 1])} a ${f(r.cortes[i])}`)]) };
}

const z = (...p) => ['interpolate', ['linear'], ['zoom'], ...p];
const zx = (...p) => ['interpolate', ['exponential', 1.6], ['zoom'], ...p];
const st = (k, sim, nao) => ['case', ['boolean', ['feature-state', k], false], sim, nao];
const F = { t: ['mapa-texto'], f: ['mapa-forte'], r: ['mapa-rua'] };
const FONTES = new URL('../fonts/', import.meta.url).href;

/** Estilo completo. `op` = {tema, base, cor}. */
export function estilo({ tema, base, cor, bairros, limites }) {
  const T = TEMAS[tema], foto = base === 'foto', mapa = base === 'mapa', vis = v => ({ visibility: v ? 'visible' : 'none' });
  const [o0, o1, o2, o3] = foto ? [.22, .16, .06, .02] : base === 'limpo' ? [1, 1, .9, .9] : T.opacidade;
  const texto = foto ? '#ffffff' : T.texto, halo = foto ? '#0b1512e0' : T.halo, divisa = foto ? '#ffffff' : T.divisa;
  const tr = (id, cl, w, casa) => ({ id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: w[0],
    filter: ['all', ['match', ['get', 'class'], cl, true, false], ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': casa ? 'butt' : 'round', 'line-join': 'round', ...vis(mapa) },
    paint: { 'line-color': casa ? (w[2] ? T.viaBorda : T.ruaBorda) : (w[2] ? T.via : T.rua), 'line-width': zx(...w[1].flatMap(([a, b]) => [a, casa ? b + (a > 12 ? 1.6 : .9) : b])), 'line-opacity': z(w[0], 0, w[0] + .8, 1) } });
  const rotulo = (id, cl, min, tam) => ({ id, type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: min, filter: ['match', ['get', 'class'], cl, true, false],
    layout: { 'text-field': ['get', 'name'], 'text-font': F.r, 'text-size': tam, 'symbol-placement': 'line', 'text-max-angle': 28, 'text-letter-spacing': .01, visibility: base === 'limpo' ? 'none' : 'visible' },
    paint: { 'text-color': foto ? '#fff' : T.textoRua, 'text-halo-color': foto ? '#0b1512b0' : T.halo, 'text-halo-width': 1.3 } });
  return {
    version: 8, name: 'Bairros SP',
    'font-faces': { 'mapa-texto': FONTES + 'mapa-texto.woff2', 'mapa-forte': FONTES + 'mapa-forte.woff2', 'mapa-rua': FONTES + 'mapa-rua.woff2' },
    light: { anchor: 'viewport', color: T.luz, intensity: .28, position: [1.2, 210, 35] },
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org">OpenMapTiles</a> · dados © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
      foto: { type: 'raster', tileSize: 512, minzoom: 9, maxzoom: 19, bounds: [-46.83, -24.01, -46.36, -23.35], attribution: 'Ortofoto 2020 © GeoSampa/PMSP, CC BY-SA 4.0',
        tiles: ['https://raster.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wms?service=WMS&version=1.1.1&request=GetMap&layers=ORTO_RGB_2020&styles=&format=image/jpeg&srs=EPSG:3857&width=512&height=512&bbox={bbox-epsg-3857}'] },
      bairros: { type: 'geojson', data: bairros, tolerance: .15, attribution: 'Limites reconstruídos: IBGE/CNEFE 2022 e CEPs de 2018' },
      rotulos: { type: 'geojson', data: limites.rotulos }, distritos: { type: 'geojson', data: limites.distritos, tolerance: .2 }, subs: { type: 'geojson', data: limites.subs, tolerance: .2 },
      mascara: { type: 'geojson', data: limites.mascara, tolerance: .2 },
    },
    layers: [
      { id: 'fundo', type: 'background', paint: { 'background-color': T.fundo } },
      { id: 'foto', type: 'raster', source: 'foto', layout: vis(foto), paint: { 'raster-fade-duration': 150, 'raster-saturation': tema === 'escuro' ? -.25 : -.08, 'raster-brightness-max': tema === 'escuro' ? .72 : 1 } },
      { id: 'bairros-fundo', type: 'fill', source: 'bairros', paint: { 'fill-color': corBairros(cor, tema), 'fill-antialias': false,
        'fill-opacity': cor !== 'distrito' && !foto ? z(9, .95, 13, .85, 16, .6) : z(9, o0, 12, o1, 14, o2, 16.5, o3) } },
      { id: 'mata', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], layout: vis(mapa && cor === 'distrito'), paint: { 'fill-color': T.verde, 'fill-opacity': z(9, .18, 14, .55), 'fill-antialias': false } },
      { id: 'parque-base', type: 'fill', source: 'omt', 'source-layer': 'park', layout: vis(mapa && cor === 'distrito'), paint: { 'fill-color': T.verde, 'fill-opacity': z(9, .15, 14, .4) } },
      { id: 'agua', type: 'fill', source: 'omt', 'source-layer': 'water', filter: ['!=', ['get', 'class'], 'swimming_pool'], layout: vis(mapa), paint: { 'fill-color': T.agua } },
      { id: 'rio', type: 'line', source: 'omt', 'source-layer': 'waterway', filter: ['!=', ['get', 'brunnel'], 'tunnel'], layout: vis(mapa), paint: { 'line-color': T.rio, 'line-width': zx(10, .5, 16, 3), 'line-opacity': .8 } },
      { id: 'predios', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 15, layout: vis(mapa), paint: { 'fill-color': T.predio, 'fill-opacity': z(15, 0, 16, .65) } },
      tr('rua-c', ['minor', 'service', 'tertiary'], [13, [[13, .4], [16, 5], [19, 22]]], true),
      tr('via-c', ['secondary', 'primary', 'trunk', 'motorway'], [10, [[10, .5], [13, 2], [16, 9], [19, 34]], 1], true),
      tr('rua', ['minor', 'service', 'tertiary'], [12.6, [[13, .5], [16, 5], [19, 22]]]),
      tr('via2', ['secondary'], [11, [[11, .4], [13, 1.5], [16, 8], [19, 30]], 1]),
      tr('via1', ['primary', 'trunk', 'motorway'], [9, [[9, .5], [11, 1], [13, 2.4], [16, 10], [19, 36]], 1]),
      { id: 'trilhos', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: ['match', ['get', 'class'], ['rail', 'transit'], ['!=', ['get', 'brunnel'], 'tunnel'], false], layout: vis(mapa), paint: { 'line-color': T.trilho, 'line-width': z(12, .6, 17, 1.8), 'line-dasharray': [4, 2] } },
      { id: 'mascara', type: 'fill', source: 'mascara', paint: { 'fill-color': T.fora, 'fill-opacity': base === 'limpo' ? 1 : .62 } },
      { id: 'ANCORA-AREAS', type: 'background', layout: { visibility: 'none' } },
      { id: 'bairros-divisa', type: 'line', source: 'bairros', layout: { 'line-join': 'round' }, paint: { 'line-color': divisa, 'line-width': z(9, .15, 12, .55, 15, 1.4, 18, 2.4), 'line-opacity': z(9, .25, 12, .6, 15, .8) } },
      { id: 'distritos-divisa', type: 'line', source: 'distritos', layout: { 'line-join': 'round' }, paint: { 'line-color': foto ? '#fff' : T.distrito, 'line-width': z(9, .7, 13, 1.8, 17, 3), 'line-opacity': z(9, .55, 14, .5, 17, .35), 'line-dasharray': [5, 2.5] } },
      { id: 'subs-divisa', type: 'line', source: 'subs', layout: { 'line-join': 'round', visibility: 'none' }, paint: { 'line-color': foto ? '#fff' : T.sub, 'line-width': z(9, 1.6, 13, 3.4), 'line-opacity': .75 } },
      { id: 'ANCORA-LINHAS', type: 'background', layout: { visibility: 'none' } },
      { id: 'bairros-passar', type: 'fill', source: 'bairros', paint: { 'fill-color': T.selFundo, 'fill-opacity': st('sel', foto ? .16 : tema === 'escuro' ? .2 : .24, st('comp', .2, st('passar', .16, 0))) } },
      { id: 'bairros-sel-c', type: 'line', source: 'bairros', layout: { 'line-join': 'round' }, paint: { 'line-color': tema === 'escuro' ? '#141a18' : '#fff', 'line-width': st('sel', 6.5, st('comp', 5, 0)), 'line-opacity': .9 } },
      { id: 'bairros-sel', type: 'line', source: 'bairros', layout: { 'line-join': 'round' }, paint: { 'line-color': st('sel', T.sel, T.comp), 'line-width': st('sel', 3.2, st('comp', 2.4, 0)) } },
      { id: 'distrito-sel', type: 'line', source: 'distritos', filter: ['==', ['id'], -1], layout: { 'line-join': 'round' }, paint: { 'line-color': T.sel, 'line-width': 3.2 } },
      { id: 'sub-sel', type: 'line', source: 'subs', filter: ['==', ['id'], -1], layout: { 'line-join': 'round' }, paint: { 'line-color': T.sel, 'line-width': 3.2 } },
      { id: 'predios-3d', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.5, filter: ['!=', ['get', 'hide_3d'], true], layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': T.predio3d, 'fill-extrusion-height': z(13.5, 0, 14.6, ['coalesce', ['get', 'render_height'], 5]), 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .88 } },
      { id: 'ANCORA-PONTOS', type: 'background', layout: { visibility: 'none' } },
      rotulo('nome-rua', ['minor', 'tertiary', 'service'], 14.5, z(14.5, 10, 18, 13)),
      rotulo('nome-via', ['secondary', 'primary', 'trunk', 'motorway'], 12.5, z(12.5, 10, 18, 14)),
      { id: 'nome-agua', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 11, layout: { 'text-field': ['get', 'name'], 'text-font': F.t, 'text-size': 11.5, 'text-max-width': 6, ...vis(mapa) }, paint: { 'text-color': T.textoAgua, 'text-halo-color': T.halo, 'text-halo-width': 1 } },
      { id: 'nome-bairro', type: 'symbol', source: 'rotulos', minzoom: 11.6, filter: ['all', ['==', ['get', 't'], 'b'], ['>=', ['+', ['*', 2, ['zoom']], ['get', 'g']], 24]],
        layout: { 'text-field': ['get', 'n'], 'text-font': F.t, 'text-size': z(11.6, 11, 14, 13.5, 17, 18), 'text-max-width': 7, 'text-padding': 5, 'symbol-sort-key': ['-', 0, ['get', 'area']] }, paint: { 'text-color': texto, 'text-halo-color': halo, 'text-halo-width': 1.6 } },
      { id: 'nome-distrito', type: 'symbol', source: 'rotulos', maxzoom: 12.4, filter: ['==', ['get', 't'], 'd'],
        layout: { 'text-field': ['get', 'n'], 'text-font': F.f, 'text-size': z(9, 9.5, 12, 13.5), 'text-max-width': 7, 'text-padding': 3, 'text-letter-spacing': .02, 'symbol-sort-key': ['-', 0, ['get', 'area']] }, paint: { 'text-color': texto, 'text-halo-color': halo, 'text-halo-width': 1.8, 'text-opacity': z(11.8, 1, 12.4, 0) } },
    ],
  };
}
