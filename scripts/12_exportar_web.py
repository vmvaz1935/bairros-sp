"""Gera docs/data/ a partir de dados/. É o único caminho para os arquivos do site.

Licenças separadas de propósito: limites dos bairros derivam do OSM (ODbL); camadas do
GeoSampa ficam em arquivos próprios (CC BY-SA 4.0).
"""
import datetime
import gzip
import hashlib
import json
import time

import numpy as np
import shapely

from comum import CAMADAS, DADOS, DERIVADOS, RELATORIOS, WEB, colecao, feicao, geometrias, gravar, ler, metricas_cobertura, para_wgs
from topojson_min import codificar

TOL_BAIRROS = 3.0  # m, tolerância do coverage_simplify (Visvalingam-Whyatt)
TOL_LIMITES = 6.0
COMPACTO = {"separators": (",", ":")}


def gz(p):
    return len(gzip.compress(p.read_bytes(), 6))


def estudo(g):
    """Compara simplificação individual com simplificação conjunta."""
    linhas, base = [], shapely.area(g)
    for modo, tols in (("conjunta", (0, 1, 2, 3, 5, 8, 12)), ("individual", (3, 5))):
        for t in tols:
            t0 = time.time()
            s = g if t == 0 else shapely.coverage_simplify(g, t) if modo == "conjunta" else shapely.simplify(g, t)
            m = metricas_cobertura(s)
            linhas.append({"modo": modo, "tolerancia_m": t, "vertices": m["vertices"], "lacunas": m["lacunas_internas"],
                           "sobreposicoes": m["pares_sobrepostos_1m2"], "valida": m["cobertura_valida"],
                           "variacao_area_mediana_pct": round(float(np.median(abs(shapely.area(s) - base) / base) * 100), 4),
                           "variacao_area_max_pct": round(float((abs(shapely.area(s) - base) / base).max() * 100), 3),
                           "hausdorff_p95_m": round(float(np.percentile(shapely.hausdorff_distance(g, s), 95)), 2),
                           "segundos": round(time.time() - t0, 2)})
    return linhas


def principal():
    WEB.mkdir(parents=True, exist_ok=True)
    f = ler(DERIVADOS / "bairros_v1_topologia.geojson")["features"]
    g = geometrias(f)
    at = ler(DERIVADOS / "atributos.json")
    pid = {a["bairro"]: a for a in at.values()}
    s = shapely.coverage_simplify(g, TOL_BAIRROS)
    assert not shapely.is_empty(s).any() and shapely.is_valid(s).all()
    w = para_wgs(s)
    gravar(WEB / "bairros.topo.json", codificar({"bairros": [
        (x, int(pid[y["properties"]["bairro"]]["id"][1:]), {}) for x, y in zip(w, f)]}), **COMPACTO)
    gravar(RELATORIOS / "simplificacao.json", {"escolhida_m": TOL_BAIRROS, "comparacao": estudo(g)}, indent=1)

    # atributos em colunas: chaves uma vez só
    ch = ["id", "bairro", "area_km2", "perimetro_km", "partes", "distancia_partes_m", "centroide", "ponto", "distritos",
          "subprefeitura", "regiao", "vizinhos", "enderecos", "enderecos_no_poligono", "faces", "ceps", "evidencia"]
    num = lambda v: int(v[1:])  # noqa: E731
    linhas = []
    for a in at.values():
        a = dict(a, id=num(a["id"]), vizinhos=[num(v) for v in a["vizinhos"]])
        linhas.append([a.get(c) for c in ch])
    gravar(WEB / "bairros.json", {"colunas": ch, "linhas": linhas}, **COMPACTO)
    gravar(WEB / "nomes.json", [dict(x, bairros=[num(b) for b in x["bairros"]]) for x in ler(DERIVADOS / "nomes_alternativos.json")], **COMPACTO)

    # limites oficiais numa topologia só
    dn = {a["distritos"][0][0] for a in at.values()}
    osm = {x["properties"]["name"] for x in ler(DADOS / "osm_bairros_e_distritos.geojson")["features"] if x["properties"]["layer"] == "distrito"}
    from comum import norm
    certo = {norm(n): n for n in osm | dn}
    D, S = ler(CAMADAS / "distritos.geojson")["features"], ler(CAMADAS / "subprefeituras.geojson")["features"]
    sub = {x["properties"]["cd_sub"]: x["properties"]["nome"] for x in S}
    gd = shapely.coverage_simplify(shapely.coverage_clean(geometrias(D), gap_width=5), TOL_LIMITES)
    cd = [x["properties"]["cd_sub"] for x in D]
    unir = lambda cond: shapely.union_all([a for a, c in zip(gd, cond) if c])  # noqa: E731
    pt = lambda a: [round(v, 5) for v in para_wgs(shapely.Point(shapely.maximum_inscribed_circle(max(shapely.get_parts(a), key=lambda p: p.area), tolerance=20).coords[0])).coords[0]]  # noqa: E731
    dist = [(para_wgs(a), x["properties"]["codigo"], {"n": certo.get(norm(x["properties"]["nome"]), x["properties"]["nome"]), "s": sub[x["properties"]["cd_sub"]],
             "r": x["properties"]["regiao"], "a": round(a.area / 1e6, 2), "p": pt(a)}) for a, x in zip(gd, D)]
    subs = []
    for x in S:
        u = unir([c == x["properties"]["cd_sub"] for c in cd])
        subs.append((para_wgs(u), 200 + x["properties"]["cd_sub"], {"n": x["properties"]["nome"], "r": x["properties"]["regiao"], "a": round(u.area / 1e6, 2), "p": pt(u)}))
    mun = shapely.union_all(gd)
    gravar(WEB / "limites.topo.json", codificar({"distritos": dist, "subprefeituras": subs, "municipio": [(para_wgs(mun), 1, {"a": round(mun.area / 1e6, 2)})]}), **COMPACTO)

    for c in ("estacoes", "linhas", "terminais", "corredores", "ciclovias", "parques", "represas", "apas"):
        d = ler(CAMADAS / f"{c}.geojson")
        gravar(WEB / "camadas" / f"{c}.geojson", colecao([_a5(x) for x in d["features"]]), **COMPACTO)
    o = ler(DADOS / "osm_bairros_e_distritos.geojson")["features"]
    gravar(WEB / "camadas" / "osm.geojson", colecao([_a5({**x, "properties": {"nome": x["properties"]["name"]}}) for x in o
           if x["properties"]["layer"] != "distrito" and x["properties"]["name"] not in (None, "", "?")]), **COMPACTO)
    for orig, dest in (("incerteza.geojson", "incerteza"), ("validacao_pontos.geojson", "validacao")):
        if (DERIVADOS / orig).exists():
            gravar(WEB / "camadas" / f"{dest}.geojson", colecao([
                _a5(x) for x in ler(DERIVADOS / orig)["features"] if x["properties"].get("classe") != "sem_nome_postal"]), **COMPACTO)
    v2 = DADOS / "experimental" / "bairros_v2.geojson"
    if v2.exists():
        F = ler(v2)["features"]
        gravar(WEB / "camadas" / "v2.topo.json", codificar({"bairros": [
            (x, k, {}) for k, x in enumerate(para_wgs(shapely.coverage_simplify(geometrias(F), TOL_BAIRROS)))]}), **COMPACTO)

    arq = {str(p.relative_to(WEB)): {"bytes": p.stat().st_size, "gzip": gz(p), "sha256": hashlib.sha256(p.read_bytes()).hexdigest()[:16]}
           for p in sorted(WEB.rglob("*json")) if p.name != "manifesto.json" and p.parent.name != "cep"}
    m = metricas_cobertura(s)
    gravar(WEB / "manifesto.json", {
        "versao_metodo": "V1", "gerado_em": datetime.date.today().isoformat(),
        "cidade": {"bairros": len(f), "componentes": m["componentes"], "distritos": len(D), "subprefeituras": len(S),
                   "area_municipal_km2": round(mun.area / 1e6, 1), "area_somada_km2": round(m["area_somada_km2"], 1),
                   "area_coberta_pct": round(100 * shapely.union_all(g).intersection(mun).area / mun.area, 2),
                   "enderecos": sum(a["enderecos"] for a in at.values())},
        "validacao_texto": texto_validacao(), "faces_no_proprio_bairro_pct": faces_no_bairro(), "camadas": ler(CAMADAS / "manifesto.json"), "arquivos": arq}, indent=1)
    for k, v in arq.items():
        print(f"{k:34s} {v['bytes']:>9} {v['gzip']:>9}")
    for x in ler(RELATORIOS / "simplificacao.json")["comparacao"]:
        print(x)


def faces_no_bairro():
    p = RELATORIOS / "validacao.json"
    if not p.exists():
        return None
    return round(ler(p)["mapas"]["v1_topologia"]["faces_no_proprio_bairro"]["faces_pct"])


def texto_validacao():
    """Resumo calculado dos pontos do OSM. Diz o denominador e separa rótulos de distrito."""
    p = DERIVADOS / "validacao_pontos.geojson"
    if not p.exists():
        return None
    ps = [x["properties"] for x in ler(p)["features"] if x["properties"]["origem"] == "OpenStreetMap" and x["properties"]["classe"] != "sem_nome_postal"]
    ds = np.array([x["dist_m"] for x in ps])
    f = lambda m: round(100 * float(m.mean()))  # noqa: E731
    dist = np.array([bool(x.get("rotulo_de_distrito")) for x in ps])
    return (f"{len(ps)} pontos do OpenStreetMap têm um nome que também existe nos Correios. Desses, {f(ds == 0)}% caem dentro do bairro de mesmo nome e "
            f"{f(ds <= 500)}% ficam a até 500 m. Sem contar os {int(dist.sum())} rótulos de distrito, são {f(ds[~dist] == 0)}% e {f(ds[~dist] <= 500)}%. "
            "Isso mede concordância com outra fonte, não acerto.")


def _a5(x):
    from shapely.geometry import shape
    return feicao(shape(x["geometry"]), {k: v for k, v in x["properties"].items() if v is not None}, 5)


if __name__ == "__main__":
    principal()
