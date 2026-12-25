"""Traçado experimental V2 dos bairros postais. NÃO substitui dados/bairros_sp.geojson.

O que muda em relação à V1
  1. A suavização exige 7 de 8 vizinhos (eram 6) e nenhum bairro pode sumir.
  2. Entre faces de bairros diferentes, o espaço vazio é decidido pelo voto das 8 faces mais
     próximas (peso exp(-d/50 m)) em vez de só pela mais próxima. Isso é feito com pontos
     auxiliares, que nunca entram na contagem de endereços.
  3. Limite municipal oficial do GeoSampa e simplificação conjunta das fronteiras.

Uso: python scripts/experimental/tracar_v2.py [dir de trabalho]
"""
import os
import pathlib
import sys
import time

import numpy as np
import shapely
from scipy.spatial import cKDTree

sys.path[:0] = [str(pathlib.Path(__file__).parent), str(pathlib.Path(__file__).parent.parent),
                str(pathlib.Path(__file__).parent.parent / "validacao")]
import metodos as M  # noqa: E402
from comum import CAMADAS, DADOS, colecao, feicao, geometrias, gravar, ler, metricas_cobertura, para_wgs  # noqa: E402
from faces import carregar  # noqa: E402

PARAM = {"minimo_vizinhos": 7, "protege_faces": 5, "k": 8, "raio_m": 50.0, "perto_m": 15.0, "simplificar_m": 8.0,
         # espaçamento da malha auxiliar conforme a distância à face mais próxima
         "malha": [[60, 25], [300, 75], [float("inf"), 200]]}


def pontos_auxiliares(P, lab, mun, malha):
    """Pontos onde as 8 faces próximas divergem: só ali o voto pode mudar o traçado."""
    t = cKDTree(P)
    x0, y0, x1, y1 = mun.bounds
    rng = np.random.default_rng(1)
    out, ini = [], 0
    for ate, passo in malha:
        X, Y = np.meshgrid(np.arange(x0, x1, passo), np.arange(y0, y1, passo))
        Q = np.column_stack([X.ravel(), Y.ravel()]) + rng.uniform(-passo / 5, passo / 5, (X.size, 2))
        d, i = t.query(Q, k=8)
        m = (d[:, 0] >= max(ini, 10)) & (d[:, 0] < ate) & (lab[i] != lab[i[:, :1]]).any(1)
        Q = Q[m]
        out.append(Q[shapely.contains_xy(mun, Q[:, 0], Q[:, 1])])
        ini = ate
    return np.concatenate(out)


def principal(trab):
    t = [time.time()]
    F = carregar(trab)
    mun = shapely.union_all(geometrias(ler(CAMADAS / "distritos.geojson")["features"]))
    mun = shapely.make_valid(mun.buffer(1).buffer(-1))
    lab = M.suavizar_v1(F["P"], F["lab"], F["n"], minimo=PARAM["minimo_vizinhos"], protege=PARAM["protege_faces"])
    Q = pontos_auxiliares(F["P"], lab, mun, PARAM["malha"])
    lq = M.classificar_misto(F["P"], lab, F["n"], Q, PARAM["k"], PARAM["raio_m"], PARAM["perto_m"])
    t.append(time.time())
    print("faces", len(lab), "auxiliares", len(Q), "faces mudadas", int((lab != F["lab"]).sum()))
    cel = M.celulas(np.vstack([F["P"], Q]), mun)
    t.append(time.time())
    g, ids = M.tracar(cel, np.concatenate([lab, lq]))
    t.append(time.time())
    simp = {}
    for tol in (0, 2, 4, 8, 12):
        s = shapely.coverage_simplify(g, tol) if tol else g
        simp[tol] = {"vertices": int(shapely.get_num_coordinates(s).sum()), "valida": bool(shapely.coverage_is_valid(s)),
                     "area_que_troca_de_bairro_km2": round(float(shapely.area(shapely.symmetric_difference(g, s)).sum()) / 2e6, 3),
                     "maior_mudanca_area_pct": round(float((abs(shapely.area(s) / shapely.area(g) - 1)).max() * 100), 2)}
        print(tol, simp[tol])
    g = shapely.coverage_simplify(g, PARAM["simplificar_m"])
    assert len(ids) == len(np.unique(F["lab"])) and not shapely.is_empty(g).any(), "bairro sumiu"
    w = shapely.set_precision(para_wgs(g), 1e-6)  # arredonda sem criar geometria inválida
    fe = [feicao(x, {"bairro": str(F["nomes"][i])}, 6) for x, i in zip(w, ids)]
    gravar(DADOS / "experimental" / "bairros_v2.geojson", colecao(fe), separators=(",", ":"))
    t.append(time.time())
    so_v2 = sorted(set(F["nomes"][ids]) - set(F["nomes"][np.unique(F["lab_v1"])]))
    PARAM["malha"][-1][0] = None
    gravar(DADOS / "experimental" / "v2_resumo.json", {
        "parametros": PARAM, "faces": len(lab), "pontos_auxiliares": len(Q), "faces_rerrotuladas": int((lab != F["lab"]).sum()),
        "segundos": dict(zip(["rotulagem", "voronoi", "dissolucao_e_limpeza", "simplificacao_e_gravacao"], np.round(np.diff(t), 1).tolist())),
        "simplificacao": simp, "cobertura": metricas_cobertura(g, mun),
        "bairros_recuperados": [{"bairro": b, "faces": int((F["lab"] == list(F["nomes"]).index(b)).sum()),
                                 "enderecos": int(F["n"][F["lab"] == list(F["nomes"]).index(b)].sum())} for b in so_v2],
    }, indent=1)
    print(np.round(np.diff(t), 1), so_v2)


if __name__ == "__main__":
    principal(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TRABALHO", "."))
