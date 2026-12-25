"""Grade de evidência dos limites reconstruídos. Índice heurístico por regras, não é probabilidade.

Cada célula de 250 m recebe quatro medidas no seu centro:
  dist   distância à face de quadra mais próxima (m)
  dens   faces num raio de 250 m
  conc   fração das 8 faces mais próximas que têm o mesmo bairro da maioria
  igual  V1 e V2 põem o centro no mesmo bairro?
Regras (a primeira que servir):
  insuficiente  dist > 400 m, ou nenhuma face em 250 m
  baixa         dist > 150 m, ou dens < 6, ou V1 e V2 divergem, ou conc <= 0,5
  moderada      dist > 60 m, ou dens < 20, ou conc < 0,875
  alta          o resto (há faces perto e ao menos 7 das 8 vizinhas concordam)
Nos bairros, as mesmas regras valem para pontos a cada 50 m do contorno, com duas diferenças.
Na divisa os vizinhos sempre divergem, então `conc` passa a ser a mistura dos dois lados: a
fração média de vizinhos do mesmo bairro das 8 faces próximas, dividida por 5/8, que é o valor
de uma divisa reta e limpa. E `igual` vira "a fronteira da V2 passa a até 60 m daqui".
Trechos a menos de 60 m do limite do município ficam fora da conta, porque ali o limite é oficial.

Uso: python scripts/validacao/incerteza.py [dir de trabalho]
"""
import os
import pathlib
import sys

import numpy as np
import shapely
from scipy.spatial import cKDTree

AQUI = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(AQUI), str(AQUI.parent), str(AQUI.parent / "experimental")]
from comum import CAMADAS, DADOS, DERIVADOS, RELATORIOS, colecao, feicao, geometrias, gravar, ler, para_wgs  # noqa: E402
from faces import carregar  # noqa: E402
from metodos import _voto  # noqa: E402

LADO, PASSO = 250, 50
CLASSES = ["alta", "moderada", "baixa", "insuficiente"]


def classificar(dist, dens, conc, instavel, motivo=False):
    """Índice em CLASSES (0-3). Com `motivo`, devolve também qual regra decidiu."""
    dist, dens, conc, instavel = map(np.asarray, (dist, dens, conc, instavel))
    c = np.select([(dist > 400) | (dens == 0), (dist > 150) | (dens < 6) | instavel | (conc <= 0.5),
                   (dist > 60) | (dens < 20) | (conc < 0.875)], [3, 2, 1], 0)
    if not motivo:
        return c
    lim_d, lim_n = np.array([0, 60, 150, 400])[c], np.array([0, 20, 6, 1])[c]
    m = np.select([c == 0, (dist > lim_d) | (dens < lim_n), (c == 2) & instavel], [0, 1, 2], 3)
    return c, m


MOTIVOS = ["endereços próximos e concordantes", "poucos endereços perto do limite",
           "o limite muda conforme o método de traçado", "ruas de bairros diferentes se misturam na divisa"]


def principal(trab):
    F = carregar(trab)
    P, lab = F["P"], F["lab"]
    t = cKDTree(P)
    mun = shapely.union_all(geometrias(ler(CAMADAS / "distritos.geojson")["features"]))
    mapas = {}
    for v, a in (("v1", DERIVADOS / "bairros_v1_topologia.geojson"), ("v2", DADOS / "experimental" / "bairros_v2.geojson")):
        f = ler(a)["features"]
        mapas[v] = (np.array([x["properties"]["bairro"] for x in f]), geometrias(f))

    def bairro(v, Q):
        i, j = shapely.STRtree(mapas[v][1]).query(shapely.points(Q), predicate="intersects")
        r = np.full(len(Q), "", dtype=object)
        r[i] = mapas[v][0][j]
        return r

    # grade
    x0, y0, x1, y1 = np.floor(np.array(mun.bounds) / LADO) * LADO
    X, Y = np.meshgrid(np.arange(x0, x1 + LADO, LADO), np.arange(y0, y1 + LADO, LADO))
    cx, cy = X.ravel(), Y.ravel()
    cel = shapely.box(cx, cy, cx + LADO, cy + LADO)
    shapely.prepare(mun)
    k = shapely.intersects(mun, cel)
    cel, Q = cel[k], np.column_stack([cx, cy])[k] + LADO / 2
    d, i = t.query(Q, k=8)
    dens = t.query_ball_point(Q, 250, return_length=True)
    conc = _voto(lab[i], np.ones(i.shape))[1]
    b1, b2 = bairro("v1", Q), bairro("v2", Q)
    c = classificar(d[:, 0], dens, conc, (b1 != b2) & (b1 != "") & (b2 != ""))
    fe, resumo = [], {}
    for z, nome in enumerate(CLASSES):
        g = shapely.intersection(shapely.coverage_union_all(cel[c == z]), mun)
        resumo[nome] = {"celulas": int((c == z).sum()), "area_km2": round(g.area / 1e6, 1), "area_pct": round(100 * g.area / mun.area, 1)}
        g = shapely.multipolygons([p for p in shapely.get_parts(g) if p.geom_type == "Polygon"])
        fe.append(feicao(para_wgs(g.simplify(15)), {"classe": nome}, 5))
    gravar(DERIVADOS / "incerteza.geojson", colecao(fe), separators=(",", ":"))

    # contorno dos bairros
    pureza = (lab[t.query(P, k=9)[1][:, 1:]] == lab[:, None]).mean(1)
    lim2 = shapely.union_all(shapely.boundary(mapas["v2"][1]))
    sg = shapely.STRtree(shapely.get_parts(shapely.segmentize(lim2, 200)))
    bmun = shapely.boundary(mun)
    nomes, G = mapas["v1"]
    B = shapely.boundary(G)
    S, q = [], []
    for z, l in enumerate(B):
        m = max(4, int(l.length // PASSO))
        S.append(shapely.line_interpolate_point(l, (np.arange(m) + 0.5) / m, normalized=True))
        q.append(np.full(m, z))
    S, q = np.concatenate(S), np.concatenate(q)
    # trecho sobre o limite do município é oficial, não reconstruído
    interno = shapely.distance(S, bmun) > 60
    Q = shapely.get_coordinates(S)
    d, i = t.query(Q, k=8)
    dens = t.query_ball_point(Q, 250, return_length=True)
    _, dv = sg.query_nearest(S, return_distance=True, all_matches=False)
    c, mot = classificar(d[:, 0], dens, np.clip(pureza[i].mean(1) / (5 / 8), 0, 1), dv > 60, True)
    out = {}
    for z, n in enumerate(nomes):
        w = (q == z) & interno
        h = np.bincount(c[w], minlength=4) / max(w.sum(), 1)
        # classe geral: a pior cuja soma com as piores que ela passa de metade do contorno
        ger = int(np.flatnonzero(np.cumsum(h[::-1]) >= 0.5)[0]) if w.any() else 0
        ger = 3 - ger if w.any() else 0
        alvo = w & (c == ger)
        out[str(n)] = {"perimetro_pct": {CLASSES[y]: round(100 * float(h[y]), 1) for y in range(4)}, "classe": CLASSES[ger],
                       "motivo": MOTIVOS[int(np.bincount(mot[alvo], minlength=4).argmax())] if w.any() else "limite do município"}
    gravar(DERIVADOS / "incerteza_bairros.json", out, indent=0)
    resumo["bairros"] = {x: sum(v["classe"] == x for v in out.values()) for x in CLASSES}
    resumo["contorno_pct"] = {CLASSES[y]: round(100 * float((c[interno] == y).mean()), 1) for y in range(4)}
    gravar(RELATORIOS / "incerteza.json", {"natureza": "índice heurístico por regras; não é probabilidade", "lado_celula_m": LADO,
                                           "passo_contorno_m": PASSO, **resumo}, indent=1)
    print(resumo)
    for n in ("Jardim Paulista", "Engenheiro Marsilac", "Parque Ibirapuera", "Parque do Carmo", "Parelheiros", "Moema"):
        print(n, out.get(n))


if __name__ == "__main__":
    principal(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TRABALHO", "."))
