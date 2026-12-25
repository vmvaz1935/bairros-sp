// Ponto de entrada: estado, eventos e ligação entre mapa, busca e painel.
import * as G from './geo.js';
import * as D from './dados.js';
import * as U from './estado.js';
import * as V from './vistas.js';
import * as X from './exportar.js';
import { Busca, lerCep, lerCoordenada, trecho } from './busca.js';
import { CAMADAS, corLinha } from './camadas.js';
import { pegar, guardar, apagarTudo, novoId } from './guardados.js';
import { $, ico, avisar, copiar, baixar, gaveta } from './ui.js';
import { esc, coord, metros, areaM2, num, km2, pct } from './formato.js';

const html = document.documentElement, painel = $('#conteudo'), q = $('#q'), sug = $('#sugestoes');
const E = { sel: null, ponto: null, aba: 'explorar', vista: null, comparar: [], camadas: new Set(['distritos']), opac: {}, cor: 'distrito', base: 'mapa', tema: html.dataset.tema, tres: false, privado: false,
  modo: null, juntar: [], raio: null, rascunho: null, filtro: {}, ordem: 'custo', pesos: pegar('pesos', { estacao: 3, parque: 2 }) };
const busca = new Busca();
let bairros, grade, limites, mapa, manifesto, feito = null, focarFicha = false, nomes = [], estacoes = [], parques = [], gav, parado = true;

/* ---------- início ---------- */
const temWebgl = () => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2') && !/[?&]simples/.test(location.search); } catch { return false; } };

async function iniciar() {
  montarFixos();
  gav = gaveta(() => {});
  const url = U.ler(location.hash);
  try { ({ bairros, grade } = await D.carregarBase()); } catch (e) { return falhou(e); }
  for (const b of bairros.values()) busca.adicionar('bairro', b.nome, b, { sub: `Bairro postal em ${b.distrito}` });
  if (url.cor && ['distrito', 'densidade', 'area', 'partes'].includes(url.cor)) E.cor = url.cor;
  if (['mapa', 'foto', 'limpo'].includes(url.base)) E.base = url.base;
  const op = { el: $('#mapa'), bairros, tema: E.tema, base: E.base, cor: E.cor, camera: url.camera, folga, eventos };
  try {
    if (!temWebgl()) throw new Error('sem webgl');
    mapa = await (await import('./mapa.js')).criar(op);
  } catch (e) {
    console.info('Usando o mapa simples:', e.message);
    $('#mapa').replaceChildren();
    try { mapa = await (await import('./mapa-simples.js')).criar(op); } catch (e2) { return falhou(e2); }
    document.querySelector('[data-acao=tres]').parentElement.hidden = true;
  }
  $('#carregando').classList.add('foi'); setTimeout(() => $('#carregando')?.remove(), 400);
  performance.mark('mapa-pronto');
  D.sobDemanda('manifesto.json').then(m => { manifesto = m; if (!E.sel && E.aba === 'explorar') pintar(); }).catch(() => {});
  await aplicar(url, true);
  desenharPessoais();
  extras();
  window.bairrosSP = { E, mapa, get pronto() { return !!limites; } }; // usado nos testes
}
function falhou(e) {
  console.error(e);
  const c = $('#carregando'); c.classList.add('erro'); c.classList.remove('foi');
  c.innerHTML = '<p><strong>Não deu para abrir os bairros.</strong><br>Confira a conexão e tente de novo.</p><button class="bt p" id="tentar">Tentar de novo</button>';
  $('#tentar').onclick = () => location.reload();
}
/** Tudo aqui é opcional: cada parte falha sozinha e avisa só quando faz falta. */
async function extras() {
  const quieto = p => p.catch(e => { console.warn('Camada opcional indisponível:', e.message); return null; });
  const [n, es, pq] = await Promise.all([quieto(D.sobDemanda('nomes.json')), quieto(D.sobDemanda('camadas/estacoes.geojson')), quieto(D.sobDemanda('camadas/parques.geojson')), quieto(pedirLimites())]);
  if (n) { nomes = n; n.forEach(x => busca.adicionar(x.tipo === 'recenseador' ? 'recenseador' : 'popular', x.nome, x, { sub: { popular: 'Nome popular', imobiliario: 'Nome imobiliário', grafia: 'Outra grafia', recenseador: 'Nome anotado no Censo', absorvido: 'Bairro postal sem área própria' }[x.tipo] + (x.bairros.length === 1 ? `, fica em ${bairros.get(x.bairros[0])?.nome}` : `, ${x.bairros.length} bairros`) })); }
  const lista = (fc, tipo, rot) => { const l = fc.features.map(f => ({ ...f.properties, ponto: f.geometry.type === 'Point' ? f.geometry.coordinates : centro(f.geometry), geometry: f.geometry }));
    l.forEach(x => x.nome && busca.adicionar(tipo, x.nome, x, { sub: rot(x) })); return l; };
  if (es) estacoes = lista(es, 'estacao', x => `Estação de ${x.tipo === 'Trem' ? 'trem' : 'metrô'}, linha ${x.linhas.map(l => l.replace('-', ' ')).join(' e ')}`);
  if (pq) parques = lista(pq, 'parque', x => x.tipo);
  if (E.sel?.tipo === 'bairro' || E.aba === 'comparar') pintar(true);
}
const centro = g => { const b = G.caixa(g), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; return G.contem(g, c) ? c : G.poligonos(g)[0][0][0]; };
let pLim;
const pedirLimites = () => pLim ||= D.carregarLimites().then(L => {
  limites = L; mapa.limites(L);
  for (const d of L.distritos.values()) busca.adicionar('distrito', d.nome, d, { sub: 'Distrito oficial' });
  for (const s of L.subprefeituras.values()) busca.adicionar('subprefeitura', s.nome, s, { sub: 'Subprefeitura' });
  for (const r of new Set([...L.distritos.values()].map(d => d.regiao))) busca.adicionar('regiao', r === 'Centro' ? 'Centro' : `Zona ${r}`, { regiao: r }, { sub: 'Região da cidade' });
  return L;
}).catch(e => { pLim = null; throw e; });

/* ---------- estado e URL ---------- */
const alvo = s => s && (s.tipo === 'bairro' ? bairros.get(s.id) : limites?.[s.tipo + 's']?.get(s.id));
async function aplicar(u, inicio) {
  parado = true;
  if (u.tema && u.tema !== E.tema) trocarTema(u.tema, false);
  if (!inicio) { if ((u.cor || 'distrito') !== E.cor) { E.cor = u.cor || 'distrito'; mapa.cor(E.cor); } if ((u.base || 'mapa') !== E.base) { E.base = u.base || 'mapa'; mapa.base(E.base); } }
  E.comparar = (u.comparar || []).filter(i => bairros.has(i)); mapa.comparar(E.comparar); contador();
  const quer = new Set(u.camadas || ['distritos']);
  for (const k of new Set([...E.camadas, ...quer])) if (Object.hasOwn(CAMADAS, k) && E.camadas.has(k) !== quer.has(k)) await trocarCamada(k, quer.has(k), true);
  let s = u.sel || null;
  if (s && s.tipo !== 'bairro') { try { await pedirLimites(); } catch { s = null; } }
  if (s && !alvo(s)) { s = null; avisar('O bairro deste link não foi encontrado.'); }
  E.aba = E.comparar.length && !s ? 'comparar' : 'explorar'; E.vista = null;
  E.privado = false;
  if (s) selecionar(s, { ponto: u.ponto, voar: !u.camera, historico: false });
  else if (u.ponto) clicarPonto(u.ponto, { voar: !u.camera, historico: false });
  else { E.sel = null; E.ponto = null; mapa.selecionar(null); mapa.marcador('toque', null); pintar(); gav.ir(E.comparar.length ? 'meio' : 'baixo'); if (E.comparar.length && !u.camera) enquadrarVarios(E.comparar); }
  if (!inicio && u.camera && !u.tres) mapa.irPara(u.camera, { exato: true, duration: 500 }); // voltar e avançar também movem o mapa
  if (u.tres && mapa.temTres) tres(true, u.camera);
  parado = false; legenda();
}
function endereco(completo) {
  const o = alvo(E.sel), c = mapa.camera(), pad = E.camadas.size === 1 && E.camadas.has('distritos');
  return U.escrever({ sel: E.sel && o && { ...E.sel, slug: o.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }, ponto: E.ponto && E.sel ? null : E.ponto,
    comparar: E.comparar, camadas: pad ? null : [...E.camadas], cor: E.cor !== 'distrito' ? E.cor : null, base: E.base !== 'mapa' ? E.base : null, camera: E.privado ? null : c, tema: completo ? E.tema : null, tres: E.tres });
}
let tUrl;
function url(novo) {
  if (parado) return;
  clearTimeout(tUrl);
  const f = () => history[novo ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + endereco());
  novo ? f() : tUrl = setTimeout(() => { try { f(); } catch { /* limite do navegador para trocas seguidas */ } }, 250);
}
addEventListener('popstate', () => { fecharMenu(); if (!podeSair()) return history.pushState(null, '', location.pathname + location.search + endereco()); sairModo(); aplicar(U.ler(location.hash)); });

/** Formulário de imóvel com algo escrito: pergunta antes de descartar. */
function podeSair() {
  const f = painel.querySelector('form[data-form=imovel]'); if (!f || !E.rascunho) return true;
  const mudou = Object.entries(lerForm(f)).some(([k, v]) => v !== String(E.rascunho[k] ?? ''));
  if (mudou && !confirm('Descartar o que você escreveu sobre este imóvel?')) return false;
  E.rascunho = null; return true;
}

/* ---------- seleção ---------- */
function selecionar(s, { ponto = null, voar = true, historico = true } = {}) {
  const o = alvo(s); if (!o) return;
  E.sel = { tipo: s.tipo, id: s.id }; E.ponto = ponto; E.aba = 'explorar'; E.vista = null;
  mapa.selecionar(o); marcarToque(ponto);
  if (s.tipo === 'bairro') guardar('recentes', [s.id, ...pegar('recentes', []).filter(i => i !== s.id)].slice(0, 8));
  pintar(); if (gav.movel && gav.nivel !== 'meio') gav.ir('meio');
  if (voar) enquadrar(o);
  if (historico) url(true);
  document.title = `${o.nome} | Bairros SP`;
}
function enquadrar(o) {
  E.privado = false;
  const b = o.caixaFoco || o.caixa; mapa.enquadrar(b, o.tipo === 'bairro' ? 15.4 : 14);
}
const enquadrarVarios = ids => { E.privado = false; mapa.enquadrar(G.unirCaixas(ids.map(i => bairros.get(i).caixaFoco)), 15); };
const marcarToque = p => mapa.marcador('toque', p, Object.assign(document.createElement('div'), { className: 'toque' }), { anchor: 'center' });
function limparSelecao() {
  E.sel = null; E.ponto = null; E.vista = null; mapa.selecionar(null); marcarToque(null); document.title = 'Bairros SP: atlas dos bairros de São Paulo';
}
/** Que bairro é este? */
function clicarPonto(p, op = {}) {
  const b = grade.em(p);
  if (b) return selecionar({ tipo: 'bairro', id: b.id }, { voar: false, ...op, ponto: p });
  // frestas de poucos metros na borda do município
  const perto = [...bairros.values()].filter(x => p[0] > x.caixa[0] - 3e-4 && p[0] < x.caixa[2] + 3e-4 && p[1] > x.caixa[1] - 3e-4 && p[1] < x.caixa[3] + 3e-4).map(x => [G.ateBorda(x.geometry, p), x]).sort((x, y) => x[0] - y[0])[0];
  if (perto && perto[0] < 25) return selecionar({ tipo: 'bairro', id: perto[1].id }, { voar: false, ...op, ponto: p });
  limparSelecao(); E.ponto = p; E.aba = 'explorar'; E.vista = () => V.foraDaCidade(p); marcarToque(p); pintar(); gav.ir('meio'); if (op.historico !== false) url(true);
  if (op.voar) mapa.irPara({ center: p, zoom: 14 });
}
function contextoPonto(b, p) {
  if (!p) return null;
  const borda = G.ateBorda(b.geometry, p);
  let v = null, m = Infinity;
  for (const i of b.vizinhos) { const o = bairros.get(i); if (!o) continue; const d = G.ateBorda(o.geometry, p); if (d < m) { m = d; v = o; } }
  return { ponto: p, bairro: b.nome, borda, divisa: v && m < borda + 5 ? v.nome : null, distrito: limites?.grade.em(p)?.nome };
}

/* ---------- desenho do painel ---------- */
const ABAS = [['explorar', 'Explorar', 'mapa'], ['camadas', 'Camadas', 'camadas'], ['comparar', 'Comparar', 'comparar'], ['morar', 'Morar', 'casa'], ['medir', 'Medir', 'regua']];
function contador() { const b = $('#abas [data-id=comparar]'); b.querySelector('.n')?.remove(); if (E.comparar.length) b.insertAdjacentHTML('beforeend', `<span class="n" aria-label="${E.comparar.length} bairros">${E.comparar.length}</span>`); }
function pintar(manterRolagem) {
  const r = painel.scrollTop, a = document.activeElement, foco = painel.contains(a) && a.dataset.acao ? `[data-acao="${a.dataset.acao}"]${a.dataset.id ? `[data-id="${a.dataset.id}"]` : ''}` : null;
  document.querySelectorAll('#abas button').forEach(b => b.setAttribute('aria-current', b.dataset.id === E.aba));
  painel.innerHTML = conteudo(); painel.scrollTop = manterRolagem ? r : 0;
  // o foco não pode se perder quando o conteúdo é trocado
  if (focarFicha || foco) { const n = !focarFicha && painel.querySelector(foco) || painel.querySelector('h2'); if (n?.tagName === 'H2') n.tabIndex = -1; n?.focus({ preventScroll: true }); focarFicha = false; }
}
function conteudo() {
  if (E.vista) return E.vista();
  if (E.aba === 'camadas') return V.camadas({ ligadas: E.camadas, opac: E.opac, cor: E.cor, base: E.base, tema: E.tema, simples: mapa?.tipo === 'simples', manifesto });
  if (E.aba === 'comparar') return vistaComparar();
  if (E.aba === 'morar') return vistaMorar();
  if (E.aba === 'medir') { const s = E.juntar.map(i => bairros.get(i)); return V.medir({ selecao: s, areaSel: s.reduce((a, b) => a + b.area_km2, 0), importado: E.importado, medida: E.medida }); }
  const o = alvo(E.sel);
  if (!o) {
    const c = manifesto?.cidade || { bairros: bairros?.size || 0, componentes: 0, distritos: 96, subprefeituras: 32, area_municipal_km2: 0, area_coberta_pct: 0, enderecos: 0 };
    return manifesto ? V.inicio({ cidade: c, favoritos: pegar('favoritos', []).map(i => bairros.get(i)).filter(Boolean), recentes: pegar('recentes', []).map(i => bairros.get(i)).filter(Boolean) }) : '<p class="tipo">Atlas dos bairros</p><h2>São Paulo, bairro a bairro</h2><p class="sub">Toque em qualquer ponto do mapa para saber que bairro é.</p>';
  }
  if (o.tipo === 'bairro') return vistaBairro(o);
  const bs = [...bairros.values()].filter(b => (o.tipo === 'distrito' ? b.distrito : b.subprefeitura) === o.nome).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  return V.limite(o, { bairros: bs, subId: subId(o.subprefeitura), distritos: o.tipo === 'subprefeitura' ? [...limites.distritos.values()].filter(d => d.subprefeitura === o.nome) : null });
}
const acha = (m, n) => { for (const x of m?.values() || []) if (x.nome === n) return x.id; return ''; };
const subId = n => acha(limites?.subprefeituras, n);
function maisPerto(lista, b, n) {
  return lista.filter(i => i.nome).map(i => ({ ...i, d: G.distancia(b.ponto, i.ponto), dentro: G.contem(b.geometry, i.ponto) })).sort((x, y) => (y.dentro - x.dentro) || x.d - y.d).slice(0, n);
}
function parquesPerto(b, n) { // distância até a borda do parque, só nos candidatos mais próximos
  return parques.filter(i => i.nome).map(i => ({ i, d: G.distancia(b.ponto, i.ponto) })).sort((x, y) => x.d - y.d).slice(0, 14).map(({ i }) => ({ ...i, d: G.ateGeometria(i.geometry, b.ponto), dentro: G.contem(b.geometry, i.ponto) })).sort((x, y) => x.d - y.d).slice(0, n);
}
let ordemDens;
function vistaBairro(b) {
  ordemDens ||= [...bairros.values()].map(x => x.densidade).sort((x, y) => x - y);
  const pos = Math.min(99, Math.max(1, 100 * ordemDens.findIndex(v => v >= b.densidade) / ordemDens.length));
  return V.bairro(b, { idt: D.idTexto(b.id), distritoId: acha(limites?.distritos, b.distrito), subId: subId(b.subprefeitura), comparando: E.comparar.includes(b.id), favorito: pegar('favoritos', []).includes(b.id),
    ponto: contextoPonto(b, E.ponto), vizinhos: b.vizinhos.map(i => bairros.get(i)).filter(Boolean), nomes: nomes.filter(n => n.bairros[0] === b.id && !['grafia', 'absorvido'].includes(n.tipo)).slice(0, 10),
    densidadePos: pos >= 50 ? `mais que ${num(pos)}% dos bairros` : `menos que ${num(100 - pos)}% dos bairros`, perto: estacoes.length ? V.perto(maisPerto(estacoes, b, 3), parquesPerto(b, 2)) : '' });
}

/* ---------- comparação ---------- */
const ORD_EV = { alta: 3, moderada: 2, baixa: 1, insuficiente: 0 };
function vistaComparar() {
  const bs = E.comparar.map(i => bairros.get(i)), pts = pegar('pontos', []);
  if (!bs.length) return V.comparar({ bairros: [] });
  const d = bs.map(b => ({ b, e: maisPerto(estacoes, b, 1)[0], ne: estacoes.filter(x => G.contem(b.geometry, x.ponto)).length, p: parquesPerto(b, 1)[0], pts: pts.map(p => G.distancia(b.ponto, p.ponto)) }));
  const l = (nome, f) => ({ nome, v: d.map(f) });
  const linhas = [l('Distrito', x => esc(x.b.distrito)), l('Subprefeitura', x => esc(x.b.subprefeitura)), l('Área', x => km2(x.b.area_km2)), l('Endereços por km²', x => num(x.b.densidade)),
    l('Estação mais próxima', x => x.e ? `${x.e.dentro ? 'No bairro' : metros(x.e.d)}<small>${esc(x.e.nome)}</small>` : '—'), l('Estações no bairro', x => num(x.ne)), l('Parque mais próximo', x => x.p ? `${metros(x.p.d)}<small>${esc(x.p.nome)}</small>` : '—'),
    ...pts.map((p, i) => l(`Até ${p.nome}`, x => metros(x.pts[i]))), l('Evidência do limite', x => x.b.evidencia ? { alta: 'Alta', moderada: 'Moderada', baixa: 'Baixa', insuficiente: 'Insuficiente' }[x.b.evidencia.classe] : '—'), l('Partes', x => num(x.b.partes))];
  // menor é melhor, exceto evidência
  const crit = { estacao: x => x.e ? x.e.d : null, parque: x => x.p?.d ?? null, ponto: x => x.pts.length ? x.pts.reduce((a, c) => a + c, 0) / x.pts.length : null, calmo: x => x.b.densidade, evidencia: x => x.b.evidencia ? -ORD_EV[x.b.evidencia.classe] : null };
  const at = Object.entries(E.pesos).filter(([k, p]) => p > 0 && crit[k] && d.every(x => crit[k](x) != null));
  let notas = null;
  if (bs.length > 1 && at.length) {
    const soma = at.reduce((s, [, p]) => s + p, 0);
    const v = d.map(x => at.reduce((s, [k, p]) => { const t = d.map(crit[k]), mn = Math.min(...t), mx = Math.max(...t); return s + p * (mx === mn ? 100 : 100 * (mx - crit[k](x)) / (mx - mn)); }, 0) / soma);
    notas = v.map(n => ({ v: n, melhor: n === Math.max(...v) }));
  }
  E._csv = d.map((x, i) => ({ bairro: x.b.nome, distrito: x.b.distrito, subprefeitura: x.b.subprefeitura, area_km2: x.b.area_km2, enderecos_por_km2: Math.round(x.b.densidade), estacao: x.e?.nome, estacao_m: Math.round(x.e?.d), estacoes_no_bairro: x.ne, parque: x.p?.nome, parque_m: Math.round(x.p?.d), evidencia: x.b.evidencia?.classe, nota: notas ? Math.round(notas[i].v) : null }));
  return V.comparar({ bairros: bs, linhas, pesos: E.pesos, notas, temPontos: pts.length > 0 });
}
function comparar(id) {
  if (E.comparar.includes(id)) E.comparar = E.comparar.filter(i => i !== id);
  else { if (E.comparar.length >= 5) return avisar('A comparação já tem cinco bairros. Tire um para colocar outro.', ['Ver', () => irAba('comparar')]); E.comparar.push(id); avisar(`${bairros.get(id).nome} entrou na comparação.`, ['Ver', () => irAba('comparar')]); }
  mapa.comparar(E.comparar); contador(); pintar(true); url();
}

/* ---------- morar ---------- */
const CUSTOS = [['aluguel', 'aluguel'], ['condominio', 'condomínio'], ['iptu', 'IPTU'], ['seguro', 'seguro'], ['taxas', 'outras taxas']];
const numero = v => v === '' || v == null ? null : Number.isFinite(+v) ? +v : null;
export function custo(i) {
  const v = CUSTOS.map(([k, n]) => [n, numero(i[k])]), tem = v.filter(([, x]) => x != null);
  const total = numero(i.aluguel) == null ? null : tem.reduce((s, [, x]) => s + x, 0);
  return { total, faltam: v.filter(([, x]) => x == null).map(([n]) => n), m2: total && numero(i.area) > 0 ? total / i.area : null };
}
function vistaMorar() {
  const pontos = pegar('pontos', []), ref = pontos.find(p => p.tipo === 'trabalho') || pontos[0];
  const im = pegar('imoveis', []).map(i => ({ ...i, custo: custo(i), bairroNome: i.ponto && grade.em(i.ponto)?.nome, dist: i.ponto && ref ? G.distancia(i.ponto, ref.ponto) : null, distNome: ref?.nome }));
  const k = { custo: i => i.custo.total, m2: i => i.custo.m2, trabalho: i => i.dist }[E.ordem];
  im.sort((a, b) => (k(a) ?? Infinity) - (k(b) ?? Infinity));
  return V.morar({ pontos: pontos.map(p => ({ ...p, bairro: grade.em(p.ponto)?.nome })), imoveis: im, raio: E.raio, resRaio: E.raio ? V.resultadoRaio(E.raio) : '', filtro: E.filtro, ordem: E.ordem });
}
function raio(c, r) {
  const tocados = [];
  const f = r / 95000; // folga em graus para descartar bairros longe
  for (const b of bairros.values()) {
    if (c[0] < b.caixa[0] - f * 1.1 || c[0] > b.caixa[2] + f * 1.1 || c[1] < b.caixa[1] - f || c[1] > b.caixa[3] + f) continue;
    const a = G.areaNoCirculo(b.geometry, c, r); if (a < 50) continue;
    tocados.push({ b, p: Math.min(100, 100 * a / G.area(b.geometry)) });
  }
  tocados.sort((x, y) => y.p - x.p || x.b.nome.localeCompare(y.b.nome, 'pt'));
  E.raio = { c, r, tocados, dentro: tocados.filter(t => t.p >= 99.95).length, estacoes: estacoes.map(e => [G.distancia(c, e.ponto), e.nome]).filter(([d]) => d <= r).sort((x, y) => x[0] - y[0]).map(x => x[1]), parques: [...new Set(parques.filter(p => p.nome && G.distancia(c, p.ponto) < r + 6000 && G.ateGeometria(p.geometry, c) <= r).map(p => p.nome))] };
  const g = G.circulo(c, r);
  mapa.desenhar('raio', { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: g }, { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }] });
  E.privado = true; // o centro pode ser a casa ou o trabalho da pessoa
  marcarToque(null); irAba('morar'); mapa.enquadrar(G.caixa(g), 16); url();
}
function alfinete(icone, cor, titulo, aoClicar) {
  const d = document.createElement('div'); d.className = 'alf'; d.title = titulo; d.style.setProperty('--ca', cor); d.innerHTML = `<span>${ico(icone)}</span>`;
  d.tabIndex = 0; d.setAttribute('role', 'button'); d.setAttribute('aria-label', titulo);
  d.onclick = e => { if (E.modo) return; e.stopPropagation(); aoClicar(); }; d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoClicar(); } }; return d;
}
function desenharPessoais() {
  mapa.limparMarcadores('meu-');
  const por = (...a) => { try { mapa.marcador(...a); } catch (e) { console.warn('Marcador inválido:', e.message); } };
  for (const p of pegar('pontos', [])) por('meu-p' + p.id, p.ponto, alfinete(V.TIPOS_PONTO[p.tipo]?.[1], '#0b6b5b', p.nome, () => irAba('morar')));
  for (const i of pegar('imoveis', [])) if (i.ponto) por('meu-i' + i.id, i.ponto, alfinete('casa', '#7a2fb5', i.nome, () => acoes['editar-imovel']({ id: i.id })));
}
const persistir = (k, v) => { if (!guardar(k, v)) avisar('O navegador não deixou gravar. Os dados valem até fechar a página.'); desenharPessoais(); };

/* ---------- modos: marcar ponto, medir, juntar ---------- */
function entrarModo(m) {
  sairModo(); E.modo = m; fecharMenu(); barra(); gav.ir('baixo'); mapa.zoomDuplo(false);
  if (mapa.map.getCanvas) mapa.map.getCanvas().style.cursor = 'crosshair';
}
function sairModo(manter) {
  if (!E.modo) return;
  if (!manter && E.modo.tipo === 'medir') mapa.desenhar('medida', null);
  if (!manter && E.modo.tipo === 'juntar') { E.juntar = E.modo.antes; mapa.comparar(E.aba === 'medir' ? E.juntar : E.comparar); }
  E.modo = null; $('#barra').hidden = true; setTimeout(() => mapa.zoomDuplo(true), 300);
  if (mapa.map.getCanvas) mapa.map.getCanvas().style.cursor = '';
}
function barra() {
  const m = E.modo, b = $('#barra'); if (!m) return;
  let t = m.texto;
  if (m.tipo === 'medir') {
    const pt = m.pts, fech = m.area && pt.length > 2;
    t = !pt.length ? 'Toque no primeiro ponto' : m.area ? (fech ? areaM2(G.area({ type: 'Polygon', coordinates: [[...pt, pt[0]]] })) : 'Toque em mais pontos') : pt.length < 2 ? 'Toque no próximo ponto' : metros(G.comprimento(pt));
  }
  if (m.tipo === 'juntar') t = E.juntar.length ? `${E.juntar.length} ${E.juntar.length === 1 ? 'bairro' : 'bairros'}, ${km2(E.juntar.reduce((s, i) => s + bairros.get(i).area_km2, 0))}` : 'Toque nos bairros';
  b.innerHTML = `<span>${esc(t)}</span>${m.tipo === 'medir' && m.pts.length ? '<button data-acao="desfazer">Desfazer</button>' : ''}${m.tipo === 'ponto' ? '' : '<button data-acao="concluir">Concluir</button>'}<button data-acao="cancelar">Cancelar</button>`; b.hidden = false;
}
function desenharMedida(m) {
  const f = m.pts.map(p => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }));
  if (m.pts.length > 1) f.push({ type: 'Feature', properties: {}, geometry: m.area && m.pts.length > 2 ? { type: 'Polygon', coordinates: [[...m.pts, m.pts[0]]] } : { type: 'LineString', coordinates: m.pts } });
  mapa.desenhar('medida', { type: 'FeatureCollection', features: f });
}
function pedirPonto(texto, fn) { entrarModo({ tipo: 'ponto', texto, fn }); }

const eventos = {
  cursor: () => E.modo ? 'crosshair' : '',
  clique(p, poi) {
    fecharMenu(); fecharSug();
    const m = E.modo;
    if (m?.tipo === 'ponto') { sairModo(); return m.fn(p); }
    if (m?.tipo === 'medir') { m.pts.push(p); desenharMedida(m); return barra(); }
    if (m?.tipo === 'juntar') { const b = grade.em(p); if (!b) return; E.juntar = E.juntar.includes(b.id) ? E.juntar.filter(i => i !== b.id) : [...E.juntar, b.id]; mapa.comparar(E.juntar); return barra(); }
    const f = poi();
    if (f) { limparSelecao(); E.ponto = f.ponto || p; E.aba = 'explorar'; const f2 = prepararPoi(f, p); E.vista = () => V.pontoDeInteresse(f2); if (f.ponto) marcarToque(f.ponto); pintar(); gav.ir('meio'); url(true); return; }
    if (!podeSair()) return;
    clicarPonto(p);
  },
  duplo: () => !!E.modo,
  menu(p, xy) { if (E.modo) return; abrirMenu([['Que bairro é este?', 'bairro', () => clicarPonto(p)], ['Medir a partir daqui', 'regua', () => { acoes['medir-distancia'](); E.modo.pts.push(p); desenharMedida(E.modo); barra(); }], ['Raio a partir daqui', 'raio', () => raio(p, 1000)], ['Salvar este lugar', 'pino', () => formPonto(p)], ['Copiar coordenadas', 'copiar', () => copiar(coord(p), 'Coordenadas copiadas.')]], xy, coord(p)); },
  mover(p, b, xy) {
    $('#cursor').textContent = p ? coord(p) : '';
    const d = $('#dica'); d.hidden = !b || !!E.modo && E.modo.tipo !== 'juntar'; if (d.hidden) return;
    if (d.dataset.id !== String(b.id)) { d.innerHTML = `${esc(b.nome)}<small>${esc(b.distrito)}</small>`; d.dataset.id = b.id; }
    d.style.left = Math.min(xy.x, innerWidth - 200) + 'px'; d.style.top = Math.min(xy.y, innerHeight - 70) + 'px';
  },
  camera: () => url(),
  giro(b) { const n = $('#bussola'); n.hidden = Math.abs(b) < 1; n.querySelector('svg').style.transform = `rotate(${-b}deg)`; },
  erro(e) { const u = e.sourceId || ''; if (u === 'omt' && !eventos._av) { eventos._av = 1; avisar('As ruas do mapa-base não carregaram. Os bairros continuam funcionando.'); } if (u === 'foto' && !eventos._av2) { eventos._av2 = 1; avisar('A foto aérea do GeoSampa não respondeu.', ['Voltar ao mapa', () => acoes.base({ id: 'mapa' })]); } },
};
function prepararPoi(f, p) {
  const n = i => bairros.get(+i)?.nome || i;
  const pr = { ...f.props };
  if (f.camada === 'validacao') pr.esperado = String(pr.esperado ?? '').replace(/^\[|\]$|"/g, '').split(',').filter(Boolean).map(x => x.trim()).map(n).join(' ou ');
  return { ...f, props: pr, bairro: grade.em(f.ponto || p) };
}

/* ---------- camadas e aparência ---------- */
async function trocarCamada(k, on, quieto) {
  on ? E.camadas.add(k) : E.camadas.delete(k);
  try {
    if (['distritos', 'subprefeituras'].includes(k) && on) await pedirLimites();
    await mapa.camada(k, on, E.opac[k]);
  } catch (e) {
    console.warn(e); E.camadas.delete(k); if (E.aba === 'camadas') pintar(true);
    avisar(`A camada ${CAMADAS[k].nome} não carregou.`, ['Tentar de novo', () => trocarCamada(k, true).then(() => pintar(true))]);
  }
  legenda(); if (!quieto) url();
}
function legenda() { const h = V.legendaMapa({ ligadas: E.camadas, cor: E.cor, tema: E.tema }), l = $('#legenda'); l.innerHTML = h; l.hidden = !h; }
function trocarTema(t, gravar = true) {
  E.tema = html.dataset.tema = t; $('meta[name=theme-color]').content = t === 'escuro' ? '#18201d' : '#0b4f45';
  mapa?.tema(t); if (gravar) guardar('tema', t); legenda();
}
function tres(on, camera) {
  E.tres = on; const b = $('[data-acao=tres]'); b.setAttribute('aria-pressed', on);
  const o = alvo(E.sel); mapa.tres(on, { alvo: camera ? null : o?.tipo === 'bairro' ? o.ponto : null, relevo: (navigator.deviceMemory || 8) >= 4 });
  if (camera) mapa.irPara(camera, { duration: 0, padding: { top: 0, left: 0, right: 0, bottom: 0 } });
}
function folga() {
  if (gav?.movel) { const l = innerWidth > innerHeight; return l ? { top: 70, left: 20, right: Math.min(360, innerWidth * .46) + 16, bottom: 20 } : { top: 84, left: 26, right: 62, bottom: Math.min(innerHeight * .56, (gav.visivel() || 130) + 26) }; }
  return { top: 44, bottom: 44, right: 76, left: document.body.classList.contains('recolhido') ? 44 : $('#painel').offsetWidth + 44 };
}
function irAba(a, manter) {
  if (E.rascunho) { E.rascunho = null; marcarToque(E.ponto); }
  E.aba = a; E.vista = null; mapa.comparar(a === 'medir' && E.juntar.length ? E.juntar : E.comparar);
  document.body.classList.remove('recolhido'); pintar(manter); if (gav.movel && gav.nivel === 'baixo') gav.ir('meio');
}

/* ---------- busca ---------- */
let res = [], cur = -1, tBusca, pedido = 0;
const ICO = { bairro: 'bairro', popular: 'bairro', recenseador: 'bairro', distrito: 'mapa', subprefeitura: 'mapa', regiao: 'mapa', estacao: 'trem', parque: 'parque', rua: 'rua', cep: 'pino', coord: 'pino', recente: 'relogio' };
function mostrarSug() {
  const v = q.value;
  sug.innerHTML = res.length ? res.map((r, i) => { const t = r.tipo === 'recente' ? null : trecho(r.nome, v), n = r.nome; return `<li role="option" id="op${i}" aria-selected="${i === cur}" data-i="${i}">${ico(ICO[r.tipo])}<span><b>${t ? esc(n.slice(0, t[0])) + '<mark>' + esc(n.slice(...t)) + '</mark>' + esc(n.slice(t[1])) : esc(n)}</b><small>${esc(r.sub || '')}</small></span></li>`; }).join('')
    : v.trim().length > 1 ? `<li class="vazio" role="presentation">Nada com “${esc(v.trim())}”. Tente parte do nome, uma rua ou um CEP com 8 números.</li>` : '';
  const a = !!sug.innerHTML; sug.hidden = !a; q.setAttribute('aria-expanded', a); cur >= 0 ? q.setAttribute('aria-activedescendant', 'op' + cur) : q.removeAttribute('aria-activedescendant');
  $('#limpar').hidden = !v; sug.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function fecharSug() { sug.hidden = true; q.setAttribute('aria-expanded', false); res = []; cur = -1; }
async function procurar() {
  const v = q.value, eu = ++pedido; cur = -1; feito = v;
  if (v.trim().length < 2) { res = pegar('recentes', []).map(i => bairros?.get(i)).filter(Boolean).slice(0, 5).map(b => ({ tipo: 'recente', nome: b.nome, sub: `Visto há pouco, em ${b.distrito}`, dado: b })); return mostrarSug(); }
  const c = lerCoordenada(v), cep = lerCep(v);
  if (c) { res = [{ tipo: 'coord', nome: coord(c), sub: grade.em(c) ? `Coordenadas em ${grade.em(c).nome}` : 'Coordenadas fora da capital', dado: c }]; return mostrarSug(); }
  if (cep) {
    try { const r = await D.buscarCep(cep); if (eu !== pedido) return; res = r.map(x => ({ tipo: 'cep', nome: x.cep, sub: `${x.rua}, ${bairros.get(x.bairro)?.nome}`, dado: x })); } catch { res = []; avisar('A busca por CEP não respondeu. Tente de novo.'); }
    return mostrarSug();
  }
  const f = () => busca.procurar(v).map(r => r.tipo === 'rua' ? { ...r, sub: `Rua em ${bairros.get(r.dado[1])?.nome}` } : r);
  res = f(); mostrarSug();
  if (v.trim().length >= 4 && !busca.ruas.length) D.sobDemanda('ruas.json').then(r => { if (!busca.ruas.length) busca.comRuas(r); if (eu === pedido && document.activeElement === q) { res = f(); mostrarSug(); } }).catch(() => {});
}
function escolher(r) {
  if (!r || !podeSair()) return; q.blur(); E.privado = false; focarFicha = true; fecharSug(); q.value = r.tipo === 'recente' ? '' : r.nome; $('#limpar').hidden = !q.value; document.body.classList.remove('recolhido');
  const d = r.dado;
  switch (r.tipo) {
    case 'bairro': case 'recente': return selecionar({ tipo: 'bairro', id: d.id });
    case 'distrito': case 'subprefeitura': return selecionar(d);
    case 'regiao': { const ds = [...limites.distritos.values()].filter(x => x.regiao === d.regiao); limparSelecao(); E.aba = 'explorar'; E.vista = () => `<p class="tipo">Região da cidade</p><h2>${esc(r.nome)}</h2><p class="sub">Divisão em cinco regiões do GeoSampa, ${ds.length} distritos.</p><h3>Distritos</h3><div class="chips">${ds.sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map(x => `<button data-acao="distrito" data-id="${x.id}">${esc(x.nome)}</button>`).join('')}</div>`; pintar(); gav.ir('meio'); return mapa.enquadrar(G.unirCaixas(ds.map(x => x.caixa)), 13); }
    case 'popular': case 'recenseador': {
      const bs = d.bairros.map(i => bairros.get(i)).filter(Boolean); limparSelecao(); E.aba = 'explorar'; E.vista = () => V.nomeAlternativo(d, bs); pintar(); gav.ir('meio');
      if (d.lon) { marcarToque([d.lon, d.lat]); return mapa.irPara({ center: [d.lon, d.lat], zoom: 14.3 }); } return enquadrarVarios(bs.map(b => b.id));
    }
    case 'estacao': case 'parque': { limparSelecao(); E.aba = 'explorar'; const f = { camada: r.tipo === 'estacao' ? 'estacoes' : 'parques', props: d, bairro: grade.em(d.ponto) }; E.vista = () => V.pontoDeInteresse(f); marcarToque(d.ponto); pintar(); gav.ir('meio'); trocarCamada(f.camada, true); return mapa.irPara({ center: d.ponto, zoom: 15 }); }
    case 'coord': return clicarPonto(d, { voar: false }), mapa.irPara({ center: d, zoom: 15.5 });
    case 'cep': case 'rua': {
      const id = r.tipo === 'cep' ? d.bairro : d[1], p = r.tipo === 'cep' ? d.ponto : d[2] ? [d[2], d[3]] : null;
      selecionar({ tipo: 'bairro', id }, { voar: !p }); if (p) { marcarToque(p); mapa.irPara({ center: p, zoom: 15.8 }); } else avisar('Esta rua tem poucos endereços no Censo, então mostro só o bairro.');
    }
  }
}
q.addEventListener('focus', procurar);
q.addEventListener('input', () => { clearTimeout(tBusca); $('#limpar').hidden = !q.value; tBusca = setTimeout(procurar, 60); });
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (res.length) { cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length; mostrarSug(); } }
  else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tBusca); (async () => { if (!res.length || feito !== q.value) await procurar(); escolher(res[Math.max(0, cur)]); })(); }
  else if (e.key === 'Escape') { sug.hidden ? (q.value = '', $('#limpar').hidden = true) : fecharSug(); }
});
sug.addEventListener('pointerdown', e => e.preventDefault());
sug.addEventListener('click', e => { const l = e.target.closest('[data-i]'); if (l) escolher(res[+l.dataset.i]); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.busca')) fecharSug(); if (!e.target.closest('#menu')) fecharMenu(); });

/* ---------- menu ---------- */
let voltaFoco;
function abrirMenu(itens, xy, titulo) {
  const m = $('#menu'); voltaFoco = document.activeElement;
  m.innerHTML = (titulo ? `<p>${esc(titulo)}</p>` : '') + itens.map(([t, i]) => `<button role="menuitem">${ico(i)}${esc(t)}</button>`).join(''); m.hidden = false;
  [...m.querySelectorAll('button')].forEach((b, i) => b.onclick = () => { fecharMenu(); itens[i][2](); });
  m.style.left = Math.max(8, Math.min(xy.x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(xy.y, innerHeight - m.offsetHeight - 8)) + 'px'; m.querySelector('button').focus({ preventScroll: true });
}
function fecharMenu() { $('#menu').hidden = true; }
$('#menu').addEventListener('keydown', e => { const b = [...e.currentTarget.querySelectorAll('button')], i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus(); if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length].focus(); if (e.key === 'Escape') { e.stopPropagation(); fecharMenu(); voltaFoco?.focus?.(); } });

/* ---------- ações ---------- */
function formPonto(p) { E.rascunho = { ponto: p, tipo: 'trabalho' }; marcarToque(p); E.aba = 'morar'; E.vista = () => V.formPonto(p, grade.em(p)?.nome); pintar(); gav.ir('meio'); }
const lerForm = f => Object.fromEntries(new FormData(f));
const arquivo = (aceita, fn) => { const a = $('#arquivo'); a.accept = aceita; a.value = ''; a.onchange = async () => { const f = a.files[0]; if (!f) return; if (f.size > 25e6) return avisar('O arquivo passa de 25 MB. Use um menor.'); try { await fn(f.name, await f.text()); } catch (e) { avisar(e.message); } }; a.click(); };
const nomeArq = b => b.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').toLowerCase();
const TIPO = { geojson: 'application/geo+json', kml: 'application/vnd.google-earth.kml+xml', csv: 'text/csv;charset=utf-8' };
const exportar = (bs, t, n) => { baixar(`${n}.${t}`, t === 'csv' ? X.csvBairros(bs) : X[t](bs), TIPO[t]); avisar('Arquivo baixado.'); };

const acoes = {
  inicio() { limparSelecao(); q.value = ''; $('#limpar').hidden = true; irAba('explorar'); gav.ir('baixo'); url(true); },
  aba({ id }, el) { if (!el.closest('form') && !podeSair()) return; sairModo(); if (id === E.aba && !E.vista && gav.movel) return gav.ir(gav.nivel === 'baixo' ? 'meio' : 'baixo'); irAba(id); },
  bairro: ({ id }) => podeSair() && selecionar({ tipo: 'bairro', id: +id }), distrito: ({ id }) => pedirLimites().then(() => id && selecionar({ tipo: 'distrito', id: +id })).catch(() => avisar('Os limites oficiais não carregaram.')),
  subprefeitura: ({ id }) => pedirLimites().then(() => id && selecionar({ tipo: 'subprefeitura', id: +id })).catch(() => avisar('Os limites oficiais não carregaram.')),
  buscar({ q: t }) { q.value = t; q.focus(); procurar(); }, 'focar-busca': () => q.focus(), 'limpar-busca'() { q.value = ''; q.focus(); procurar(); },
  mais: () => mapa.zoom(1), menos: () => mapa.zoom(-1), norte: () => mapa.norte(),
  cidade() { E.privado = false; mapa.cidade(); }, centralizar: () => enquadrar(alvo(E.sel)), 'ver-tudo': () => mapa.enquadrar(alvo(E.sel).caixa),
  recolher() { const r = document.body.classList.toggle('recolhido'); $('#recolher').setAttribute('aria-expanded', !r); $('#recolher').setAttribute('aria-label', r ? 'Mostrar painel' : 'Recolher painel'); },
  tres() { tres(!E.tres); url(); },
  localizar(_, el) {
    if (!navigator.geolocation) return avisar('Este navegador não informa a localização.');
    el.classList.add('girando');
    navigator.geolocation.getCurrentPosition(r => {
      el.classList.remove('girando'); const p = [r.coords.longitude, r.coords.latitude], b = grade.em(p);
      mapa.marcador('aqui', p, Object.assign(document.createElement('div'), { className: 'aqui' }), { anchor: 'center' });
      E.privado = true;
      if (b) { selecionar({ tipo: 'bairro', id: b.id }, { voar: false }); mapa.irPara({ center: p, zoom: 15.5 }); avisar(`Você está em ${b.nome}, com margem de ${metros(r.coords.accuracy)}.`); } else avisar('Você está fora da capital.');
    }, e => { el.classList.remove('girando'); avisar(e.code === 1 ? 'A localização está bloqueada. Libere nas permissões do navegador.' : 'Não foi possível achar sua localização. Tente ao ar livre ou com o Wi-Fi ligado.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  },
  comparar: () => comparar(E.sel.id), 'tirar-comparar': ({ id }) => comparar(+id),
  'limpar-comparar'() { E.comparar = []; mapa.comparar([]); contador(); pintar(); url(); },
  'exemplo-comparar'() { E.comparar = ['Jardim Paulista', 'Cerqueira César', 'Paraíso'].map(n => [...bairros.values()].find(b => b.nome === n)?.id).filter(Boolean); mapa.comparar(E.comparar); contador(); pintar(); enquadrarVarios(E.comparar); url(); },
  'exportar-comparar': () => { baixar('comparacao-bairros.csv', X.csv(E._csv), TIPO.csv); avisar('Arquivo baixado.'); },
  favorito() { const f = pegar('favoritos', []), id = E.sel.id, tem = f.includes(id); guardar('favoritos', tem ? f.filter(i => i !== id) : [id, ...f]); pintar(true); avisar(tem ? 'Saiu dos favoritos.' : 'Guardado nos favoritos deste navegador.'); },
  async compartilhar() {
    const o = alvo(E.sel), u = location.origin + location.pathname + endereco(true), t = E.aba === 'comparar' && E.comparar.length ? `Comparação: ${E.comparar.map(i => bairros.get(i).nome).join(', ')}` : o ? `${o.nome}, São Paulo` : 'Bairros SP';
    if (navigator.share && gav.movel) { try { return await navigator.share({ title: t, text: t, url: u }); } catch (e) { if (e.name === 'AbortError') return; } }
    copiar(u, 'Link copiado.');
  },
  'copiar-ponto': () => copiar(coord(E.ponto), 'Coordenadas copiadas.'),
  'acoes-bairro'(_, el) {
    const b = alvo(E.sel), r = el.getBoundingClientRect();
    abrirMenu([['Centralizar', 'cidade', () => enquadrar(b)], ['Abrir no Google Maps', 'fora', () => open(`https://www.google.com/maps/search/?api=1&query=${b.ponto[1]},${b.ponto[0]}`, '_blank', 'noopener')], ['Copiar link', 'copiar', () => copiar(location.origin + location.pathname + endereco(true), 'Link copiado.')], ['Copiar coordenadas', 'pino', () => copiar(coord(b.ponto), 'Coordenadas copiadas.')],
      ['Baixar GeoJSON', 'baixar', () => exportar([b], 'geojson', nomeArq(b))], ['Baixar KML', 'baixar', () => exportar([b], 'kml', nomeArq(b))], ['Baixar CSV', 'baixar', () => exportar([b], 'csv', nomeArq(b))]], { x: r.left, y: r.bottom + 6 });
  },
  metodo() { const c = manifesto || { gerado_em: '—' }; E.aba = 'explorar'; E.vista = () => V.metodo(c, manifesto?.validacao_texto, manifesto?.faces_no_proprio_bairro_pct); pintar(); gav.ir('alto'); },
  ir({ ponto }) { const p = ponto.split(',').map(Number); E.privado = true; marcarToque(p); mapa.irPara({ center: p, zoom: 15.5 }); if (gav.nivel === 'alto') gav.ir('meio'); url(); },
  'ver-camada'({ id }) { trocarCamada(id, true); if (id === 'incerteza') avisar('Camada ligada. Desligue em Camadas.'); if (gav.movel) gav.ir('baixo'); },
  'info-camada'(_, el) { const d = el.closest('.camada').querySelector('.det'); d.hidden = !d.hidden; el.setAttribute('aria-expanded', !d.hidden); },
  base({ id }) { E.base = id; mapa.base(id); if (E.aba === 'camadas') pintar(true); url(); }, cor({ id }) { E.cor = id; mapa.cor(id); legenda(); pintar(true); url(); }, tema({ id }) { trocarTema(id); pintar(true); },
  // morar
  'novo-ponto': () => pedirPonto('Toque no lugar que você quer salvar', formPonto),
  'tipo-ponto'({ id }, el) { E.rascunho.tipo = id; el.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el)); const n = painel.querySelector('[name=nome]'); if (Object.values(V.TIPOS_PONTO).some(([x]) => x === n.value)) n.value = V.TIPOS_PONTO[id][0]; },
  'apagar-ponto'({ id }) { const a = pegar('pontos', []); persistir('pontos', a.filter(p => p.id !== id)); pintar(true); avisar('Lugar apagado.', ['Desfazer', () => { persistir('pontos', a); pintar(true); }]); },
  'raio-ponto': ({ id }) => raio(pegar('pontos', []).find(p => p.id === id).ponto, E.raio?.r || 1000),
  'marcar-raio': () => pedirPonto('Toque no centro do raio', p => raio(p, E.raio?.r || 1000)), raio: ({ id }) => raio(E.raio.c, +id), 'raio-todos'() { E.raio.todos = true; pintar(true); }, 'limpar-raio'() { E.raio = null; mapa.desenhar('raio', null); pintar(true); },
  'novo-imovel'() { E.rascunho = {}; E.aba = 'morar'; E.vista = () => V.formImovel(E.rascunho, E.rascunho.ponto && grade.em(E.rascunho.ponto)?.nome); pintar(); gav.ir('alto'); },
  'editar-imovel'({ id }) { E.rascunho = { ...pegar('imoveis', []).find(i => i.id === id) }; E.aba = 'morar'; E.vista = () => V.formImovel(E.rascunho, E.rascunho.ponto && grade.em(E.rascunho.ponto)?.nome); pintar(); gav.ir('alto'); },
  'marcar-imovel'() { Object.assign(E.rascunho, lerForm(painel.querySelector('form'))); pedirPonto('Toque onde fica o imóvel', p => { const f = painel.querySelector('form'); E.rascunho = { ...E.rascunho, ...(f ? lerForm(f) : {}), ponto: p }; pintar(); gav.ir('alto'); }); },
  'apagar-imovel'({ id }) { const a = pegar('imoveis', []); persistir('imoveis', a.filter(i => i.id !== id)); irAba('morar'); avisar('Imóvel apagado.', ['Desfazer', () => { persistir('imoveis', a); pintar(true); }]); },
  'fav-imovel'({ id }) { persistir('imoveis', pegar('imoveis', []).map(i => i.id === id ? { ...i, favorito: !i.favorito } : i)); pintar(true); },
  'filtro-pet'() { E.filtro.pet = !E.filtro.pet; pintar(true); }, 'filtro-fav'() { E.filtro.fav = !E.filtro.fav; pintar(true); }, 'ordem-imovel'() { E.ordem = { custo: 'm2', m2: 'trabalho', trabalho: 'custo' }[E.ordem]; pintar(true); },
  'exportar-imoveis'() { baixar('meus-imoveis.csv', X.csv(pegar('imoveis', []).map(i => ({ nome: i.nome, link: i.link || '', latitude: i.ponto?.[1] ?? '', longitude: i.ponto?.[0] ?? '', bairro: i.ponto ? grade.em(i.ponto)?.nome || '' : '', ...Object.fromEntries(['aluguel', 'condominio', 'iptu', 'seguro', 'taxas'].map(k => [k, numero(i[k])])), custo_mensal: custo(i).total, area: numero(i.area), quartos: numero(i.quartos), vagas: numero(i.vagas), pets: i.pets || '', visita: i.visita || '', favorito: i.favorito ? 'sim' : '', obs: i.obs || '' }))), TIPO.csv); avisar('Arquivo baixado.'); },
  'importar-imoveis': () => arquivo('.csv,text/csv', (n, t) => {
    let ruins = 0; const nb = v => { const n = X.numeroBr(v); if (Number.isNaN(n)) ruins++; return n == null || Number.isNaN(n) ? '' : String(n); }, grau = v => +String(v ?? '').trim().replace(',', '.');
    const l = X.lerCsv(t).filter(x => x.nome); if (!l.length) throw new Error('O CSV precisa de uma coluna chamada nome.');
    const novos = l.map(x => { const la = grau(x.latitude), lo = grau(x.longitude), vale = x.latitude && x.longitude && Math.abs(la) <= 90 && Math.abs(lo) <= 180; if (!vale && (x.latitude || x.longitude)) ruins++; const o = { id: novoId(), nome: x.nome.slice(0, 80), link: /^https?:\/\//.test(x.link) ? x.link : '', pets: x.pets, visita: x.visita, obs: x.obs, favorito: x.favorito === 'sim', ponto: vale ? [lo, la] : null }; for (const k of ['aluguel', 'condominio', 'iptu', 'seguro', 'taxas', 'area', 'quartos', 'vagas']) o[k] = nb(x[k]); return o; });
    persistir('imoveis', [...pegar('imoveis', []), ...novos]); pintar(true); avisar(`${novos.length} ${novos.length === 1 ? 'imóvel importado' : 'imóveis importados'}.${ruins ? ` ${ruins} ${ruins === 1 ? 'valor não foi entendido e ficou' : 'valores não foram entendidos e ficaram'} em branco.` : ''}`);
  }),
  'apagar-tudo'() { if (!confirm('Apagar lugares, imóveis, favoritos e preferências deste navegador? Não dá para desfazer.')) return; apagarTudo(); E.raio = null; mapa.desenhar('raio', null); desenharPessoais(); pintar(); avisar('Tudo apagado deste navegador.'); },
  // medir
  'medir-distancia'() { E.medida = null; mapa.desenhar('medida', null); entrarModo({ tipo: 'medir', pts: [] }); }, 'medir-area'() { E.medida = null; mapa.desenhar('medida', null); entrarModo({ tipo: 'medir', area: true, pts: [] }); },
  'limpar-medida'() { E.medida = null; mapa.desenhar('medida', null); pintar(true); },
  juntar() { entrarModo({ tipo: 'juntar', antes: [...E.juntar] }); mapa.comparar(E.juntar); }, 'limpar-juntar'() { E.juntar = []; mapa.comparar(E.comparar); pintar(); },
  desfazer() { E.modo.pts.pop(); desenharMedida(E.modo); barra(); },
  concluir() {
    const m = E.modo; sairModo(true);
    if (m.tipo === 'medir') { if (m.pts.length > (m.area ? 2 : 1)) { const an = [...m.pts, m.pts[0]]; E.medida = m.area ? V.medida('Área', areaM2(G.area({ type: 'Polygon', coordinates: [an] })), `Contorno de ${metros(G.comprimento(an))}`) : V.medida('Distância', metros(G.comprimento(m.pts)), m.pts.length > 2 ? `${m.pts.length - 1} trechos em linha reta` : 'em linha reta'); } else mapa.desenhar('medida', null); }
    irAba('medir');
  },
  cancelar() { sairModo(); if (!painel.querySelector('form')) pintar(true); },
  'exp-sel': ({ id }) => exportar(E.juntar.map(i => bairros.get(i)), id, 'bairros-selecionados'),
  'importar-geo': () => arquivo('.geojson,.json,.kml', (n, t) => { const f = X.lerGeo(n, t); mapa.desenhar('importado', f); mapa.enquadrar(G.unirCaixas(f.features.map(x => G.caixa(x.geometry)))); E.importado = n; pintar(true); avisar(`${n} aberto, com ${f.features.length} ${f.features.length === 1 ? 'item' : 'itens'}.`); }),
  'limpar-geo'() { mapa.desenhar('importado', null); E.importado = null; pintar(true); },
  async imagem() {
    const c = await mapa.imagem(); if (!c) return avisar('O mapa simples não gera imagem.');
    const x = c.getContext('2d'), s = devicePixelRatio || 1, t = `Bairros SP. Limites não oficiais. ${E.base === 'foto' ? 'Ortofoto 2020: GeoSampa/PMSP, CC BY-SA 4.0. ' : E.base === 'mapa' ? '© OpenFreeMap © OpenMapTiles. ' : ''}Dados © OpenStreetMap, IBGE, GeoSampa`;
    x.font = `${12 * s}px Archivo, sans-serif`; const w = x.measureText(t).width; x.fillStyle = '#ffffffe0'; x.fillRect(0, c.height - 22 * s, w + 16 * s, 22 * s); x.fillStyle = '#16211d'; x.fillText(t, 8 * s, c.height - 7 * s);
    c.toBlob(b => b ? (baixar('bairros-sp.png', b), avisar('Imagem baixada.')) : avisar('Não foi possível gerar a imagem.'));
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-acao]'); if (b && !b.disabled) acoes[b.dataset.acao]?.(b.dataset, b); });
document.addEventListener('input', e => {
  const { acaoTroca: a, id } = e.target.dataset;
  if (a === 'opacidade') { E.opac[id] = +e.target.value; mapa.opacidade(id, +e.target.value); }
  if (a === 'peso') e.target.previousElementSibling.textContent = e.target.value;
});
document.addEventListener('change', e => {
  const { acaoTroca: a, id } = e.target.dataset;
  if (a === 'camada') trocarCamada(id, e.target.checked).then(() => { pintar(true); painel.querySelector(`[data-acao-troca=camada][data-id="${id}"]`)?.focus({ preventScroll: true }); });
  if (a === 'peso') { E.pesos[id] = +e.target.value; guardar('pesos', E.pesos); pintar(true); painel.querySelector(`[data-acao-troca=peso][data-id="${id}"]`)?.focus({ preventScroll: true }); }
  if (a === 'raio-livre') { const v = +e.target.value; v >= 50 && v <= 30000 ? raio(E.raio.c, v) : avisar('Use um raio entre 50 e 30.000 metros.'); }
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, v = lerForm(f); sairModo();
  if (f.dataset.form === 'ponto') { persistir('pontos', [...pegar('pontos', []), { id: novoId(), nome: v.nome.trim() || 'Lugar', tipo: E.rascunho.tipo, ponto: E.rascunho.ponto }]); marcarToque(null); avisar('Lugar salvo neste navegador.'); }
  if (f.dataset.form === 'imovel') { const i = { ...E.rascunho, ...v, id: f.dataset.id || novoId() }; if (i.link && !/^https?:\/\//.test(i.link)) i.link = ''; const a = pegar('imoveis', []); persistir('imoveis', f.dataset.id ? a.map(x => x.id === i.id ? i : x) : [...a, i]); avisar('Imóvel salvo neste navegador.'); }
  E.rascunho = null; irAba('morar');
});
addEventListener('keydown', e => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); q.focus(); q.select(); }
  if (e.key === 'Enter' && E.modo?.tipo === 'medir' && !/BUTTON|INPUT/.test(e.target.tagName)) acoes.concluir();
  if (e.key === 'Escape' && !e.target.closest?.('.busca, form')) { if (!$('#menu').hidden) fecharMenu(); else if (E.modo) acoes.cancelar(); else if ((E.sel || E.vista) && !painel.querySelector('form')) { limparSelecao(); pintar(); url(true); } }
});

function montarFixos() {
  $('#abas').innerHTML = ABAS.map(([k, t, i]) => `<button data-acao="aba" data-id="${k}" aria-current="${k === 'explorar'}">${ico(i)}<span>${t}</span></button>`).join('');
  $('#limpar').innerHTML = ico('x'); $('#recolher').innerHTML = ico('esq'); $('#bussola').innerHTML = ico('norte');
  for (const [a, i] of [['localizar', 'local'], ['cidade', 'cidade'], ['mais', 'mais'], ['menos', 'menos']]) $(`[data-acao=${a}]`).innerHTML = ico(i);
}
iniciar();
