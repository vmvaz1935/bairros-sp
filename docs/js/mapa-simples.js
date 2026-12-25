// Mapa reserva para aparelhos sem WebGL (Leaflet com canvas). Mesma API do mapa.js, sem 3D.
import { TEMAS } from './estilo.js';
import { CAMADAS, CLASSES, DIVERGENCIA, corLinha } from './camadas.js';
import { sobDemanda } from './dados.js';
import { lerTopo } from './geo.js';

const CIDADE = [[-24.008, -46.826], [-23.356, -46.365]];
const H = [[174, 30], [92, 28], [44, 46], [18, 40], [318, 18], [214, 30]];
function carregarLeaflet() {
  return new Promise((ok, no) => {
    const u = n => new URL('../vendor/leaflet/' + n, import.meta.url).href;
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: u('leaflet.css') }));
    document.head.append(Object.assign(document.createElement('script'), { src: u('leaflet.js'), onload: ok, onerror: no }));
  });
}
const cx = b => [[b[1], b[0]], [b[3], b[2]]], ll = p => [p[1], p[0]];

export async function criar({ el, bairros, tema, cor, camera, folga, eventos }) {
  await carregarLeaflet();
  const L = window.L, S = { tema, cor, sel: null, comp: new Set() }, map = L.map(el, { zoomControl: false, preferCanvas: true, attributionControl: true });
  const pad = () => { const f = folga(); return { paddingTopLeft: [f.left, f.top], paddingBottomRight: [f.right, f.bottom] }; };
  camera ? map.setView(ll(camera.center), Math.round(camera.zoom + 1)) : map.fitBounds(CIDADE, pad());
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores do <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  const estiloDe = id => {
    const b = bairros.get(id), T = TEMAS[S.tema], sel = id === S.sel, comp = S.comp.has(id);
    return { fillColor: sel ? T.selFundo : T.tons(H[b.matiz])[b.tom], fillOpacity: sel ? .45 : .4, color: sel ? T.sel : comp ? T.comp : '#fff', weight: sel || comp ? 3 : .7 };
  };
  const camadas = new Map(), por = new Map();
  L.geoJSON([...bairros.values()].map(b => ({ type: 'Feature', id: b.id, geometry: b.geometry, properties: {} })), {
    style: f => estiloDe(f.id), onEachFeature: (f, l) => por.set(f.id, l),
  }).addTo(map);
  const pintar = id => { const l = por.get(id); if (l) { l.setStyle(estiloDe(id)); if (id === S.sel) l.bringToFront(); } };
  map.on('click', e => eventos.clique([e.latlng.lng, e.latlng.lat], () => null));
  map.on('contextmenu', e => eventos.menu?.([e.latlng.lng, e.latlng.lat], e.containerPoint));
  map.on('moveend', () => eventos.camera?.());
  let dist, alvoL, subs = []; const quer = { distritos: true }; const marc = new Map(), des = {}, nada = () => {};
  return {
    tipo: 'simples', map, temTres: false,
    camera: () => ({ center: [map.getCenter().lng, map.getCenter().lat], zoom: map.getZoom() - 1, bearing: 0, pitch: 0 }),
    irPara: c => map.setView(ll(c.center), Math.round((c.zoom ?? 14) + 1)),
    enquadrar: (b, z = 15) => map.fitBounds(cx(b), { ...pad(), maxZoom: Math.round(z + 1) }), cidade: () => map.fitBounds(CIDADE, pad()),
    zoom: d => map.setZoom(map.getZoom() + d), norte: nada, redimensionar: () => map.invalidateSize(),
    limites(l) { subs = [...l.subprefeituras.values()].map(d => ({ type: 'Feature', geometry: d.geometry })); dist?.remove(); dist = L.geoJSON([...l.distritos.values()].map(d => ({ type: 'Feature', geometry: d.geometry })), { interactive: false, style: { fill: false, color: '#12342c', weight: 1.4, dashArray: '5 3', opacity: .6 } }); if (quer.distritos) dist.addTo(map); },
    tema(t) { S.tema = t; por.forEach((_, i) => pintar(i)); }, base: nada, cor: nada,
    selecionar(a) {
      const v = S.sel; S.sel = a?.tipo === 'bairro' ? a.id : null; pintar(v); pintar(S.sel);
      alvoL?.remove(); alvoL = a && a.tipo !== 'bairro' ? L.geoJSON(a.geometry, { interactive: false, style: { fill: false, color: TEMAS[S.tema].sel, weight: 3 } }).addTo(map) : null;
    },
    comparar(ids) { const v = S.comp; S.comp = new Set(ids); [...v, ...ids].forEach(pintar); },
    async camada(n, ligar) {
      quer[n] = ligar;
      if (n === 'distritos') { ligar ? dist?.addTo(map) : dist?.remove(); return; }
      camadas.get(n)?.remove(); camadas.delete(n);
      if (!ligar) return;
      if (n === 'subprefeituras') { camadas.set(n, L.geoJSON(subs, { interactive: false, style: { fill: false, color: '#12342c', weight: 3.4 } }).addTo(map)); return; }
      const C = CAMADAS[n], cl = n === 'incerteza' ? CLASSES : n === 'validacao' ? DIVERGENCIA : null, unica = C.legenda?.[0]?.[0] || '#333', c = f => cl?.[f.properties?.classe]?.[1] || (f.properties?.linha ? corLinha(f.properties.linha) : unica);
      const d = C.topo ? [...lerTopo(await sobDemanda(C.topo), 'bairros').values()].map(g => ({ type: 'Feature', geometry: g.geometry })) : await sobDemanda(C.arquivo);
      if (!quer[n] || camadas.has(n)) return;
      camadas.set(n, L.geoJSON(d, { interactive: false, style: f => ({ color: c(f), weight: n === 'incerteza' ? 0 : 2, fillOpacity: n === 'incerteza' ? .55 : .3 }), pointToLayer: (f, p) => L.circleMarker(p, { radius: 5, color: '#fff', weight: 1, fillColor: c(f), fillOpacity: 1, interactive: false }) }).addTo(map));
    },
    opacidade: (n, v) => camadas.get(n)?.setStyle({ fillOpacity: v, opacity: v }),
    desenhar(k, d) { des[k]?.remove(); des[k] = d?.features.length ? L.geoJSON(d, { interactive: false, style: { color: '#c2410c', weight: 3, fillOpacity: .12 }, pointToLayer: (f, p) => L.circleMarker(p, { radius: 5, color: '#c2410c', fillColor: '#fff', fillOpacity: 1 }) }).addTo(map) : null; },
    marcador(id, p, e) { marc.get(id)?.remove(); marc.delete(id); if (p) marc.set(id, L.marker(ll(p), { icon: L.divIcon({ html: e, className: 'marcador-l', iconSize: [30, 36], iconAnchor: [15, 36] }) }).addTo(map)); },
    limparMarcadores(pre) { for (const [k, m] of marc) if (k.startsWith(pre)) { m.remove(); marc.delete(k); } },
    zoomDuplo: v => map.doubleClickZoom[v ? 'enable' : 'disable'](), tres: nada, imagem: async () => null,
  };
}
