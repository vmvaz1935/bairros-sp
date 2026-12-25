"""Validação dos traçados V1 publicada, V1 topológica e V2 experimental.

Uso: python scripts/validacao/validar.py [dir de trabalho] [--refazer-cv]
O que cada bloco mede está em docs-tecnicos/relatorios/v1_x_v2.md.
"""
import json
import hashlib
import os
import pathlib
import sys
import time
from collections import Counter

import numpy as np
import pandas as pd
import shapely

AQUI = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(AQUI), str(AQUI.parent), str(AQUI.parent / "experimental")]
import metodos as M  # noqa: E402
from comum import (CAMADAS, DADOS, DERIVADOS, RELATORIOS, colecao, geometrias, gravar, ler, metricas_cobertura,  # noqa: E402
                   norm, para_utm)
from faces import CHAVE, carregar, dobras_bloco, dobras_grupo  # noqa: E402
from pontos import confrontar, indice_nomes, resumo  # noqa: E402
from tracar_v2 import PARAM, pontos_auxiliares  # noqa: E402

MAPAS = {"v1": DADOS / "bairros_sp.geojson", "v1_topologia": DERIVADOS / "bairros_v1_topologia.geojson",
         "v2": DADOS / "experimental" / "bairros_v2.geojson"}
MANUAIS = [  # do antigo docs/index.html: conferência manual, sem fonte verificável
    ("Vila Madalena", -23.5514, -46.6976), ("Higienópolis", -23.5450, -46.6570), ("Moema", -23.6010, -46.6650),
    ("Pinheiros", -23.5660, -46.6900), ("Itaim Bibi", -23.5850, -46.6780), ("Brooklin Paulista", -23.6170, -46.6810),
    ("Vila Mariana", -23.5880, -46.6380), ("Jardim Paulista", -23.5730, -46.6620),
    ("Estação Vila Madalena", -23.5465, -46.6908), ("Av. Paulista (centro)", -23.5614, -46.6558)]


def dono(P, G):
    """Índice do polígono que contém cada ponto (-1 = nenhum)."""
    i, j = shapely.STRtree(G).query(shapely.points(P), predicate="intersects")
    r = np.full(len(P), -1)
    r[i[::-1]] = j[::-1]
    return r


def tracado_da_dobra(F, treino, versao, mun):
    P, lab, n = F["P"][treino], F["lab"][treino], F["n"][treino]
    if versao == "v1":
        lab, Q, lq = M.suavizar_v1(P, lab, n), np.empty((0, 2)), np.empty(0, int)
    else:
        lab = M.suavizar_v1(P, lab, n, minimo=PARAM["minimo_vizinhos"], protege=PARAM["protege_faces"])
        Q = pontos_auxiliares(P, lab, mun, PARAM["malha"])
        lq = M.classificar_misto(P, lab, n, Q, PARAM["k"], PARAM["raio_m"], PARAM["perto_m"])
    return M.tracar(M.celulas(np.vstack([P, Q]), mun), np.concatenate([lab, lq]))


def cruzada(F, mun, cache, refazer):
    """Mapa completo (com limpeza) refeito em cada dobra; semente diferente da usada na escolha de parâmetros."""
    # a marca muda se as faces, os rótulos, os parâmetros ou o código dos métodos mudarem
    marca = hashlib.sha256(F["P"].tobytes() + F["lab"].tobytes() + json.dumps(PARAM, sort_keys=True).encode()
                           + pathlib.Path(M.__file__).read_bytes()).hexdigest()
    if cache.exists() and not refazer:
        z = dict(np.load(cache))
        if str(z.pop("marca", marca)) == marca:
            return z
        print("dados ou método mudaram: refazendo a validação cruzada")
    dob = {"cep": dobras_grupo(F["cep"], 5, 1), "bloco500": dobras_bloco(F["P"], 500, 5, 1)}
    out = {}
    for nd, d in dob.items():
        for v in ("v1", "v2"):
            pred = np.full(len(d), -1)
            for k in range(5):
                t0 = time.time()
                g, ids = tracado_da_dobra(F, d != k, v, mun)
                j = dono(F["P"][d == k], g)
                pred[d == k] = np.where(j >= 0, ids[j], -1)
                print(nd, v, k, round(time.time() - t0), "s", round(100 * float((pred == F["lab"])[d == k].mean()), 2), flush=True)
            out[f"{nd}_{v}"] = pred
    np.savez_compressed(cache, marca=marca, **out)
    return out


def faixas(x, cortes, nomes):
    return np.array(nomes)[np.digitize(x, cortes)]


def quadro(ok1, ok2, grupo, n):
    df = pd.DataFrame({"g": grupo, "a": ok1, "b": ok2, "n": n})
    r = df.groupby("g").agg(faces=("a", "size"), v1=("a", "mean"), v2=("b", "mean"))
    return {str(k): {"faces": int(x.faces), "v1_pct": round(100 * x.v1, 2), "v2_pct": round(100 * x.v2, 2),
                     "variacao_pp": round(100 * (x.v2 - x.v1), 2)} for k, x in r.iterrows()}


def principal(trab, refazer):
    trab = pathlib.Path(trab)
    F = carregar(trab)
    D = ler(CAMADAS / "distritos.geojson")["features"]
    GD = geometrias(D)
    mun = shapely.make_valid(shapely.union_all(GD).buffer(1).buffer(-1))
    dist_nomes = frozenset(norm(d["properties"]["nome"]) for d in D)
    jd = dono(F["P"], GD)
    distrito = np.array([d["properties"]["nome"] for d in D] + ["(fora)"])[jd]
    regiao = np.array([d["properties"]["regiao"] for d in D] + ["(fora)"])[jd]
    rel = {"aviso": "Concordância entre fontes não prova precisão: os Correios não publicam limites oficiais.", "mapas": {}}

    # b, c, d: mesmas contas para os três mapas
    O = ler(DADOS / "osm_bairros_e_distritos.geojson")["features"]
    pts = [o for o in O if o["properties"]["layer"] == "bairro_ponto" and o["properties"]["name"] not in (None, "", "?")]
    pol = [o for o in O if o["properties"]["layer"] == "bairro_poligono"]
    Gp, Gpol = geometrias(pts), shapely.make_valid(geometrias(pol))
    m = pd.read_pickle(trab / "cnefe_cep.pkl")[CHAVE + ["DSC_LOCALIDADE", "NV_GEO_COORD", "BAIRRO"]]
    m = m[m.BAIRRO.notna() & (m.NV_GEO_COORD.astype(int) <= 3)]
    loc = m.groupby(CHAVE + ["DSC_LOCALIDADE"]).size().rename("q").reset_index()
    chf = pd.read_pickle(trab / "faces_cep.pkl")[CHAVE].copy()
    chf["fi"] = np.arange(len(chf))
    loc = loc.merge(chf, on=CHAVE)
    u = {x: norm(x) for x in loc.DSC_LOCALIDADE.unique()}
    loc["L"] = loc.DSC_LOCALIDADE.map(u)
    postais = {norm(x) for x in F["nomes"]}
    loc = loc[loc.L.isin(postais) & ~loc.L.isin(dist_nomes | {"SAO PAULO"})]
    saida, dentro, pontos_por_mapa = [], {}, {}
    for v, arq in MAPAS.items():
        f = ler(arq)["features"]
        nomes = np.array([x["properties"]["bairro"] for x in f])
        G = geometrias(f)
        arv, idx = shapely.STRtree(G), indice_nomes(nomes)
        rs = [confrontar(o["properties"]["name"], g, nomes, G, arv, idx, dist_nomes) for o, g in zip(pts, Gp)]
        pontos_por_mapa[v] = rs
        r = {"topologia": metricas_cobertura(G, mun), "tamanho_bytes": arq.stat().st_size,
             "pontos_osm": {"total": len(rs), "todos": resumo(rs),
                            "sem_rotulos_de_distrito": resumo([x for x in rs if not x["homonimo_distrito"]]),
                            "so_rotulos_de_distrito": resumo([x for x in rs if x["homonimo_distrito"]]),
                            "classes": dict(Counter(x["classe"] for x in rs))}}
        ious = []
        for o, g in zip(pol, Gpol):
            for i in idx.get(norm(o["properties"]["name"] or "?"), []):
                a = shapely.intersection(g, G[i]).area
                if a > 0:
                    ious.append({"nome": str(nomes[i]), "iou": round(a / shapely.union(g, G[i]).area, 3)})
        r["poligonos_osm"] = {"total": len(pol), "comparaveis": len(ious),
                              "iou_mediano": round(float(np.median([x["iou"] for x in ious])), 3) if ious else None, "casos": ious}
        j = dono(F["P"], G)
        nm = np.append(nomes, "")[j]
        ok = nm == F["nomes"][F["lab"]]
        dentro[v] = (ok, j)
        r["faces_no_proprio_bairro"] = {"dependencia": "mesmos endereços da construção: mede fidelidade, não precisão", "faces": len(ok),
                                        "faces_pct": round(100 * float(ok.mean()), 2),
                                        "enderecos_pct": round(100 * float((ok * F["n"]).sum() / F["n"].sum()), 2)}
        nn = np.array([norm(x) for x in np.append(nomes, "")])[j]
        c = nn[loc.fi.values] == loc.L.values
        r["localidade_cnefe"] = {"dependencia": "mesma coordenada e mesmo recenseamento; só o nome é independente do CEP",
                                 "enderecos": int(loc.q.sum()), "concordancia_pct": round(100 * float((c * loc.q).sum() / loc.q.sum()), 2)}
        rel["mapas"][v] = r
        print(v, r["pontos_osm"]["todos"], r["pontos_osm"]["sem_rotulos_de_distrito"], r["poligonos_osm"]["comparaveis"], r["poligonos_osm"]["iou_mediano"],
              r["faces_no_proprio_bairro"], r["localidade_cnefe"]["concordancia_pct"], flush=True)
        if v == "v1_topologia":  # pontos para a camada de validação do mapa
            limites = shapely.boundary(G)
            sem = lambda x: {k: y for k, y in x.items() if k != "homonimo_distrito"} | {"rotulo_de_distrito": x["homonimo_distrito"]}  # noqa: E731
            for o, x in zip(pts, rs):
                saida.append({"type": "Feature", "geometry": o["geometry"], "properties": {**sem(x), "origem": "OpenStreetMap"}})
            for n, la, lo in MANUAIS:
                x = confrontar(n.replace("Estação ", "") if n.startswith("Estação") else n, para_utm(shapely.Point(lo, la)), nomes, G, arv, idx, dist_nomes)
                x["nome"] = n
                saida.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [lo, la]},
                              "properties": {**sem(x), "origem": "referência manual sem fonte verificável"}})
            peso = np.bincount(j[j >= 0], F["n"][j >= 0], len(G))
            cont = np.bincount(j[j >= 0], minlength=len(G))
            tot = m.groupby("BAIRRO").size()
            ceps = pd.read_pickle(trab / "cnefe_cep.pkl").groupby("BAIRRO").CEP.nunique()
            gravar(DERIVADOS / "enderecos_por_bairro.json", {str(b): {
                "enderecos_cep": int(tot.get(b, 0)), "enderecos_no_poligono": int(peso[i]), "faces": int(cont[i]),
                "ceps": int(ceps.get(b, 0))} for i, b in enumerate(nomes)}, indent=0)
            borda = shapely.distance(shapely.points(F["P"]), limites[np.maximum(j, 0)])
    gravar(DERIVADOS / "validacao_pontos.geojson", colecao(saida), separators=(",", ":"))

    # a: validação cruzada
    cv = cruzada(F, mun, trab / "cv_mapas.npz", refazer)
    n, lab = F["n"], F["lab"]
    A = shapely.area(geometrias(ler(MAPAS["v1_topologia"])["features"]))
    j = dentro["v1_topologia"][1]
    dens = np.bincount(j[j >= 0], n[j >= 0], len(A)) / (A / 1e6)
    grupos = {
        "regiao": regiao, "distrito": distrito,
        "densidade_enderecos_km2": faixas(dens[j], [1000, 4000, 8000], ["a. até 1 mil", "b. 1 a 4 mil", "c. 4 a 8 mil", "d. mais de 8 mil"]),
        "tamanho_do_bairro_faces": faixas(np.bincount(lab)[lab], [31, 101, 301], ["a. até 30", "b. 31 a 100", "c. 101 a 300", "d. mais de 300"]),
        "distancia_a_fronteira_v1": faixas(borda, [25, 50, 100, 200], ["a. até 25 m", "b. 25 a 50 m", "c. 50 a 100 m", "d. 100 a 200 m", "e. mais de 200 m"])}
    rel["validacao_cruzada"] = {}
    for d in ("cep", "bloco500"):
        o1, o2 = cv[f"{d}_v1"] == lab, cv[f"{d}_v2"] == lab
        dif = (o2.astype(float) - o1)
        # incerteza por reamostragem do grupo retido (CEP ou bloco), não da face
        gr = F["cep"] if d == "cep" else dobras_bloco(F["P"], 500, 10**9)
        ui = np.unique(gr, return_inverse=True)[1]
        s, c = np.bincount(ui, dif), np.bincount(ui)
        rng = np.random.default_rng(0)
        bs = []
        for _ in range(500):
            w = rng.integers(0, len(s), len(s))
            bs.append(100 * s[w].sum() / c[w].sum())
        rel["validacao_cruzada"][d] = {
            "faces": len(lab), "grupos_retidos": len(s), "v1_pct": round(100 * float(o1.mean()), 2), "v2_pct": round(100 * float(o2.mean()), 2),
            "variacao_pp": round(100 * float(dif.mean()), 2), "variacao_ic95_pp": [round(float(x), 2) for x in np.percentile(bs, [2.5, 97.5])],
            "v1_enderecos_pct": round(100 * float((o1 * n).sum() / n.sum()), 2), "v2_enderecos_pct": round(100 * float((o2 * n).sum() / n.sum()), 2),
            "por": {k: quadro(o1, o2, g, n) for k, g in grupos.items()}}
        q = quadro(o1, o2, F["nomes"][lab], n)
        q = {b: x for b, x in q.items() if x["faces"] >= 50}
        rel["validacao_cruzada"][d]["bairros"] = {
            "avaliados_50_faces_ou_mais": len(q), "melhoraram_5pp": int(sum(x["variacao_pp"] >= 5 for x in q.values())),
            "pioraram_5pp": int(sum(x["variacao_pp"] <= -5 for x in q.values())),
            "lista_pioraram": dict(sorted(((b, x) for b, x in q.items() if x["variacao_pp"] <= -5), key=lambda t: t[1]["variacao_pp"])),
            "matriz_confusao_top": [{"bairro": str(F["nomes"][a]), "tracado_v2": str(F["nomes"][b]) if b >= 0 else None, "faces": int(k)} for (a, b), k in
                                    Counter(zip(lab[~o2].tolist(), cv[f"{d}_v2"][~o2].tolist())).most_common(25)]}
        print(d, {k: x for k, x in rel["validacao_cruzada"][d].items() if k not in ("por", "bairros")}, rel["validacao_cruzada"][d]["bairros"]["pioraram_5pp"],
              rel["validacao_cruzada"][d]["bairros"]["melhoraram_5pp"])
    # estabilidade entre versões
    a, b = (np.append([x["properties"]["bairro"] for x in ler(MAPAS[v])["features"]], "")[dentro[v][1]] for v in ("v1_topologia", "v2"))
    rel["estabilidade_v1_v2"] = {"faces": len(a), "faces_no_mesmo_bairro_pct": round(100 * float((a == b).mean()), 2)}
    rel["pontos_que_mudaram"] = [{"nome": x["nome"], "v1_m": x["dist_m"], "v2_m": y["dist_m"]} for x, y in zip(pontos_por_mapa["v1"], pontos_por_mapa["v2"])
                                 if x["dist_m"] is not None and y["dist_m"] is not None and abs(x["dist_m"] - y["dist_m"]) > 50]
    gravar(RELATORIOS / "validacao.json", rel, indent=1)
    print(rel["estabilidade_v1_v2"], len(rel["pontos_que_mudaram"]))


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    principal(a[0] if a else os.environ.get("TRABALHO", "."), "--refazer-cv" in sys.argv)
