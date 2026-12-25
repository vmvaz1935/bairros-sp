// Peças de interface: ícones, avisos, painel deslizante.
import { esc } from './formato.js';
const P = {
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', estrela: '<path d="M12 3.500l2.6 5.4 5.9.8-4.3 4.1 1.1 5.900L12 16.800l-5.3 2.9 1.1-5.900L3.5 9.700l5.9-.8z"/>',
  mais: '<path d="M12 5v14M5 12h14"/>', menos: '<path d="M5 12h14"/>', local: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 2.500v3M12 18.500v3M2.5 12h3M18.5 12h3"/>',
  cidade: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', norte: '<path d="M12 3l4.5 9h-9z" fill="currentColor"/><path d="M12 21l4.5-9h-9z"/>', bairro: '<path d="M4 7l6-3 5 4 5-2v11l-6 3-5-4-5 2z"/>', camadas: '<path d="M12 4l8.5 4.500L12 13 3.5 8.500z"/><path d="M3.5 12.500L12 17l8.5-4.500M3.5 16.500L12 21l8.5-4.5"/>',
  comparar: '<path d="M4 5h6.500v14H4zM13.5 5H20v14h-6.500z"/>', casa: '<path d="M4 11.500L12 4.500l8 7M6 10v9.500h12V10"/>', regua: '<path d="M3.5 15.500l12-12 5 5-12 12z"/><path d="M7 12l2 2M10 9l2.5 2.500M13 6l2 2"/>',
  compartilhar: '<path d="M12 15V3.500M7.5 7.500L12 3.500l4.5 4.500M5 12v8h14v-8"/>', pontos: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>', trem: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12M9 20l1.5-3.500M15 20l-1.5-3.500M9 14h.01M15 14h.01"/>',
  parque: '<path d="M12 21v-6M12 15c-4.5 0-6.5-2.5-6.5-5.500S8.5 3 12 3s6.5 3.5 6.5 6.500S16.5 15 12 15z"/>', rua: '<path d="M8 4L5 20M16 4l3 16M12 5v3M12 11v3M12 17v3"/>', pino: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>', relogio: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>', lixo: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5.500M13.5 11v5.5"/>', lapis: '<path d="M5 19l1-4L16.5 4.500l3 3L9 18z"/>', raio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12h8.5"/>', trabalho: '<path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16"/>', academia: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
  estudo: '<path d="M3 9.500L12 5l9 4.500L12 14zM7 12v5c3 2 7 2 10 0v-5"/>', hospital: '<path d="M12 5v14M5 12h14" stroke-width="4"/>', copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.500v-4h-11v11h4"/>', baixar: '<path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14"/>', fora: '<path d="M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5"/>', esq: '<path d="M14.5 6l-6 6 6 6"/>', area: '<path d="M5 7l8-3 6 7-4 9-9-3z"/>', mapa: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>',
};
export const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${(P[n] || P.pino)}</svg>`;
export const $ = s => document.querySelector(s);
export const botao = (acao, texto, icone, cls = '', extra = '') => `<button class="bt ${cls}" data-acao="${acao}" ${extra}>${icone ? ico(icone) : ''}${texto ? `<span>${esc(texto)}</span>` : ''}</button>`;

export function avisar(texto, acao, ms = 4200) {
  const d = document.createElement('div'); d.append(texto);
  if (acao) { const b = document.createElement('button'); b.textContent = acao[0]; b.onclick = () => { d.remove(); acao[1](); }; d.append(b); ms = Math.max(ms, 7000); }
  $('#avisos').replaceChildren(d); setTimeout(() => d.remove(), ms);
}
export async function copiar(t, msg) {
  try { await navigator.clipboard.writeText(t); } catch {
    const a = Object.assign(document.createElement('textarea'), { value: t }); a.style.cssText = 'position:fixed;opacity:0';
    document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  avisar(msg);
}
export function baixar(nome, conteudo, tipo) {
  const u = URL.createObjectURL(conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo }));
  Object.assign(document.createElement('a'), { href: u, download: nome }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}

/** Painel deslizante do celular: baixo, meio, alto. No computador não faz nada. */
export function gaveta(aoMudar) {
  const p = $('#painel'), c = $('#conteudo'), mq = matchMedia('(max-width: 860px), (max-height: 480px) and (max-width: 960px)');
  let nivel = 'baixo', y = 0, ini = null;
  const alt = () => p.offsetHeight, aba = () => $('#abas').offsetHeight;
  const alvo = n => { const h = alt(), v = innerHeight; return n === 'alto' ? 0 : n === 'meio' ? Math.max(0, h - Math.max(290, v * .47)) : h - aba() - Math.min(122, v * .3); };
  const por = v => { y = Math.max(0, v); p.style.setProperty('--y', y + 'px'); };
  function ir(n) {
    if (!mq.matches) { p.classList.remove('baixo'); return; }
    nivel = n; por(alvo(n)); p.style.setProperty('--fundo', y + 'px'); p.classList.toggle('baixo', n === 'baixo');
    document.body.classList.toggle('cheio', n === 'alto');
    document.documentElement.style.setProperty('--visivel', (alt() - y) + 'px');
    $('#alca').setAttribute('aria-expanded', n !== 'baixo'); aoMudar?.(n);
  }
  const passo = d => { const o = ['baixo', 'meio', 'alto'], i = o.indexOf(nivel) + d; ir(o[Math.max(0, Math.min(2, i))]); };
  p.addEventListener('pointerdown', e => {
    if (!mq.matches || e.button || (nivel !== 'baixo' && c.contains(e.target)) || e.target.closest('input[type=range],select,textarea,.rol')) return;
    ini = { y: e.clientY, x: e.clientX, y0: y, t: e.timeStamp, id: e.pointerId, r: [[e.timeStamp, e.clientY]], on: false };
  });
  p.addEventListener('pointermove', e => {
    if (!ini || e.pointerId !== ini.id) return;
    const d = e.clientY - ini.y;
    if (!ini.on) {
      if (Math.abs(d) < 7 || Math.abs(e.clientX - ini.x) > Math.abs(d)) return;
      ini.on = true; p.classList.add('arrasta'); p.setPointerCapture(e.pointerId);
    }
    ini.r.push([e.timeStamp, e.clientY]); if (ini.r.length > 6) ini.r.shift();
    por(ini.y0 + d); e.preventDefault();
  });
  const fim = e => {
    if (!ini) return; const i = ini; ini = null; if (!i.on) return;
    p.classList.remove('arrasta');
    // velocidade só dos últimos instantes: soltar parado encaixa no nível mais próximo
    const [t0, q0] = i.r.find(([t]) => e.timeStamp - t < 90) || [e.timeStamp, e.clientY], v = (e.clientY - q0) / Math.max(16, e.timeStamp - t0);
    const o = ['baixo', 'meio', 'alto'], perto = o.sort((a, b) => Math.abs(alvo(a) - y) - Math.abs(alvo(b) - y));
    if (Math.abs(v) > .4) return ir((v > 0 ? ['alto', 'meio', 'baixo'].find(n => alvo(n) > y) : ['baixo', 'meio', 'alto'].find(n => alvo(n) < y)) || perto[0]);
    ir(perto[0]);
  };
  p.addEventListener('pointerup', fim); p.addEventListener('pointercancel', fim);
  c.addEventListener('focusin', e => { if (mq.matches && nivel === 'baixo' && e.target !== c && e.target.matches(':focus-visible')) ir('meio'); });
  $('#alca').onclick = () => passo(nivel === 'alto' ? -1 : 1);
  const arrumar = () => { const a = $('#abas'); mq.matches ? document.body.insertBefore(a, $('#carregando')) : p.insertBefore(a, c); if (mq.matches) ir(nivel); else { p.style.removeProperty('--y'); document.body.classList.remove('cheio'); } };
  mq.addEventListener('change', arrumar); addEventListener('resize', () => mq.matches && ir(nivel)); arrumar();
  return { ir, get nivel() { return nivel; }, get movel() { return mq.matches; }, visivel: () => mq.matches ? alt() - y : 0 };
}
