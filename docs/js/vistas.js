// Conteúdo do painel. Funções puras: recebem dados, devolvem HTML.
import { esc, num, metros, km2, coord, pct, plural, lista, areaM2, reais } from './formato.js';
import { ico, botao } from './ui.js';
import { CAMADAS, GRUPOS, CLASSES, DIVERGENCIA, temOpacidade } from './camadas.js';
import { BASES, CORES, legendaCor } from './estilo.js';

const h2 = n => `<h2 tabindex="-1" class="${n.length > 24 ? 'longo' : ''}" id="titulo">${esc(n)}</h2>`;
const elo = (acao, id, t) => `<button data-acao="${acao}" data-id="${id}">${esc(t)}</button>`;
const chips = (bs, on) => `<div class="chips">${bs.map(b => `<button data-acao="bairro" data-id="${b.id}" ${on === b.id ? 'aria-current="true"' : ''}>${esc(b.nome)}</button>`).join('')}</div>`;
const fato = (t, v, s) => `<div><dt>${t}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`;
export const legenda = itens => `<div class="leg">${itens.map(([c, t]) => `<span><i style="--c:${c}"></i>${esc(t)}</span>`).join('')}</div>`;

export function inicio({ cidade: c, favoritos, recentes }) {
  return `<p class="tipo">Atlas dos bairros</p>${h2('São Paulo, bairro a bairro')}
  <p class="sub">Toque em qualquer ponto do mapa para saber que bairro é.</p>
  ${favoritos.length ? `<h3>Favoritos</h3>${chips(favoritos)}` : ''}
  ${recentes.length ? `<h3>Vistos há pouco</h3>${chips(recentes)}` : ''}
  <dl class="fatos">${fato('Bairros postais', num(c.bairros), `em ${num(c.componentes)} áreas contínuas`)}${fato('Distritos oficiais', num(c.distritos), `em ${c.subprefeituras} subprefeituras`)}
  ${fato('Área do município', `${num(c.area_municipal_km2)} km²`, `${num(c.area_coberta_pct, 2)}% coberta pelos bairros`)}${fato('Endereços usados', `${num(c.enderecos / 1e6, 1)} mi`, 'Censo 2022')}</dl>
  <h3>Comece por aqui</h3><div class="chips">${['Jardins', 'Pinheiros', 'Vila Madalena', 'Moema', 'Tatuapé', 'Santana'].map(n => `<button data-acao="buscar" data-q="${n}">${n}</button>`).join('')}</div>
  <p class="nota">A cidade não tem bairros com limite oficial. Estes foram reconstruídos a partir da divisão dos Correios e dos endereços do Censo. <button class="elo" data-acao="metodo">Como foi feito</button></p>`;
}

function evidencia(b) {
  const e = b.evidencia; if (!e) return '';
  const ks = Object.keys(CLASSES).filter(k => e.perimetro_pct?.[k] > 0);
  return `<h3>Evidência do limite</h3><p>${`<strong>${CLASSES[e.classe]?.[0] || '—'}.</strong> ${esc(e.motivo || '')}`}</p>
  <div class="fita" role="img" aria-label="${ks.map(k => `${CLASSES[k][0]} ${pct(e.perimetro_pct[k])}`).join(', ')}">${ks.map(k => `<i style="--c:${CLASSES[k][1]};--f:${e.perimetro_pct[k]}"></i>`).join('')}</div>
  <div class="leg">${ks.map(k => `<span><i style="--c:${CLASSES[k][1]}"></i>${CLASSES[k][0]} ${pct(e.perimetro_pct[k])}</span>`).join('')}</div>
  <p class="ajuda">Parte do contorno em cada classe. É uma regra de leitura, não uma probabilidade. <button class="elo" data-acao="ver-camada" data-id="incerteza">Ver no mapa</button></p>`;
}

export function pontoClicado(p) {
  if (!p) return '';
  const { ponto, borda, divisa, distrito } = p;
  const perto = borda < 25;
  return `<div class="aviso ${perto ? '' : 'ok'}">${perto && divisa ? `<strong>Este ponto está na divisa.</strong> Pode ser ${esc(p.bairro)} ou ${esc(divisa)}: a linha fica a ${metros(borda)}, dentro da margem do traçado.`
    : `O ponto marcado fica a ${metros(borda)} da divisa${divisa ? ` com ${esc(divisa)}` : ''}.`}${distrito ? ` Distrito oficial neste ponto: ${esc(distrito)}.` : ''}<br><button class="elo" data-acao="copiar-ponto">${coord(ponto)}</button></div>`;
}

export function bairro(b, x) {
  const n = b.enderecos_no_poligono ?? b.enderecos, dif = b.enderecos_no_poligono != null && Math.abs(b.enderecos_no_poligono - b.enderecos) > .1 * b.enderecos;
  return `<p class="tipo">Bairro postal</p>${h2(b.nome)}
  <p class="sub">Distrito ${elo('distrito', x.distritoId, b.distrito)}, subprefeitura ${elo('subprefeitura', x.subId, b.subprefeitura)}, região ${esc(b.regiao)}</p>
  <div class="acoes juntas">${botao('comparar', x.comparando ? 'Na comparação' : 'Comparar', 'comparar', x.comparando ? 'on' : 'p', `aria-pressed="${x.comparando}"`)}${botao('compartilhar', 'Compartilhar', 'compartilhar')}
  ${botao('favorito', '', 'estrela', `q fav ${x.favorito ? 'on' : ''}`, `aria-pressed="${x.favorito}" aria-label="${x.favorito ? 'Tirar dos favoritos' : 'Favoritar'}"`)}${botao('acoes-bairro', '', 'pontos', 'q', 'aria-label="Mais ações" aria-haspopup="menu"')}</div>
  ${pontoClicado(x.ponto)}
  ${b.distancia_partes_m > 1000 ? `<div class="aviso"><strong>Este nome aparece em áreas separadas.</strong> São ${b.partes} partes, a mais distante a ${metros(b.distancia_partes_m)} em linha reta. Podem ser bairros homônimos ou um erro na base de CEPs. <button class="elo" data-acao="ver-tudo">Ver todas as partes</button></div>` : ''}
  <dl class="fatos">${fato('Área', `${num(b.area_km2, b.area_km2 < 1 ? 3 : 2)} km²`, `${num(b.area_km2 * 100, b.area_km2 < .1 ? 1 : 0)} hectares`)}${fato('Contorno', `${num(b.perimetro_km, 1)} km`, b.partes > 1 ? `${b.partes} partes` : 'uma área contínua')}
  ${fato('Endereços', num(n), 'não é número de moradores')}${fato('Endereços por km²', num(b.densidade), x.densidadePos)}</dl>
  ${dif ? `<p class="ajuda">Pelos CEPs, são ${num(b.enderecos)} endereços com este nome. ${num(n)} é o que cai dentro do contorno.</p>` : ''}
  ${b.distritos.length > 1 ? `<h3>Passa por ${b.distritos.length} distritos</h3>${b.distritos.map(([d, p]) => `<div class="barra" style="--p:${p}%"><span>${esc(d)}</span><b>${pct(p)}</b><i></i></div>`).join('')}` : ''}
  ${x.perto}
  ${evidencia(b)}
  <h3>${plural(x.vizinhos.length, 'bairro vizinho', 'bairros vizinhos')}</h3>${chips(x.vizinhos)}
  ${x.nomes.length ? `<h3>Outros nomes usados aqui</h3><p>${esc(lista(x.nomes.map(n => n.nome)))}</p><p class="ajuda">Nomes do OpenStreetMap e do caderno dos recenseadores que caem neste bairro.</p>` : ''}
  <h3>Detalhes</h3><div class="linhas">
  <div><span class="r">Identificador</span><span class="v">${x.idt}</span></div>
  <div><span class="r">Ponto de referência<small>Dentro do bairro, longe da borda</small></span><span class="v">${coord(b.ponto, 4)}</span></div>
  <div><span class="r">Centroide</span><span class="v">${coord(b.centroide, 4)}</span></div>
  ${b.faces != null ? `<div><span class="r">Faces de quadra</span><span class="v">${num(b.faces)}</span></div>` : ''}${b.ceps != null ? `<div><span class="r">CEPs</span><span class="v">${num(b.ceps)}</span></div>` : ''}</div>
  <p class="nota">Limite reconstruído, não oficial. Fontes: IBGE (CNEFE 2022), base de CEPs de 2018 e OpenStreetMap. <button class="elo" data-acao="metodo">Metodologia</button></p>`;
}

export function perto(ests, parques) {
  const l = (i, r) => `<div><button class="r" data-acao="ir" data-ponto="${i.ponto}">${esc(i.nome)}<small>${esc(r)}</small></button><span class="v">${i.dentro ? 'no bairro' : metros(i.d)}</span></div>`;
  return `<h3>Perto daqui</h3><div class="linhas">${ests.map(e => l(e, `${e.tipo}, linha ${lista(e.linhas.map(n => n.replace('-', ' ')))}`)).join('')}${parques.map(p => l(p, p.tipo)).join('')}</div>
  <p class="ajuda">Linha reta até o ponto de referência do bairro. O caminho a pé é maior.</p>`;
}

export function limite(d, x) {
  const nome = d.tipo === 'distrito' ? 'Distrito oficial' : 'Subprefeitura';
  return `<p class="tipo">${nome}</p>${h2(d.nome)}<p class="sub">${d.subprefeitura ? `Subprefeitura ${elo('subprefeitura', x.subId, d.subprefeitura)}, região` : 'Região'} ${esc(d.regiao)}</p>
  <div class="acoes">${botao('compartilhar', 'Compartilhar', 'compartilhar')}${botao('centralizar', 'Centralizar', 'cidade')}</div>${pontoClicado(x.ponto)}
  <dl class="fatos">${fato('Área oficial', `${num(d.area_km2, 1)} km²`)}${fato('Bairros postais', num(x.bairros.length), 'com a maior parte aqui')}${x.distritos ? fato('Distritos', num(x.distritos.length)) : ''}</dl>
  ${x.distritos ? `<h3>Distritos</h3><div class="chips">${x.distritos.map(k => `<button data-acao="distrito" data-id="${k.id}">${esc(k.nome)}</button>`).join('')}</div>` : ''}
  <h3>Bairros</h3>${chips(x.bairros)}
  <p class="nota">Limite oficial do GeoSampa, Prefeitura de São Paulo (CC BY-SA 4.0), simplificado para o mapa.</p>`;
}

export function nomeAlternativo(n, bs) {
  const t = { popular: 'Nome popular', imobiliario: 'Nome imobiliário', grafia: 'Outra grafia', recenseador: 'Nome anotado no Censo', absorvido: 'Bairro postal sem área própria' }[n.tipo];
  return `<p class="tipo">${t}</p>${h2(n.nome)}<p>${esc(n.nota)}</p>
  <h3>${bs.length > 1 ? 'Bairros postais ligados a este nome' : 'Bairro postal'}</h3>${chips(bs)}
  <p class="nota">Fonte: ${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.fonte)}</a>` : esc(n.fonte)}. ${n.tipo === 'absorvido' ? '' : 'O mapa não desenha limite para este nome porque nenhuma fonte define um.'}</p>`;
}

export function foraDaCidade(p) {
  return `<p class="tipo">Ponto no mapa</p>${h2('Fora da capital')}<p>Este ponto não cai em nenhum bairro do município de São Paulo.</p><p class="sub">${coord(p)}</p>`;
}

export function camadas({ ligadas, opac, cor, base, simples, manifesto, tema }) {
  const item = ([k, c]) => {
    const on = ligadas.has(k), m = manifesto?.camadas?.[c.chave];
    return `<div class="camada" data-camada="${k}"><div class="cab"><label><input type="checkbox" class="chave" role="switch" data-acao-troca="camada" data-id="${k}" ${on ? 'checked' : ''}><span>${esc(c.nome)}</span></label>
    <button class="ic" data-acao="info-camada" data-id="${k}" aria-label="Sobre ${esc(c.nome)}" aria-expanded="false">${ico('info')}</button></div>
    ${on && temOpacidade(c) ? `<div class="op"><span>Opacidade</span><input type="range" min="0.1" max="1" step="0.05" value="${opac[k] ?? .6}" data-acao-troca="opacidade" data-id="${k}" aria-label="Opacidade de ${esc(c.nome)}"></div>` : ''}
    <div class="det" hidden><p>${esc(c.texto)}</p><p>Fonte: ${esc(c.fonte)}. ${m ? `Baixado em ${m.baixado_em.split('-').reverse().join('/')}. ` : c.data ? `${esc(c.data)}. ` : ''}Licença ${esc(c.licenca)}.${c.zoom ? ` Leitura ${esc(c.zoom)}.` : ''}</p></div></div>`;
  };
  return `<h2>Camadas</h2>
  ${simples ? '<div class="aviso">Este aparelho não tem WebGL. O mapa simples não muda de base, de cor nem mostra 3D.</div>' : `<h3>Mapa-base</h3><div class="chips">${Object.entries(BASES).map(([k, b]) => `<button data-acao="base" data-id="${k}" aria-pressed="${base === k}">${b.nome}</button>`).join('')}</div>
  <h3>Cor dos bairros</h3><div class="chips">${Object.entries(CORES).map(([k, b]) => `<button data-acao="cor" data-id="${k}" aria-pressed="${cor === k}">${b.nome}</button>`).join('')}</div>`}
  <h3>Aparência</h3><div class="chips"><button data-acao="tema" data-id="claro" aria-pressed="${tema === 'claro'}">Clara</button><button data-acao="tema" data-id="escuro" aria-pressed="${tema === 'escuro'}">Escura</button></div>
  ${GRUPOS.map(g => `<h3>${g}</h3>${Object.entries(CAMADAS).filter(([, c]) => c.grupo === g).map(item).join('')}`).join('')}`;
}

export function legendaMapa({ ligadas, cor, tema }) {
  const r = [], c = legendaCor(cor, tema);
  if (c) r.push(`<div><strong>${c.titulo}</strong>${legenda(c.itens)}</div>`);
  for (const k of ligadas) { const l = CAMADAS[k]; if (l?.legenda) r.push(`<div>${l.legenda.length > 1 ? `<strong>${esc(l.nome)}</strong>` : ''}${legenda(l.legenda)}</div>`); }
  return r.join('');
}

export function comparar({ bairros: bs, linhas, pesos, notas, temPontos }) {
  if (!bs.length) return `<h2>Comparar bairros</h2><p>Escolha até cinco bairros para ver lado a lado.</p><div class="acoes">${botao('focar-busca', 'Buscar um bairro', 'busca', 'p')}</div><p class="ajuda">No mapa, toque num bairro e depois em Comparar.</p>
    <h3>Um exemplo</h3><div class="acoes">${botao('exemplo-comparar', 'Jardim Paulista, Cerqueira César e Paraíso', 'comparar')}</div>`;
  const P = [['estacao', 'Estação perto'], ['parque', 'Parque perto'], ['ponto', 'Perto dos meus pontos'], ['calmo', 'Menos endereços por km²'], ['evidencia', 'Limite bem sustentado']];
  return `<h2>Comparar bairros</h2><p class="sub">${bs.length} de 5</p>
  <div class="rol" tabindex="0" role="region" aria-label="Tabela de comparação, role para o lado"><table><thead><tr><th scope="col"><span class="tipo">Critério</span></th>${bs.map(b => `<th scope="col"><button data-acao="bairro" data-id="${b.id}">${esc(b.nome)}</button><br><button class="tira" data-acao="tirar-comparar" data-id="${b.id}" aria-label="Tirar ${esc(b.nome)}">Tirar</button></th>`).join('')}</tr></thead>
  <tbody>${notas ? `<tr><th scope="row">Nota com os seus pesos</th>${notas.map(n => `<td class="${n.melhor ? 'melhor' : ''}">${num(n.v)} de 100</td>`).join('')}</tr>` : ''}
  ${linhas.map(l => `<tr><th scope="row">${esc(l.nome)}</th>${l.v.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="acoes">${botao('compartilhar', 'Compartilhar', 'compartilhar', 'p')}${botao('exportar-comparar', 'Baixar CSV', 'baixar')}${botao('limpar-comparar', 'Limpar', 'x')}</div>
  <h3>O que pesa para você</h3><p class="ajuda">Deixe em zero o que não importa. ${temPontos ? '' : 'Para usar a distância do trabalho ou da faculdade, cadastre um ponto em Morar.'}</p>
  ${P.filter(([k]) => k !== 'ponto' || temPontos).map(([k, n]) => `<label class="passo"><span>${n}</span><output>${pesos[k] || 0}</output><input type="range" min="0" max="5" value="${pesos[k] || 0}" data-acao-troca="peso" data-id="${k}" aria-label="Peso: ${n}"></label>`).join('')}
  <p class="nota">Como a nota é feita: em cada critério, o melhor bairro da tabela vale 100 e o pior vale 0, com os outros na proporção entre eles. A nota é a média desses valores, usando os seus pesos. Ela só compara os bairros desta tabela e não mede qualidade de vida.</p>`;
}

export const TIPOS_PONTO = { trabalho: ['Trabalho', 'trabalho'], casa: ['Casa', 'casa'], faculdade: ['Faculdade', 'estudo'], escola: ['Escola', 'estudo'], academia: ['Academia', 'academia'], hospital: ['Hospital', 'hospital'], estacao: ['Estação', 'trem'], outro: ['Outro', 'pino'] };
export function morar({ pontos, imoveis, raio, resRaio, filtro, ordem }) {
  return `<h2>Explorar para morar</h2><p class="sub">Seus lugares, raios e imóveis. Tudo fica só neste navegador.</p>
  <h3>Meus lugares</h3>${pontos.map(p => `<div class="item"><span class="alf" style="filter:none"><span>${ico(TIPOS_PONTO[p.tipo]?.[1])}</span></span><button class="c" data-acao="ir" data-ponto="${p.ponto}"><b>${esc(p.nome)}</b><small>${esc(p.bairro || coord(p.ponto, 4))}</small></button>
  <button class="ic" data-acao="raio-ponto" data-id="${p.id}" aria-label="Criar raio em volta de ${esc(p.nome)}">${ico('raio')}</button><button class="ic" data-acao="apagar-ponto" data-id="${p.id}" aria-label="Apagar ${esc(p.nome)}">${ico('lixo')}</button></div>`).join('') || '<p class="ajuda">Marque o trabalho ou a faculdade para ver a distância até cada bairro.</p>'}
  <div class="acoes">${botao('novo-ponto', 'Adicionar lugar', 'mais', pontos.length ? '' : 'p')}</div>
  <h3>Raio no mapa</h3>${raio ? resRaio : '<p class="ajuda">Mostra os bairros a uma certa distância, em linha reta.</p>'}
  <div class="acoes">${botao('marcar-raio', raio ? 'Mudar o centro' : 'Escolher o centro', 'raio')}${raio ? botao('limpar-raio', 'Tirar raio', 'x') : ''}</div>
  <h3>Meus imóveis</h3>${imoveis.length ? `<div class="chips"><button data-acao="filtro-pet" aria-pressed="${!!filtro.pet}">Aceita pets</button><button data-acao="filtro-fav" aria-pressed="${!!filtro.fav}">Favoritos</button><button data-acao="ordem-imovel">Ordem: ${ordem === 'm2' ? 'custo por m²' : ordem === 'trabalho' ? 'distância' : 'custo mensal'}</button></div>` : '<p class="ajuda">Guarde os apartamentos que você está vendo e compare o custo mensal completo.</p>'}
  ${imoveis.filter(i => (!filtro.pet || i.pets === 'sim') && (!filtro.fav || i.favorito)).map(cartaoImovel).join('') || (imoveis.length ? '<p class="ajuda">Nenhum imóvel com esse filtro.</p>' : '')}
  <div class="acoes">${botao('novo-imovel', 'Adicionar imóvel', 'mais')}${botao('importar-imoveis', 'Importar CSV', 'fora')}${imoveis.length ? botao('exportar-imoveis', 'Baixar CSV', 'baixar') : ''}</div>
  ${pontos.length || imoveis.length ? `<div class="acoes">${botao('apagar-tudo', 'Apagar tudo deste navegador', 'lixo', 'perigo')}</div>` : ''}
  <p class="nota">Links compartilhados nunca levam seus lugares, imóveis nem a sua posição. Se um bairro estiver aberto na ficha, o link leva o nome dele.</p>`;
}
function cartaoImovel(i) {
  const c = i.custo, f = c.faltam.length;
  return `<div class="item"><button class="c" data-acao="editar-imovel" data-id="${i.id}"><b>${esc(i.nome)}</b><small>${[i.bairroNome, i.area && `${num(i.area)} m²`, i.quartos && plural(+i.quartos, 'quarto', 'quartos'), i.dist != null && `${metros(i.dist)} de ${i.distNome}`].filter(Boolean).map(esc).join(', ')}</small>
  <small>${c.total == null ? 'Custo desconhecido' : `<strong>${reais(c.total)}</strong> por mês${c.m2 ? `, ${reais(c.m2)} por m²` : ''}`}${f && c.total != null ? `. Falta informar ${esc(lista(c.faltam))}` : ''}</small></button>
  ${/^https?:\/\//.test(i.link || '') ? `<a class="ic" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir o anúncio de ${esc(i.nome)}">${ico('fora')}</a>` : ''}<button class="ic" data-acao="fav-imovel" data-id="${i.id}" aria-pressed="${!!i.favorito}" aria-label="${i.favorito ? 'Tirar dos favoritos' : 'Favoritar'}"><span style="color:${i.favorito ? 'var(--ambar)' : 'inherit'}">${ico('estrela').replace('fill="none"', '')}</span></button></div>`;
}
export function resultadoRaio(r) {
  const T = [500, 1000, 2000, 3000, 5000, 10000];
  return `<p>${plural(r.tocados.length, 'bairro tocado', 'bairros tocados')}, ${num(r.dentro)} por inteiro.</p>
  <div class="chips" style="margin-top:9px">${T.map(t => `<button data-acao="raio" data-id="${t}" aria-pressed="${r.r === t}">${metros(t)}</button>`).join('')}</div>
  <label class="campo">Outro raio, em metros<input type="number" min="50" max="30000" step="50" value="${Math.round(r.r)}" data-acao-troca="raio-livre"></label>
  <div class="linhas" style="margin-top:10px">${r.tocados.slice(0, r.todos ? 999 : 8).map(t => `<div><button class="r" data-acao="bairro" data-id="${t.b.id}">${esc(t.b.nome)}</button><span class="v">${t.p >= 99.95 ? 'inteiro' : `${pct(t.p)} <small>da área</small>`}</span></div>`).join('')}</div>
  ${r.tocados.length > 8 && !r.todos ? `<button class="elo" data-acao="raio-todos">Ver os ${num(r.tocados.length)} bairros</button>` : ''}
  ${r.estacoes.length ? `<p style="margin-top:12px"><strong>Estações no raio:</strong> ${esc(lista(r.estacoes.slice(0, 12)))}${r.estacoes.length > 12 ? ` e mais ${r.estacoes.length - 12}` : ''}.</p>` : '<p style="margin-top:12px">Nenhuma estação de metrô ou trem dentro do raio.</p>'}
  ${r.parques.length ? `<p style="margin-top:6px"><strong>Parques no raio:</strong> ${esc(lista(r.parques.slice(0, 8)))}${r.parques.length > 8 ? ` e mais ${r.parques.length - 8}` : ''}.</p>` : ''}
  <p class="ajuda">É um círculo em linha reta. Não considera ruas, morros nem trânsito.</p>`;
}
export function formPonto(ponto, onde) {
  return `<p class="tipo">Novo lugar</p><h2>Que lugar é este?</h2><p class="sub">${esc(onde || '')} ${coord(ponto, 5)}</p><form data-form="ponto"><div class="chips" style="margin-top:14px" role="group" aria-label="Tipo">${Object.entries(TIPOS_PONTO).map(([k, [n]], i) => `<button type="button" data-acao="tipo-ponto" data-id="${k}" aria-pressed="${i === 0}">${n}</button>`).join('')}</div>
  <label class="campo">Nome<input name="nome" value="Trabalho" maxlength="60" required></label><div class="acoes"><button class="bt p" type="submit">Salvar neste navegador</button>${botao('aba', 'Cancelar', '', '', 'data-id="morar" type="button"')}</div></form>`;
}
export function formImovel(i = {}, bairroNome) {
  const c = (n, t, tipo = 'text', ex = '') => `<label class="campo">${t}<input name="${n}" type="${tipo}" ${tipo === 'number' ? 'min="0" step="any" inputmode="decimal"' : ''} value="${esc(i[n] ?? '')}" ${ex}></label>`;
  const s = (n, t, ops) => `<label class="campo">${t}<select name="${n}">${ops.map(([v, r]) => `<option value="${v}" ${String(i[n] ?? '') === v ? 'selected' : ''}>${r}</option>`).join('')}</select></label>`;
  return `<p class="tipo">Meus imóveis</p><h2>${i.id ? 'Editar imóvel' : 'Novo imóvel'}</h2><form data-form="imovel" data-id="${i.id || ''}">${c('nome', 'Nome', 'text', 'required maxlength="80" placeholder="Apartamento da rua tal"')}${c('link', 'Link do anúncio', 'url', 'placeholder="https://"')}
  <div class="item" style="margin-top:12px"><div class="c"><b>${i.ponto ? esc(bairroNome || 'Fora da capital') : 'Sem localização'}</b><small>${i.ponto ? coord(i.ponto, 5) : 'Marque para ver no mapa e medir distâncias'}</small></div>${botao('marcar-imovel', i.ponto ? 'Mudar' : 'Marcar no mapa', 'pino', '', 'type="button"')}</div>
  <h3>Custo por mês, em reais</h3><p class="ajuda">Deixe em branco o que você não sabe. Branco não conta como zero.</p><div class="dois">${c('aluguel', 'Aluguel', 'number')}${c('condominio', 'Condomínio', 'number')}${c('iptu', 'IPTU', 'number')}${c('seguro', 'Seguro', 'number')}${c('taxas', 'Outras taxas', 'number')}</div>
  <h3>O imóvel</h3><div class="dois">${c('area', 'Área em m²', 'number')}${c('quartos', 'Quartos', 'number')}${c('vagas', 'Vagas', 'number')}${s('pets', 'Aceita pets', [['', 'Não sei'], ['sim', 'Sim'], ['nao', 'Não']])}</div>
  ${s('visita', 'Visita', [['', 'Não marcada'], ['marcada', 'Marcada'], ['feita', 'Feita'], ['descartado', 'Descartado']])}<label class="campo">Observações<textarea name="obs" rows="3" maxlength="1000">${esc(i.obs || '')}</textarea></label>
  <div class="acoes"><button class="bt p" type="submit">Salvar</button>${botao('aba', 'Cancelar', '', '', 'data-id="morar" type="button"')}${i.id ? botao('apagar-imovel', 'Apagar', 'lixo', 'perigo', `data-id="${i.id}" type="button"`) : ''}</div></form>`;
}

export function medir({ selecao, areaSel, importado, medida }) {
  return `<h2>Medir e exportar</h2>${medida ? medida + `<div class="acoes">${botao('limpar-medida', 'Limpar medição', 'x')}</div>` : ''}
  <div class="acoes">${botao('medir-distancia', 'Distância', 'regua', 'p')}${botao('medir-area', 'Área', 'area', 'p')}${botao('marcar-raio', 'Raio', 'raio', 'p')}</div><p class="ajuda">Toque no mapa para marcar cada ponto. As medidas são em linha reta, no plano SIRGAS 2000 / UTM 23S.</p>
  <h3>Juntar bairros</h3>${selecao.length ? `${chips(selecao)}<dl class="fatos">${fato('Área somada', km2(areaSel))}${fato('Bairros', num(selecao.length))}</dl>` : '<p class="ajuda">Selecione vários bairros para somar a área e baixar tudo num arquivo só.</p>'}
  <div class="acoes">${botao('juntar', selecao.length ? 'Escolher mais' : 'Escolher no mapa', 'bairro')}${selecao.length ? botao('limpar-juntar', 'Limpar', 'x') : ''}</div>
  ${selecao.length ? `<div class="acoes">${botao('exp-sel', 'GeoJSON', 'baixar', '', 'data-id="geojson"')}${botao('exp-sel', 'KML', 'baixar', '', 'data-id="kml"')}${botao('exp-sel', 'CSV', 'baixar', '', 'data-id="csv"')}</div>` : ''}
  <h3>Seu arquivo no mapa</h3><p class="ajuda">Abra um GeoJSON ou KML para comparar com os bairros. Ele não sai do seu aparelho.</p><div class="acoes">${botao('importar-geo', 'Abrir arquivo', 'fora')}${importado ? botao('limpar-geo', 'Tirar do mapa', 'x') : ''}</div>
  <h3>Imagem</h3><div class="acoes">${botao('imagem', 'Baixar imagem do mapa', 'baixar')}</div>`;
}
export const medida = (t, v, s) => `<div class="aviso ok"><strong>${t}: ${v}</strong>${s ? `<br>${s}` : ''}</div>`;

export function pontoDeInteresse(f) {
  const p = f.props;
  if (f.camada === 'validacao') {
    const c = DIVERGENCIA[p.classe] || ['—', '#888'];
    return `<p class="tipo">Conferência</p>${h2(p.nome)}<p><span class="leg"><span><i style="--c:${c[1]}"></i>${c[0]}</span></span></p><div class="linhas" style="margin-top:12px"><div><span class="r">Bairro esperado</span><span class="v">${esc(p.esperado)}</span></div><div><span class="r">Bairro encontrado</span><span class="v">${esc(p.encontrado || 'nenhum')}</span></div>
    <div><span class="r">Distância até o esperado</span><span class="v">${p.dist_m > 0 ? metros(p.dist_m) : 'dentro'}</span></div><div><span class="r">Origem do ponto</span><span class="v">${esc(p.origem)}</span></div></div>${p.nota ? `<p class="ajuda">${esc(p.nota)}</p>` : ''}<p class="nota">Divergir não quer dizer que um dos lados está errado. No OpenStreetMap o nome costuma marcar o centro de um distrito, que os Correios dividem em bairros menores.</p>`;
  }
  const linhas = p.linhas ? (typeof p.linhas === 'string' ? JSON.parse(p.linhas) : p.linhas) : null;
  return `<p class="tipo">${esc(p.tipo && f.camada !== 'estacoes' ? p.tipo : { estacoes: `Estação de ${p.tipo === 'Trem' ? 'trem' : 'metrô'}`, terminais: 'Terminal', parques: 'Parque' }[f.camada] || '')}</p>${h2(p.nome || 'Sem nome')}${linhas ? `<p>Linha ${esc(lista(linhas.map(l => l.replace('-', ' '))))}</p>` : ''}${p.ha ? `<p>${num(p.ha, p.ha < 10 ? 1 : 0)} hectares</p>` : ''}${f.bairro ? `<h3>Bairro postal</h3>${chips([f.bairro])}` : '<p class="ajuda">Fica fora da capital.</p>'}`;
}

export function metodo(c, v, f) {
  return `<p class="tipo">Metodologia</p><h2>Como os bairros foram traçados</h2>
  <p>São Paulo tem distritos e subprefeituras oficiais, mas nenhum bairro com limite definido em lei. Este mapa reconstrói a divisão usada pelos Correios.</p>
  <h3>Passo a passo</h3><p>Cada endereço do Censo 2022 recebe o bairro do seu CEP. Os endereços são agrupados por face de quadra, e cada face puxa para si a área mais próxima. Áreas do mesmo bairro são unidas, e sobras pequenas vão para o vizinho.</p>
  <h3>O que dá para confiar</h3><p>Em área urbana densa, a divisa acompanha as quadras. A divisa costuma cortar o miolo da quadra, porque um CEP vale para os dois lados da rua. ${f ? `${num(f)}% das faces de quadra caem no bairro do próprio CEP; o resto é ajuste do traçado. ` : ''}Por isso, para saber o bairro postal de um endereço exato, use o CEP. Em parques, represas, zonas industriais e na zona rural não há endereços suficientes, e a linha é só uma interpolação. A camada <button class="elo" data-acao="ver-camada" data-id="incerteza">Evidência dos limites</button> mostra onde.</p>
  ${v ? `<h3>Conferência</h3><p>${v}</p>` : ''}
  <h3>Limitações</h3><p>A base de CEPs é de 2018, então ruas novas podem faltar. Dezenove bairros postais com pouquíssimos endereços foram absorvidos pelos vizinhos; a busca avisa quais são. Nomes de mercado, como Panamby, não existem nos Correios. Medidas de distância são sempre em linha reta.</p>
  <h3>Prédios e relevo em 3D</h3><p>A altura dos prédios vem do OpenStreetMap. Quando ninguém mediu a altura, ela é estimada pelo número de andares ou recebe um valor padrão, e o mapa não consegue separar os casos. O relevo está exagerado em 1,4 vez.</p>
  <h3>Fontes e licenças</h3><div class="linhas"><div><span class="r">Endereços<small>IBGE, CNEFE, Censo 2022</small></span></div><div><span class="r">CEPs<small>Zimmermann (2019), Mendeley Data, CC BY 4.0</small></span></div><div><span class="r">Limite usado no recorte dos bairros<small>Colaboradores do OpenStreetMap, ODbL</small></span></div><div><span class="r">Distritos, subprefeituras, transporte e parques<small>GeoSampa, Prefeitura de São Paulo, CC BY-SA 4.0</small></span></div><div><span class="r">Mapa-base<small>OpenFreeMap, OpenMapTiles, OpenStreetMap</small></span></div></div>
  <p class="nota">Dados de ${c.gerado_em.split('-').reverse().join('/')}. Código e documentação em <a href="https://github.com/vmvaz1935/bairros-sp" target="_blank" rel="noopener">github.com/vmvaz1935/bairros-sp</a>.</p>`;
}
