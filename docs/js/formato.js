// Texto e números em português.
const nf = (v, d = 0) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
export const num = nf;
export const metros = m => m < 995 ? `${nf(m < 100 ? Math.round(m) : Math.round(m / 10) * 10)} m` : `${nf(m / 1000, m < 9950 ? 1 : 0).replace(/,0$/, '')} km`;
export const km2 = v => v < 0.1 ? `${nf(v * 100, 1)} ha` : `${nf(v, v < 10 ? 2 : 1)} km²`;
export const areaM2 = m => m < 10000 ? `${nf(m)} m²` : km2(m / 1e6);
export const reais = v => v == null ? null : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
export const coord = ([lon, lat], d = 5) => `${lat.toFixed(d)}, ${lon.toFixed(d)}`;
export const pct = v => v > 0 && v < 1 ? 'menos de 1%' : `${nf(v)}%`;
export const plural = (n, s, p) => `${nf(n)} ${n === 1 ? s : p}`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const lista = a => new Intl.ListFormat('pt-BR').format(a);
export const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
