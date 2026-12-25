// Dados que ficam só neste navegador. Tudo é opcional: sem armazenamento, vale até fechar a página.
const K = 'bairros-sp:', mem = {};
export function pegar(k, padrao) {
  if (k in mem) return mem[k];
  try { const v = localStorage.getItem(K + k); return mem[k] = v == null ? padrao : JSON.parse(v); } catch { return mem[k] = padrao; }
}
/** Devolve false quando o navegador não deixou gravar. */
export function guardar(k, v) {
  mem[k] = v;
  try { v == null ? localStorage.removeItem(K + k) : localStorage.setItem(K + k, JSON.stringify(v)); return true; } catch { return false; }
}
export function apagarTudo() {
  for (const k of Object.keys(mem)) delete mem[k];
  try { Object.keys(localStorage).filter(k => k.startsWith(K)).forEach(k => localStorage.removeItem(k)); } catch { /* sem armazenamento */ }
}
export const novoId = () => Math.random().toString(36).slice(2, 9);
