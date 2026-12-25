// Estado compartilhável na URL (#...). Nunca inclui pontos pessoais, imóveis nem a localização do aparelho.
const nEntre = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;

export function ler(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, '')), e = {};
  const id = s => { const m = /^b?0*(\d{1,5})(?:-|$)/.exec(s || ''); return m ? +m[1] : null; };
  if (id(p.get('bairro'))) e.sel = { tipo: 'bairro', id: id(p.get('bairro')) };
  else if (/^\d+/.test(p.get('distrito') || '')) e.sel = { tipo: 'distrito', id: parseInt(p.get('distrito')) };
  else if (/^\d+/.test(p.get('subprefeitura') || '')) e.sel = { tipo: 'subprefeitura', id: parseInt(p.get('subprefeitura')) };
  const pt = (p.get('ponto') || '').split(',').map(Number);
  if (pt.length === 2 && nEntre(pt[0], -90, 90) && nEntre(pt[1], -180, 180)) e.ponto = [pt[1], pt[0]];
  if (p.get('comparar')) e.comparar = [...new Set(p.get('comparar').split(',').map(id).filter(Boolean))].slice(0, 5);
  if (p.has('camadas')) e.camadas = p.get('camadas').split(',').filter(x => /^[a-z0-9]+$/.test(x));
  if (/^[a-z]+$/.test(p.get('cor') || '')) e.cor = p.get('cor');
  if (/^[a-z]+$/.test(p.get('base') || '')) e.base = p.get('base');
  const m = (p.get('mapa') || '').split(',').map(Number);
  if (nEntre(m[0], -90, 90) && nEntre(m[1], -180, 180) && nEntre(m[2], 0, 22)) e.camera = { center: [m[1], m[0]], zoom: m[2], bearing: m[3] || 0, pitch: Math.min(75, m[4] || 0) };
  if (['claro', 'escuro'].includes(p.get('tema'))) e.tema = p.get('tema');
  if (p.get('v') === '3d') e.tres = true;
  return e;
}

export function escrever(e) {
  const p = [];
  if (e.sel?.tipo === 'bairro') p.push(`bairro=b${String(e.sel.id).padStart(4, '0')}-${e.sel.slug}`);
  else if (e.sel) p.push(`${e.sel.tipo}=${e.sel.id}-${e.sel.slug}`);
  if (e.ponto) p.push(`ponto=${e.ponto[1].toFixed(5)},${e.ponto[0].toFixed(5)}`);
  if (e.comparar?.length) p.push(`comparar=${e.comparar.map(i => 'b' + String(i).padStart(4, '0')).join(',')}`);
  if (e.camadas) p.push(`camadas=${e.camadas.join(',')}`);
  if (e.cor) p.push(`cor=${e.cor}`);
  if (e.base) p.push(`base=${e.base}`);
  if (e.camera) {
    const c = e.camera, m = [c.center[1].toFixed(5), c.center[0].toFixed(5), c.zoom.toFixed(2)];
    if (c.bearing || c.pitch) m.push(Math.round(c.bearing), Math.round(c.pitch));
    p.push(`mapa=${m.join(',')}`);
  }
  if (e.tema) p.push(`tema=${e.tema}`);
  if (e.tres) p.push('v=3d');
  return p.length ? '#' + p.join('&') : '';
}
