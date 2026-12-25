// Catálogo de camadas opcionais. Cada uma é carregada só quando ligada e pode falhar sozinha.
import { TEMAS } from './estilo.js';

export const GRUPOS = ['Território', 'Mobilidade', 'Meio ambiente', 'Qualidade dos dados'];
const LINHA = { 1: '#0455a1', 2: '#007e5e', 3: '#ee372f', 4: '#d8a800', 5: '#9b3894', 7: '#ca016b', 8: '#97a098', 9: '#01a9a7', 10: '#049fc3', 11: '#f68368', 12: '#133c8d', 13: '#00b352', 15: '#9aa3ab', 17: '#c5a200' };
export const corLinha = l => LINHA[parseInt(l)] || '#666';
const exLinha = ['match', ['to-number', ['slice', ['get', 'linha'], 0, ['index-of', '-', ['get', 'linha']]]], ...Object.entries(LINHA).flatMap(([k, v]) => [+k, v]), '#666'];
const z = (...p) => ['interpolate', ['linear'], ['zoom'], ...p];
const GEO = 'GeoSampa, Prefeitura de São Paulo', CC = 'CC BY-SA 4.0';
export const CLASSES = { alta: ['Alta', '#1f7a68'], moderada: ['Moderada', '#a8b545'], baixa: ['Baixa', '#e39b2d'], insuficiente: ['Insuficiente', '#b8432f'] };
const DIV = { dentro: ['Dentro do bairro esperado', '#1f7a68'], fronteira: ['Sobre a divisa', '#7f9b3a'], perto: ['Até 250 m do esperado', '#e39b2d'], fora: ['Mais de 250 m', '#b8432f'] };

const rotulo = (campo, t, min) => ({ type: 'symbol', minzoom: min, layout: { 'text-field': ['get', campo], 'text-font': ['mapa-rua'], 'text-size': 12, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-max-width': 8, 'text-optional': true }, paint: { 'text-color': t.texto, 'text-halo-color': t.halo, 'text-halo-width': 1.4 } });

export const CAMADAS = {
  distritos: { grupo: 'Território', nome: 'Distritos', ligada: true, fixa: ['distritos-divisa'], fonte: GEO, licenca: CC, chave: 'distritos', texto: 'Os 96 distritos têm limite oficial. A linha tracejada é o limite do distrito. Muitos bairros postais passam de um para outro.' },
  subprefeituras: { grupo: 'Território', nome: 'Subprefeituras', fixa: ['subs-divisa'], fonte: GEO, licenca: CC, chave: 'subprefeituras', texto: 'As 32 subprefeituras, unidades administrativas oficiais.' },
  osm: { grupo: 'Território', nome: 'Bairros no OpenStreetMap', arquivo: 'camadas/osm.geojson', ancora: 'PONTOS', fonte: 'Colaboradores do OpenStreetMap', licenca: 'ODbL', data: 'Extração usada na V1', texto: 'Nomes e áreas mapeados por voluntários. Servem de comparação e não seguem a divisão postal.',
    legenda: [['#2f6fd0', 'Bairro no OpenStreetMap']],
    camadas: t => [{ type: 'fill', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'fill-color': '#2f6fd0', 'fill-opacity': .14 }, op: 'fill-opacity' }, { type: 'line', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#2f6fd0', 'line-width': 1.4 } },
      { type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': z(10, 2, 15, 5), 'circle-color': '#2f6fd0', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } }, { ...rotulo('nome', t, 14), filter: ['==', ['geometry-type'], 'Point'] }] },
  trilhos: { grupo: 'Mobilidade', nome: 'Metrô e trem', arquivo: 'camadas/linhas.geojson', ancora: 'PONTOS', fonte: GEO, licenca: CC, chave: 'linhas', texto: 'Linhas de metrô e trem em operação.',
    camadas: () => [{ type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': z(9, 2.2, 15, 7), 'line-opacity': .8 } }, { type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': exLinha, 'line-width': z(9, 1.3, 15, 4.4) }, op: 'line-opacity' }] },
  estacoes: { grupo: 'Mobilidade', nome: 'Estações', arquivo: 'camadas/estacoes.geojson', ancora: 'PONTOS', clique: true, fonte: GEO, licenca: CC, chave: 'estacoes', texto: 'Estações de metrô e trem em operação, inclusive as de municípios vizinhos.',
    camadas: t => [{ type: 'circle', paint: { 'circle-radius': z(9, 1.6, 12, 3.4, 16, 7), 'circle-color': '#fff', 'circle-stroke-color': '#17211d', 'circle-stroke-width': z(9, .8, 14, 2) } }, rotulo('nome', t, 12.5)] },
  terminais: { grupo: 'Mobilidade', nome: 'Terminais de ônibus', arquivo: 'camadas/terminais.geojson', ancora: 'PONTOS', clique: true, fonte: GEO, licenca: CC, chave: 'terminais', texto: 'Terminais urbanos, rodoviários e metropolitanos em operação.', legenda: [['#7a4bb5', 'Terminal']],
    camadas: t => [{ type: 'circle', paint: { 'circle-radius': z(9, 2.4, 15, 7), 'circle-color': '#7a4bb5', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } }, rotulo('nome', t, 13)] },
  corredores: { grupo: 'Mobilidade', nome: 'Corredores de ônibus', arquivo: 'camadas/corredores.geojson', ancora: 'LINHAS', fonte: GEO, licenca: CC, chave: 'corredores', texto: 'Só corredores em operação. Projetos e obras ficam de fora.', legenda: [['#c2410c', 'Corredor']],
    camadas: () => [{ type: 'line', paint: { 'line-color': '#c2410c', 'line-width': z(9, 1.2, 15, 4) }, op: 'line-opacity' }] },
  ciclovias: { grupo: 'Mobilidade', nome: 'Vias de bicicleta', arquivo: 'camadas/ciclovias.geojson', ancora: 'LINHAS', fonte: GEO, licenca: CC, chave: 'ciclovias', zoom: 'melhor a partir da escala de bairro', texto: 'Ciclovias, ciclofaixas e ciclorrotas.', legenda: [['#0c8f5a', 'Ciclovia ou ciclofaixa'], ['#8fc9ad', 'Ciclorrota']],
    camadas: () => [{ type: 'line', paint: { 'line-color': ['match', ['get', 'tipo'], 'ciclorrota', '#8fc9ad', '#0c8f5a'], 'line-width': z(10, .8, 15, 3) }, op: 'line-opacity' }] },
  parques: { grupo: 'Meio ambiente', nome: 'Parques', arquivo: 'camadas/parques.geojson', ancora: 'AREAS', clique: true, fonte: GEO, licenca: CC, chave: 'parques', texto: 'Parques e unidades de conservação existentes. Parques apenas propostos ficam de fora.', legenda: [['#4c9a52', 'Parque']],
    camadas: t => [{ type: 'fill', paint: { 'fill-color': '#4c9a52', 'fill-opacity': .5 }, op: 'fill-opacity' }, { type: 'line', paint: { 'line-color': '#2f7337', 'line-width': 1 } }, { ...rotulo('nome', t, 13), layout: { ...rotulo('nome', t, 13).layout, 'text-anchor': 'center', 'text-offset': [0, 0] } }] },
  represas: { grupo: 'Meio ambiente', nome: 'Represas', arquivo: 'camadas/represas.geojson', ancora: 'AREAS', fonte: GEO, licenca: CC, chave: 'represas', texto: 'Guarapiranga e Billings no nível máximo. Dentro delas não há endereços, e a divisa entre bairros é só interpolação.', legenda: [['#3d87a6', 'Represa']],
    camadas: () => [{ type: 'fill', paint: { 'fill-color': '#3d87a6', 'fill-opacity': .6 }, op: 'fill-opacity' }] },
  apas: { grupo: 'Meio ambiente', nome: 'Áreas de proteção ambiental', arquivo: 'camadas/apas.geojson', ancora: 'AREAS', fonte: GEO, licenca: CC, chave: 'apas', texto: 'APAs municipais e estaduais dentro da capital.', legenda: [['#7a9a3a', 'APA']],
    camadas: t => [{ type: 'fill', paint: { 'fill-color': '#7a9a3a', 'fill-opacity': .28 }, op: 'fill-opacity' }, { type: 'line', paint: { 'line-color': '#58722a', 'line-width': 1.5, 'line-dasharray': [3, 2] } }, rotulo('nome', t, 10)] },
  incerteza: { grupo: 'Qualidade dos dados', nome: 'Evidência dos limites', arquivo: 'camadas/incerteza.geojson', ancora: 'AREAS', fonte: 'Calculado neste projeto', licenca: 'ODbL', data: 'CNEFE 2022', texto: 'Onde há muitos endereços concordando entre si, a divisa é bem sustentada. Em represas, parques e zona rural ela é só interpolação. É uma classificação por regras, não uma probabilidade.', legenda: Object.values(CLASSES).map(([n, c]) => [c, n]),
    camadas: () => [{ type: 'fill', paint: { 'fill-color': ['match', ['get', 'classe'], ...Object.entries(CLASSES).flatMap(([k, v]) => [k, v[1]]), '#888'], 'fill-opacity': .55, 'fill-antialias': false }, op: 'fill-opacity' }] },
  validacao: { grupo: 'Qualidade dos dados', nome: 'Conferência com outras fontes', arquivo: 'camadas/validacao.geojson', ancora: 'PONTOS', clique: true, fonte: 'OpenStreetMap e pontos do projeto', licenca: 'ODbL', texto: 'Cada ponto tem um nome que também existe nos Correios. A cor mostra se ele cai no bairro de mesmo nome. Toque num ponto para ver a comparação.', legenda: Object.values(DIV).map(([n, c]) => [c, n]),
    camadas: () => [{ type: 'circle', paint: { 'circle-radius': z(9, 2.6, 14, 7), 'circle-color': ['match', ['get', 'classe'], ...Object.entries(DIV).flatMap(([k, v]) => [k, v[1]]), '#888'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.3 } }] },
  v2: { grupo: 'Qualidade dos dados', nome: 'Traçado experimental (V2)', topo: 'camadas/v2.topo.json', ancora: 'LINHAS', fonte: 'Calculado neste projeto', licenca: 'ODbL', texto: 'Outra forma de reconstruir as divisas, em teste. Compare a linha roxa com a divisa atual. O mapa continua usando a V1.', legenda: [['#8a3fc7', 'Divisa na V2']],
    camadas: () => [{ type: 'line', paint: { 'line-color': '#8a3fc7', 'line-width': z(10, .7, 15, 2) }, op: 'line-opacity' }] },
};
export const DIVERGENCIA = DIV;
export const temOpacidade = c => !!c.camadas?.(TEMAS.claro).some(l => l.op);
