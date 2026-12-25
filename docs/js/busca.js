// Motor de busca: sem acento, com abreviações, tolerante a erro de digitação. Não toca na tela.
import { semAcento } from './formato.js';

const ABREV = { jd: 'jardim', jdim: 'jardim', vl: 'vila', pq: 'parque', pque: 'parque', ch: 'chacara', sta: 'santa', sto: 'santo',
  cj: 'conjunto', conj: 'conjunto', res: 'residencial', cid: 'cidade', r: 'rua', av: 'avenida', al: 'alameda', pca: 'praca', dr: 'doutor', eng: 'engenheiro' };
const PESO = { bairro: 9, popular: 7, distrito: 6, estacao: 4, subprefeitura: 3, regiao: 3, recenseador: 1, parque: 1, rua: 0 };

export const chave = s => semAcento(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => ABREV[w] || w).join(' ');

/** Distância de Damerau-Levenshtein com corte. */
export function erros(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2, p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const l = [i]; let menor = i;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      l[j] = Math.min(p[j] + 1, l[j - 1] + 1, p[j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) l[j] = Math.min(l[j], p2[j - 2] + 1);
      menor = Math.min(menor, l[j]);
    }
    if (menor > max) return max + 1;
    p2 = p; p = l;
  }
  return p[b.length];
}
const tolerancia = n => n >= 8 ? 2 : n >= 4 ? 1 : 0;

function nota(k, palavras, q, qs) {
  if (k === q) return 100;
  if (k.startsWith(q)) return 84 - Math.min(12, k.length - q.length) * .5;
  if (k.includes(' ' + q)) return 70 - Math.min(20, k.length - q.length) * .4;
  // todas as palavras digitadas aparecem como começo de palavra
  if (qs.length > 1 && qs.every(w => palavras.some(p => p.startsWith(w)))) return 60;
  if (q.length >= 3 && k.includes(q)) return 46;
  return 0;
}
function notaErro(k, palavras, q, qs) {
  const t = tolerancia(q.length);
  if (!t) return 0;
  const e = erros(q, k, t);
  if (e <= t) return 58 - e * 8;
  if (k.length > q.length) { const e2 = erros(q, k.slice(0, q.length), t); if (e2 <= t) return 42 - e2 * 8; }
  let s = 0;
  for (const w of qs) {
    const tw = tolerancia(w.length);
    const m = Math.min(...palavras.map(p => p.startsWith(w) ? 0 : tw ? erros(w, p, tw) : 9));
    if (m > tw) return 0;
    s += m;
  }
  return 40 - s * 8;
}

/** "-23.56, -46.66" ou "-23,56 -46,66" -> [lon, lat] */
export function lerCoordenada(s) {
  const m = s.trim().match(/^(-?\d{1,2}[.,]\d+)\s*[,;\s]\s*(-?\d{1,3}[.,]\d+)$/);
  if (!m) return null;
  let [a, b] = [m[1], m[2]].map(v => +v.replace(',', '.'));
  if (Math.abs(a) > 40 && Math.abs(b) < 30) [a, b] = [b, a]; // veio lon, lat
  return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [b, a] : null;
}
export const lerCep = s => { const d = s.trim().replace(/[-.\s]/g, ''); return /^\d{5,8}$/.test(d) && /^[\d\-.\s]+$/.test(s.trim()) ? d : null; };

export class Busca {
  constructor() { this.itens = []; this.ruas = []; }
  adicionar(tipo, nome, dado, extra = {}) {
    const k = chave(nome); this.itens.push({ tipo, nome, k, w: k.split(' '), dado, ...extra });
  }
  /** linhas: [nome, bairro, lon, lat, cep] */
  comRuas(linhas) {
    this.ruas = linhas.map(r => { const k = chave(r[0]); const i = k.indexOf(' '); return { tipo: 'rua', nome: r[0], k, curto: i > 0 ? k.slice(i + 1) : k, w: k.split(' '), dado: r }; });
  }
  procurar(texto, max = 9) {
    const q = chave(texto);
    if (q.length < 2) return [];
    const qs = q.split(' '), r = [];
    for (const i of this.itens) { const n = nota(i.k, i.w, q, qs); if (n) r.push({ ...i, nota: n + (PESO[i.tipo] || 0) }); }
    if (r.filter(x => x.nota > 55).length < 3) {
      const ja = new Set(r.map(x => x.dado));
      for (const i of this.itens) if (!ja.has(i.dado)) { const n = notaErro(i.k, i.w, q, qs); if (n) r.push({ ...i, nota: n + (PESO[i.tipo] || 0), aproximado: true }); }
    }
    if (q.length >= 4 && this.ruas.length) {
      let c = 0;
      for (const i of this.ruas) {
        const n = Math.max(nota(i.k, i.w, q, qs), i.curto.startsWith(q) ? 76 - Math.min(20, i.curto.length - q.length) * .5 : 0);
        if (n >= 60) { r.push({ ...i, nota: n - 14 }); if (++c > 400) break; }
      }
    }
    r.sort((a, b) => b.nota - a.nota || a.nome.length - b.nome.length || a.nome.localeCompare(b.nome, 'pt'));
    let ruas = 0;
    return r.filter(x => x.tipo !== 'rua' || ++ruas <= 5).slice(0, max);
  }
}

/** Trecho encontrado em [ini, fim), para destacar. */
export function trecho(nome, texto) {
  const i = semAcento(nome).indexOf(semAcento(texto.trim()));
  return i < 0 || !texto.trim() ? null : [i, i + texto.trim().length];
}
