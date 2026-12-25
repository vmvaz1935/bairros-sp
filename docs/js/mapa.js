// Mapa WebGL (MapLibre). Recebe ordens do app e devolve eventos; não conhece a interface.
import { Map as Mapa, setWorkerUrl, Marker, ScaleControl, AttributionControl } from '../vendor/maplibre/maplibre-gl.mjs';
import { estilo, corBairros, TEMAS } from './estilo.js';
import { CAMADAS } from './camadas.js';
import { sobDemanda } from './dados.js';
import { lerTopo } from './geo.js';

setWorkerUrl(new URL('../vendor/maplibre/maplibre-gl-worker.mjs', import.meta.url).href);
export const CIDADE = [-46.826, -24.008, -46.365, -23.356];
const VAZIO = { type: 'FeatureCollection', features: [] };
const suave = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

const fc = f => ({ type: 'FeatureCollection', features: f });
export function colecaoBairros(bairros) {
  return fc([...bairros.values()].map(b => ({ type: 'Feature', id: b.id, geometry: b.geometry,
    properties: { c: b.matiz * 4 + b.tom, dens: Math.round(b.densidade), area: b.area_km2, partes: b.partes } })));
}
function limitesGeo(bairros, L) {
  const pts = [...bairros.values()].map(b => ({ type: 'Feature', geometry: { type: 'Point', coordinates: b.ponto },
    properties: { t: 'b', n: b.nome, area: b.area_km2, g: Math.log2(Math.max(.002, b.area_km2)) } }));
  const f = m => [...m.values()].map(d => ({ type: 'Feature', id: d.id, geometry: d.geometry, properties: {} }));
  if (!L) return { rotulos: fc(pts), distritos: VAZIO, subs: VAZIO, mascara: VAZIO };
  for (const d of L.distritos.values()) pts.push({ type: 'Feature', geometry: { type: 'Point', coordinates: d.ponto }, properties: { t: 'd', n: d.nome, area: d.area_km2 } });
  const mun = [...L.municipio.values()][0].geometry, ext = mun.type === 'Polygon' ? [mun.coordinates[0]] : mun.coordinates.map(p => p[0]);
  return { rotulos: fc(pts), distritos: fc(f(L.distritos)), subs: fc(f(L.subprefeituras)),
    mascara: fc([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-52, -28], [-41, -28], [-41, -20], [-52, -20], [-52, -28]], ...ext] } }]) };
}

export async function criar({ el, bairros, tema, base, cor, camera, folga, eventos }) {
  const S = { tema, base, cor, sel: null, comp: new Set(), passar: null, camadas: new Map(), limites: limitesGeo(bairros, null), tres: false, sub: false };
  const dadosBairros = colecaoBairros(bairros);
  const montar = () => estilo({ ...S, bairros: dadosBairros, limites: S.limites });
  const map = new Mapa({ container: el, style: montar(), attributionControl: false, locale: { 'Map.Title': 'Mapa', 'Marker.Title': 'Marcador', 'AttributionControl.ToggleAttribution': 'Mostrar ou esconder os créditos do mapa' }, minZoom: 8.6, maxZoom: 19.5, maxPitch: 72, dragRotate: true, fadeDuration: 180,
    maxBounds: [[-47.6, -24.7], [-45.6, -22.7]], ...(camera || { bounds: CIDADE, fitBoundsOptions: { padding: folga() } }) });
  map.touchPitch.enable();
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
  map.addControl(new ScaleControl({ maxWidth: 110 }), 'bottom-left');
  // créditos: abertos ao entrar, recolhidos no primeiro toque (no celular, logo de início)
  const creditos = () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  if (matchMedia('(max-width: 860px)').matches) map.once('idle', creditos); else map.once('movestart', creditos);
  map.on('error', e => eventos.erro?.(e));
  await new Promise(r => map.isStyleLoaded() ? r() : map.once('style.load', r));

  const desloc = () => { const f = folga(); return [(f.left - f.right) / 2, (f.top - f.bottom) / 2]; };
  const estadoDe = (id, k, v) => id != null && map.setFeatureState({ source: 'bairros', id }, { [k]: v });
  const idCamada = (nome, i) => `op-${nome}-${i}`;

  // passar o mouse
  const fino = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const passar = id => { if (id === S.passar) return; estadoDe(S.passar, 'passar', false); S.passar = id; estadoDe(id, 'passar', true); };
  let quadro = 0;
  if (fino) {
    map.on('mousemove', e => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const f = map.queryRenderedFeatures(e.point, { layers: ['bairros-passar'] })[0];
        passar(f?.id ?? null);
        eventos.mover?.([e.lngLat.lng, e.lngLat.lat], f ? bairros.get(f.id) : null, e.point);
        map.getCanvas().style.cursor = eventos.cursor?.() || (f ? 'pointer' : '');
      });
    });
    map.on('mouseout', () => { cancelAnimationFrame(quadro); passar(null); eventos.mover?.(null); });
  }
  const pontosEm = p => {
    const ls = [...S.camadas.keys()].filter(n => CAMADAS[n].clique).flatMap(n => CAMADAS[n].camadas(TEMAS[S.tema]).map((_, i) => idCamada(n, i))).filter(l => map.getLayer(l));
    if (!ls.length) return null;
    const r = fino ? 5 : 12, f = map.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers: ls }).sort((a, b) => /Polygon/.test(a.geometry.type) - /Polygon/.test(b.geometry.type))[0];
    return f ? { camada: f.layer.id.split('-')[1], props: f.properties, ponto: f.geometry.type === 'Point' ? f.geometry.coordinates : null } : null;
  };
  map.on('click', e => eventos.clique([e.lngLat.lng, e.lngLat.lat], () => pontosEm(e.point)));
  map.on('contextmenu', e => eventos.menu?.([e.lngLat.lng, e.lngLat.lat], e.point));
  // toque longo
  let toque;
  const cancela = () => clearTimeout(toque);
  map.on('touchstart', e => { cancela(); if (e.points.length === 1) toque = setTimeout(() => eventos.menu?.([e.lngLat.lng, e.lngLat.lat], e.point), 560); });
  for (const n of ['touchmove', 'touchend', 'touchcancel', 'movestart']) map.on(n, cancela);
  map.on('dblclick', e => { if (eventos.duplo?.()) e.preventDefault(); });
  map.on('moveend', () => eventos.camera?.());
  map.on('rotate', () => eventos.giro?.(map.getBearing(), map.getPitch()));

  function pintar() { // troca de tema ou de base sem recarregar fontes
    const novo = montar();
    for (const l of novo.layers) {
      if (!map.getLayer(l.id)) continue;
      for (const [k, v] of Object.entries(l.paint || {})) map.setPaintProperty(l.id, k, v, { validate: false });
      if (l.layout?.visibility) map.setLayoutProperty(l.id, 'visibility', l.layout.visibility);
    }
    map.setLight(novo.light);
    map.setLayoutProperty('subs-divisa', 'visibility', S.sub ? 'visible' : 'none');
    map.setLayoutProperty('distritos-divisa', 'visibility', S.semDistritos ? 'none' : 'visible');
    map.setLayoutProperty('predios-3d', 'visibility', S.tres ? 'visible' : 'none');
    for (const [n, o] of [...S.camadas]) { tirar(n); por(n, o.dados, o.op); }
    desenhos();
  }

  function por(nome, dados, op) {
    const C = CAMADAS[nome], src = `op-${nome}`;
    if (!map.getSource(src)) map.addSource(src, { type: 'geojson', data: dados, tolerance: .3 });
    C.camadas(TEMAS[S.tema]).forEach(({ op: k, ...l }, i) => {
      const paint = { ...l.paint };
      if (k && op != null) paint[k] = op;
      map.addLayer({ ...l, paint, id: idCamada(nome, i), source: src }, `ANCORA-${C.ancora}`);
    });
    S.camadas.set(nome, { dados, op });
  }
  function tirar(nome) {
    map.getStyle().layers.filter(l => l.id.startsWith(`op-${nome}-`)).forEach(l => map.removeLayer(l.id));
    if (map.getSource(`op-${nome}`)) map.removeSource(`op-${nome}`);
    S.camadas.delete(nome);
  }

  // desenhos do usuário: raio, medição, importado
  let D = {};
  const COR = { raio: '#0b6b5b', medida: '#c2410c', importado: '#7a2fb5' };
  function desenhos() {
    for (const [k, c] of Object.entries(COR)) {
      const s = `des-${k}`, d = D[k] || VAZIO;
      const cl = S.tema === 'escuro' && k === 'raio' ? '#4fd0b5' : c;
      if (map.getSource(s)) { map.getSource(s).setData(d); map.setPaintProperty(s + '-l', 'line-color', cl); continue; }
      map.addSource(s, { type: 'geojson', data: d });
      map.addLayer({ id: s + '-f', type: 'fill', source: s, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': c, 'fill-opacity': .13 } }, 'ANCORA-PONTOS');
      map.addLayer({ id: s + '-l', type: 'line', source: s, filter: ['!=', ['geometry-type'], 'Point'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': cl, 'line-width': 2.6 } }, 'ANCORA-PONTOS');
      map.addLayer({ id: s + '-p', type: 'circle', source: s, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#fff', 'circle-stroke-color': c, 'circle-stroke-width': 2.6 } }, 'ANCORA-PONTOS');
    }
  }
  desenhos();

  const marc = new Map(), quer = {};
  const api = {
    tipo: 'gl', map,
    camera: () => ({ center: map.getCenter().toArray(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }),
    // deslocamento em vez de padding: o padding fica guardado no mapa e desloca o centro que vai para o link
    irPara: (c, { exato, ...op } = {}) => map[suave() && op.duration !== 0 ? 'flyTo' : 'jumpTo']({ ...c, ...(exato ? {} : { offset: desloc() }), duration: 900, ...op }),
    enquadrar(cx, maxZoom = 15.5, dur = 850) {
      map.fitBounds(cx, { padding: folga(), maxZoom, duration: suave() ? dur : 0, bearing: map.getBearing(), pitch: map.getPitch(), linear: false });
    },
    cidade: () => map.fitBounds(CIDADE, { padding: folga(), duration: suave() ? 900 : 0, bearing: 0, pitch: 0 }),
    zoom: d => map.easeTo({ zoom: map.getZoom() + d, duration: suave() ? 220 : 0 }),
    norte: () => map.easeTo({ bearing: 0, pitch: S.tres ? map.getPitch() : 0 }),
    redimensionar: () => map.resize(),
    limites(L) {
      S.limites = limitesGeo(bairros, L);
      for (const k of ['rotulos', 'distritos', 'subs', 'mascara']) map.getSource(k).setData(S.limites[k]);
    },
    tema(t) { S.tema = t; pintar(); },
    base(b) { S.base = b; pintar(); },
    cor(c) { S.cor = c; pintar(); },
    selecionar(alvo) {
      estadoDe(S.sel, 'sel', false); S.sel = null;
      map.setFilter('distrito-sel', ['==', ['id'], alvo?.tipo === 'distrito' ? alvo.id : -1]);
      map.setFilter('sub-sel', ['==', ['id'], alvo?.tipo === 'subprefeitura' ? alvo.id : -1]);
      if (alvo?.tipo === 'bairro') { S.sel = alvo.id; estadoDe(alvo.id, 'sel', true); }
    },
    comparar(ids) {
      for (const i of S.comp) estadoDe(i, 'comp', false);
      S.comp = new Set(ids); for (const i of ids) estadoDe(i, 'comp', true);
    },
    async camada(nome, ligar, op) {
      quer[nome] = ligar;
      const C = CAMADAS[nome];
      if (nome === 'distritos') { S.semDistritos = !ligar; map.setLayoutProperty('distritos-divisa', 'visibility', ligar ? 'visible' : 'none'); return; }
      if (nome === 'subprefeituras') { S.sub = ligar; map.setLayoutProperty('subs-divisa', 'visibility', ligar ? 'visible' : 'none'); return; }
      if (!ligar) return tirar(nome);
      if (S.camadas.has(nome)) return;
      const d = C.topo ? fc([...lerTopo(await sobDemanda(C.topo), 'bairros')].map(([id, g]) => ({ type: 'Feature', id, geometry: g.geometry, properties: {} }))) : await sobDemanda(C.arquivo);
      if (quer[nome] && !S.camadas.has(nome)) por(nome, d, op); // pode ter sido desligada enquanto baixava
    },
    opacidade(nome, v) {
      const c = S.camadas.get(nome); if (!c) return;
      c.op = v; CAMADAS[nome].camadas(TEMAS[S.tema]).forEach((l, i) => l.op && map.setPaintProperty(idCamada(nome, i), l.op, v));
    },
    desenhar(k, d) { D[k] = d; desenhos(); },
    marcador(id, ponto, el2, op = {}) {
      marc.get(id)?.remove(); marc.delete(id);
      if (!ponto) return;
      const m = new Marker({ element: el2, anchor: op.anchor || 'bottom', draggable: !!op.aoArrastar }).setLngLat(ponto).addTo(map);
      if (op.aoArrastar) m.on('dragend', () => op.aoArrastar(m.getLngLat().toArray()));
      marc.set(id, m);
    },
    limparMarcadores(pre) { for (const [k, m] of marc) if (k.startsWith(pre)) { m.remove(); marc.delete(k); } },
    zoomDuplo: v => map.doubleClickZoom[v ? 'enable' : 'disable'](),
    tres(ligar, { relevo = true, alvo } = {}) {
      S.tres = ligar;
      map.setLayoutProperty('predios-3d', 'visibility', ligar ? 'visible' : 'none');
      if (ligar && relevo) {
        if (!map.getSource('relevo')) map.addSource('relevo', { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 13, tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], attribution: 'Relevo: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>' });
        map.setTerrain({ source: 'relevo', exaggeration: 1.4 });
      } else map.setTerrain(null);
      map.easeTo({ pitch: ligar ? 58 : 0, bearing: ligar ? -18 : 0, zoom: ligar ? Math.max(map.getZoom(), alvo ? 14.6 : 10.4) : map.getZoom(), ...(ligar && alvo ? { center: alvo } : {}), offset: desloc(), duration: suave() ? 1200 : 0 });
    },
    temTres: true,
    imagem: () => new Promise(ok => { map.once('render', () => { const c = document.createElement('canvas'), o = map.getCanvas(); c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); ok(c); }); map.triggerRepaint(); }),
  };
  return api;
}
