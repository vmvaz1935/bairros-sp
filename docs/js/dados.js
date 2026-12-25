// Carregamento e índices. Só os bairros são obrigatórios; o resto falha sem derrubar o mapa.
import { lerTopo, caixa, Grade, poligonos, area } from './geo.js';

const BASE = new URL('../data/', import.meta.url);
const espera = ms => new Promise(r => setTimeout(r, ms));

/** fetch com verificação de status, limite de tempo e novas tentativas. */
export async function buscarJson(caminho, { tentativas = 3, limite = 25000 } = {}) {
  let erro;
  for (let i = 0; i < tentativas; i++) {
    if (i) await espera(400 * 3 ** (i - 1));
    try {
      const r = await fetch(new URL(caminho, BASE), { signal: AbortSignal.timeout(limite) });
      if (!r.ok) { const e = new Error(`${caminho}: resposta ${r.status}`); e.fatal = r.status === 404; throw e; }
      return await r.json();
    } catch (e) { erro = e; if (e.fatal) break; }
  }
  throw erro;
}

const memo = new Map();
/** Carrega uma vez só. Em caso de erro, permite tentar de novo. */
export function sobDemanda(caminho) {
  if (!memo.has(caminho)) memo.set(caminho, buscarJson(caminho).catch(e => { memo.delete(caminho); throw e; }));
  return memo.get(caminho);
}

export const idTexto = n => 'b' + String(n).padStart(4, '0');

export async function carregarBase() {
  const [topo, tab] = await Promise.all([buscarJson('bairros.topo.json'), buscarJson('bairros.json')]);
  const geos = lerTopo(topo, 'bairros'), bairros = new Map();
  for (const l of tab.linhas) {
    const b = Object.fromEntries(tab.colunas.map((c, i) => [c, l[i]]));
    const g = geos.get(b.id);
    if (!g) continue;
    b.tipo = 'bairro'; b.nome = b.bairro; b.geometry = g.geometry; b.caixa = caixa(g.geometry);
    b.distrito = b.distritos[0][0];
    const n = b.enderecos_no_poligono ?? b.enderecos;
    b.densidade = n / b.area_km2;
    // enquadra pela parte principal quando o bairro tem partes distantes
    if (b.distancia_partes_m > 1500) {
      const maior = poligonos(g.geometry).map(p => ({ type: 'Polygon', coordinates: p })).sort((p, q) => area(q) - area(p))[0];
      b.caixaFoco = caixa(maior);
    } else b.caixaFoco = b.caixa;
    bairros.set(b.id, b);
  }
  colorir(bairros);
  return { bairros, grade: new Grade([...bairros.values()]) };
}

/** Cor por distrito (vizinhos com matizes diferentes) e tom por bairro (vizinhos com tons diferentes). */
export function colorir(bairros) {
  const viz = new Map();
  for (const b of bairros.values()) {
    if (!viz.has(b.distrito)) viz.set(b.distrito, new Set());
    for (const v of b.vizinhos) { const o = bairros.get(v); if (o && o.distrito !== b.distrito) viz.get(b.distrito).add(o.distrito); }
  }
  const guloso = (chaves, vizinhos, n) => {
    const cor = new Map(), uso = Array(n).fill(0);
    for (const k of [...chaves].sort((a, b) => vizinhos(b).length - vizinhos(a).length)) {
      const q = Array(n).fill(0);
      for (const v of vizinhos(k)) if (cor.has(v)) q[cor.get(v)] += 1000;
      const c = q.map((x, i) => [x + uso[i], i]).sort((a, b) => a[0] - b[0])[0][1];
      cor.set(k, c); uso[c]++;
    }
    return cor;
  };
  const hue = guloso(viz.keys(), k => [...viz.get(k)], 6);
  const tom = guloso(bairros.keys(), k => bairros.get(k).vizinhos.filter(v => bairros.get(v)?.distrito === bairros.get(k).distrito), 4);
  for (const b of bairros.values()) { b.matiz = hue.get(b.distrito); b.tom = tom.get(b.id); }
}

export async function carregarLimites() {
  const t = await sobDemanda('limites.topo.json'), r = {};
  for (const [nome, tipo] of [['distritos', 'distrito'], ['subprefeituras', 'subprefeitura'], ['municipio', 'municipio']]) {
    r[nome] = new Map([...lerTopo(t, nome)].map(([id, g]) => {
      const p = g.properties;
      return [id, { id, tipo, nome: p.n, regiao: p.r, subprefeitura: p.s, area_km2: p.a, ponto: p.p, geometry: g.geometry, caixa: caixa(g.geometry) }];
    }));
  }
  r.grade = new Grade([...r.distritos.values()], 40);
  return r;
}

export async function buscarCep(cep) {
  let t;
  try { t = await sobDemanda(`cep/${cep.slice(0, 3)}.json`); } catch (e) { if (e.fatal) return []; throw e; }
  const fim = cep.slice(3), ks = cep.length === 8 ? [fim] : Object.keys(t).filter(k => k.startsWith(fim)).slice(0, 8);
  return ks.filter(k => t[k]).map(k => ({ cep: `${cep.slice(0, 3)}${k}`.replace(/(\d{5})(\d{3})/, '$1-$2'), bairro: t[k][0], rua: t[k][1], ponto: t[k].length > 2 ? [t[k][2], t[k][3]] : null }));
}
