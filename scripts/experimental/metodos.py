"""Métodos de rotulagem de faces de quadra e traçado de bairros (experimental, V2).

Cada método tem duas etapas: `rerrotular` (limpa os rótulos das faces conhecidas) e
`classificar` (diz o bairro de um ponto qualquer a partir das faces conhecidas).
Tudo é vetorizado; rótulos são inteiros, coordenadas em UTM 23S (m).
"""
import numpy as np
import shapely
from scipy.spatial import cKDTree

LOTE = 40_000


def _voto(viz, pesos, prior=None):
    """Rótulo com maior soma de pesos em cada linha. `prior`: (rótulo, peso) da própria face."""
    if prior is not None:
        viz = np.hstack([prior[0][:, None], viz])
        pesos = np.hstack([prior[1][:, None], pesos])
    rot = np.empty(len(viz), viz.dtype)
    tot = np.empty(len(viz))
    for a in range(0, len(viz), LOTE):
        v, w = viz[a:a + LOTE], pesos[a:a + LOTE]
        s = (w[:, None, :] * (v[:, :, None] == v[:, None, :])).sum(2)
        # vizinhos vêm em ordem de distância: argmax desempata pelo mais próximo
        j = s.argmax(1)
        i = np.arange(len(v))
        rot[a:a + LOTE], tot[a:a + LOTE] = v[i, j], s[i, j] / np.maximum(w.sum(1), 1e-12)
    return rot, tot


def suavizar_v1(P, lab, n, rodadas=2, k=8, minimo=6, max_end=15, protege=0):
    """Regra da V1. `protege`: bairros com até tantas faces não perdem nenhuma."""
    nb = cKDTree(P).query(P, k=k + 1)[1][:, 1:]
    orig = lab
    lab = lab.copy()
    cont = np.bincount(lab)
    for _ in range(rodadas):
        r, f = _voto(lab[nb], np.ones(nb.shape))
        troca = (r != lab) & (f * k >= minimo - 1e-9) & (n <= max_end) & (cont[lab] > protege)
        lab = np.where(troca, r, lab)
    if protege:
        sumiu = np.setdiff1d(np.unique(orig), np.unique(lab))
        lab = np.where(np.isin(orig, sumiu), orig, lab)
    return lab


def pesos_knn(d, n, raio_min=15.0, alfa=0.0, adaptativo=True):
    """Peso exp(-d/h) * n^alfa. Com `adaptativo`, h é a distância ao 4º vizinho (densidade local)."""
    h = np.maximum(d[:, min(3, d.shape[1] - 1)], raio_min) if adaptativo else np.full(len(d), raio_min)
    return np.exp(-d / h[:, None]) * np.power(n, alfa)


def classificar(P, lab, n, Q, k=1, **kw):
    d, i = cKDTree(P).query(Q, k=k)
    if k == 1:
        return lab[i]
    return _voto(lab[i], pesos_knn(d, n[i], **kw))[0]


def classificar_misto(P, lab, n, Q, k=8, raio=50.0, perto=15.0, alfa=0.0):
    """Até `perto` metros de uma face vale o rótulo dela; além disso, voto ponderado das k faces."""
    d, i = cKDTree(P).query(Q, k=k)
    r = _voto(lab[i], pesos_knn(d, n[i], raio, alfa, False))[0]
    return np.where(d[:, 0] <= perto, lab[i[:, 0]], r)


def potts(P, lab, n, k=8, beta=1.0, rodadas=6, protege=5, alfa=0.5):
    """Regularização de Potts por ICM: evidência própria (n^alfa) contra concordância dos vizinhos."""
    d, nb = cKDTree(P).query(P, k=k + 1)
    d, nb = d[:, 1:], nb[:, 1:]
    w = beta * pesos_knn(d, np.ones_like(d))
    propria = np.power(np.minimum(n, 50), alfa) / np.sqrt(12) * w.mean()/beta * k * 0.5
    cont = np.bincount(lab)
    atual = lab.copy()
    livre = cont[lab] > protege
    for it in range(rodadas):
        r, _ = _voto(atual[nb], w, prior=(lab, propria))
        muda = livre & (r != atual)
        # atualização alternada evita oscilação entre vizinhos
        muda &= (np.arange(len(P)) + it) % 2 == 0
        if not muda.any() and it > 1:
            break
        atual = np.where(muda, r, atual)
    return atual


def por_quadra(lab, n, quadra):
    """Toda a quadra recebe o bairro com mais endereços nela."""
    q, qi = np.unique(quadra, return_inverse=True)
    m = int(lab.max()) + 1
    ch, inv = np.unique(qi.astype(np.int64) * m + lab, return_inverse=True)
    s = np.bincount(inv, weights=n)
    o = np.lexsort((-s, ch // m))
    prim = np.unique((ch // m)[o], return_index=True)[1]
    return (ch[o][prim] % m)[qi]


# ---------- traçado ----------

def limpar_fragmentos(partes, dono, fracao=0.25, max_m2=300_000, minimo_m2=50_000, rodadas=4):
    """Regras da V1: pedaço solto menor que 0,05 km², ou menor que 25% do principal e que 0,3 km²,
    vai ao vizinho de maior fronteira.

    Trabalha sobre uma cobertura exata, então a fronteira é medida em metros e não por buffer.
    Trocas são simultâneas por rodada; o pedaço principal de cada bairro nunca é movido.
    """
    dono = dono.copy()
    for _ in range(rodadas):
        partes, dono = dissolver(partes, dono)
        ar = shapely.area(partes)
        maior = np.zeros(dono.max() + 1)
        np.maximum.at(maior, dono, ar)
        peq = np.flatnonzero((ar < maior[dono]) & ((ar < minimo_m2) | ((ar < fracao * maior[dono]) & (ar < max_m2))))
        if not len(peq):
            break
        st = shapely.STRtree(partes)
        a, b = st.query(partes[peq], predicate="touches")
        ok = dono[peq[a]] != dono[b]
        a, b = a[ok], b[ok]
        comp = shapely.length(shapely.intersection(shapely.boundary(partes[peq[a]]), shapely.boundary(partes[b])))
        o = np.lexsort((-comp, a))
        a1, pr = np.unique(a[o], return_index=True)
        dono[peq[a1]] = dono[b[o][pr]]
    return dissolver(partes, dono)


def dissolver(partes, dono):
    o = np.argsort(dono, kind="stable")
    d, ini = np.unique(dono[o], return_index=True)
    out, dn = [], []
    for k, g in zip(d, np.split(np.asarray(partes)[o], ini[1:])):
        q = shapely.get_parts(shapely.coverage_union_all(g))
        # a união de cobertura de um só elemento múltiplo pode vir como coleção
        q = q[shapely.get_dimensions(q) == 2]
        out.append(q)
        dn.append(np.full(len(q), k))
    return np.concatenate(out), np.concatenate(dn)


def celulas(P, mun):
    """Células de Voronoi recortadas pelo município (as internas não passam por interseção)."""
    P = P + np.random.default_rng(0).normal(0, 0.01, P.shape)
    vd = shapely.voronoi_polygons(shapely.multipoints(P), extend_to=mun.envelope.buffer(2000), ordered=True)
    c = shapely.get_parts(vd)
    shapely.prepare(mun)
    borda = ~shapely.contains_properly(mun, c)
    c[borda] = shapely.intersection(c[borda], mun)
    return c


def tracar(cel, lab, simplificar_m=0.0):
    """Células + rótulos -> (polígonos por bairro, rótulos), cobertura exata."""
    p, d = shapely.get_parts(cel, return_index=True)
    k = shapely.get_dimensions(p) == 2
    p, d = limpar_fragmentos(p[k], lab[d[k]])
    ids, ini = np.unique(d, return_index=True)
    g = np.array([shapely.multipolygons(x) if len(x) > 1 else x[0] for x in np.split(p, ini[1:])], dtype=object)
    g = shapely.coverage_clean(g, gap_width=5, snapping_distance=0.01)
    if simplificar_m:
        # tolerância do Shapely é a raiz da área do triângulo removido
        g = shapely.coverage_simplify(g, simplificar_m, simplify_boundary=True)
    return g, ids
