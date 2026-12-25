"""Identificadores estáveis, atributos territoriais e nomes alternativos.

Saídas
  dados/identificadores.csv            id <-> nome postal (nunca renumera; nomes novos entram no fim)
  dados/derivados/atributos.json       medidas, distritos, subprefeitura e vizinhos de cada bairro
  dados/derivados/nomes_alternativos.json

Relação territorial significativa com um distrito: pelo menos 5% da área do bairro E 1 ha.
Abaixo disso a interseção é tratada como ruído de traçado (as linhas do OSM e do GeoSampa
diferem em alguns metros), mas o percentual continua registrado.
"""
import csv
import importlib
import os
import re

import numpy as np
import pandas as pd
import shapely

from comum import CAMADAS, DADOS, DERIVADOS, RELATORIOS, geometrias, gravar, ler, norm, para_utm, para_wgs, slug

titulo = importlib.import_module("09_baixar_camadas_publicas").titulo
MIN_PCT, MIN_M2 = 5.0, 10_000
IDS = DADOS / "identificadores.csv"


def identificadores(nomes, pontos):
    reg = {}
    if IDS.exists():
        with open(IDS, encoding="utf-8") as f:
            reg = {r["bairro"]: r for r in csv.DictReader(f)}
    prox = max((int(r["id"][1:]) for r in reg.values()), default=0) + 1
    for n in sorted(set(nomes) - set(reg), key=slug):
        p = pontos[n]
        reg[n] = {"id": f"b{prox:04d}", "bairro": n, "slug": slug(n), "lon": f"{p.x:.5f}", "lat": f"{p.y:.5f}"}
        prox += 1
    with open(IDS, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, ["id", "bairro", "slug", "lon", "lat"], lineterminator="\n")
        w.writeheader()
        w.writerows(sorted(reg.values(), key=lambda r: r["id"]))
    return {n: r["id"] for n, r in reg.items()}


def ponto_interno(g):
    """Centro do maior círculo inscrito na maior parte: sempre dentro e longe da borda."""
    p = max(shapely.get_parts(g), key=lambda x: x.area)
    return shapely.Point(shapely.maximum_inscribed_circle(p, tolerance=5).coords[0])


def vizinhos(g, minimo=5.0):
    """Pares que dividem pelo menos `minimo` metros de fronteira numa cobertura válida."""
    st = shapely.STRtree(g)
    i, j = st.query(g, predicate="intersects")
    k = i < j
    i, j = i[k], j[k]
    c = shapely.length(shapely.intersection(shapely.boundary(g[i]), shapely.boundary(g[j])))
    viz = [[] for _ in g]
    for a, b, m in zip(i, j, c):
        if m >= minimo:
            viz[a].append((int(b), round(float(m))))
            viz[b].append((int(a), round(float(m))))
    return [sorted(v, key=lambda t: -t[1]) for v in viz]


def parcelas(g, alvo):
    """Para cada g, lista (índice do alvo, % da área, m²) em ordem decrescente."""
    st = shapely.STRtree(alvo)
    i, j = st.query(g, predicate="intersects")
    a = shapely.area(shapely.intersection(g[i], alvo[j]))
    out = [[] for _ in g]
    for x, y, m in zip(i, j, a):
        if m > 1:
            out[x].append((int(y), 100 * m / g[x].area, m))
    return [sorted(o, key=lambda t: -t[1]) for o in out]


def nomes_alternativos(nomes, g, trabalho):
    st = shapely.STRtree(g)
    chaves = {norm(n) for n in nomes} | {norm(n, False) for n in nomes}
    alt = []

    def onde(p):
        r = st.query(p, predicate="intersects")
        return nomes[r[0]] if len(r) else None

    for x in ler(DADOS / "nomes_alternativos_manuais.json"):
        if x.get("referencia"):  # nome sem limite: aponta para um equipamento público de mesmo nome ou vizinho
            cam, alvo = x.pop("referencia").split(":")
            fs = ler(CAMADAS / {"estacao": "estacoes.geojson", "parque": "parques.geojson"}[cam])["features"]
            q = geometrias([f for f in fs if f["properties"]["nome"] == alvo])[0].representative_point()
            w = para_wgs(q)
            x.update(bairros=[onde(q)], lon=round(w.x, 5), lat=round(w.y, 5))
        alt.append(x)
    v2 = DADOS / "experimental" / "bairros_v2.geojson"
    if v2.exists():  # bairros postais pequenos que a suavização da V1 absorveu
        F = [f for f in ler(v2)["features"] if f["properties"]["bairro"] not in nomes]
        for f, q in zip(F, geometrias(F) if F else []):
            p = ponto_interno(q)
            w = para_wgs(p)
            alt.append({"nome": f["properties"]["bairro"], "tipo": "absorvido", "bairros": [onde(p)], "lon": round(w.x, 5), "lat": round(w.y, 5),
                        "fonte": "Base de CEPs de 2018 e CNEFE 2022",
                        "nota": "Existe nos Correios, mas tem tão poucos endereços que o traçado atual (V1) o juntou ao vizinho. No traçado experimental (V2) ele aparece separado."})
    vistos = {norm(x["nome"]) for x in alt}
    osm = ler(DADOS / "osm_bairros_e_distritos.geojson")["features"]
    gosm = geometrias(osm)
    for f, q in zip(osm, gosm):
        n, camada = f["properties"]["name"], f["properties"]["layer"]
        if camada == "distrito" or not n or n == "?" or norm(n) in chaves:
            continue
        if camada == "bairro_ponto":
            b, p = onde(q), q
            bs = [b] if b else []
        else:
            pr = parcelas(np.array([q]), g)[0]
            bs, p = [nomes[i] for i, pct, _ in pr if pct >= 10], q.representative_point()
        if bs:
            w = para_wgs(p)
            alt.append({"nome": n, "tipo": "popular", "bairros": bs, "lon": round(w.x, 5), "lat": round(w.y, 5),
                        "fonte": "OpenStreetMap", "nota": "Nome registrado no OpenStreetMap; não existe na divisão postal."})
            vistos.add(norm(n))
    if trabalho and os.path.exists(os.path.join(trabalho, "cnefe_cep.pkl")):
        m = pd.read_pickle(os.path.join(trabalho, "cnefe_cep.pkl"))
        m = m[m.BAIRRO.notna() & m.DSC_LOCALIDADE.notna()]
        v = m.DSC_LOCALIDADE.value_counts()
        dist = {norm(f["properties"]["name"]) for f in osm if f["properties"]["layer"] == "distrito"}
        gen = re.compile(r"^(SAO PAULO|ZONA |SETOR |DISTRITO|QUADRA|BLOCO|PARQUE RESIDENCIAL$|CENTRO$|.*\d)")
        cand = [n for n, q in v.items() if q >= 500 and norm(n) not in chaves | dist | vistos and not gen.match(n)]
        s = m[m.DSC_LOCALIDADE.isin(cand)]
        for n, d in s.groupby("DSC_LOCALIDADE"):
            c = shapely.Point(d.LONGITUDE.median(), d.LATITUDE.median())
            xy = para_utm(shapely.points(d.LONGITUDE.values, d.LATITUDE.values))
            raio = float(np.percentile(shapely.distance(xy, para_utm(c)), 75))
            if raio > 1500:  # nome espalhado demais para indicar um lugar
                continue
            q = d.BAIRRO.value_counts(normalize=True)
            alt.append({"nome": titulo(norm(n)),
                        "tipo": "recenseador", "bairros": list(q[q >= .1].index), "lon": round(c.x, 5), "lat": round(c.y, 5),
                        "fonte": "IBGE, CNEFE 2022 (DSC_LOCALIDADE)",
                        "nota": f"Localidade anotada pelo recenseador em {len(d):,} endereços.".replace(",", ".")})
            vistos.add(norm(n))
    return alt


def principal():
    v1 = {f["properties"]["bairro"]: f["properties"] for f in ler(DADOS / "bairros_sp.geojson")["features"]}
    f = ler(DERIVADOS / "bairros_v1_topologia.geojson")["features"]
    nomes = [x["properties"]["bairro"] for x in f]
    g = geometrias(f)
    pi = np.array([ponto_interno(x) for x in g])
    piw, cen = para_wgs(pi), para_wgs(shapely.centroid(g))
    ids = identificadores(nomes, dict(zip(nomes, piw)))
    D, S = ler(CAMADAS / "distritos.geojson")["features"], ler(CAMADAS / "subprefeituras.geojson")["features"]
    osm_nomes = {norm(x["properties"]["name"]): x["properties"]["name"]
                 for x in ler(DADOS / "osm_bairros_e_distritos.geojson")["features"] if x["properties"]["layer"] == "distrito"}
    dn = [osm_nomes.get(norm(x["properties"]["nome"]), x["properties"]["nome"]) for x in D]
    sub = {x["properties"]["cd_sub"]: x["properties"] for x in S}
    pd_, viz = parcelas(g, geometrias(D)), vizinhos(g)
    ender = ler(DERIVADOS / "enderecos_por_bairro.json") if (DERIVADOS / "enderecos_por_bairro.json").exists() else {}
    inc = ler(DERIVADOS / "incerteza_bairros.json") if (DERIVADOS / "incerteza_bairros.json").exists() else {}
    out, trocou = {}, []
    for k, n in enumerate(nomes):
        sig = [t for t in pd_[k] if t[1] >= MIN_PCT and t[2] >= MIN_M2] or pd_[k][:1]
        d0 = D[sig[0][0]]["properties"]
        partes = sorted(shapely.get_parts(g[k]), key=lambda p: -p.area)
        longe = [round(float(p.distance(partes[0]))) for p in partes[1:] if p.area >= .05 * partes[0].area]
        a = {
            "id": ids[n], "bairro": n, "slug": slug(n),
            "area_km2": round(g[k].area / 1e6, 4), "perimetro_km": round(g[k].length / 1e3, 3), "partes": len(partes),
            "distancia_partes_m": max(longe, default=0),
            "centroide": [round(cen[k].x, 5), round(cen[k].y, 5)], "ponto": [round(piw[k].x, 5), round(piw[k].y, 5)],
            "distritos": [[dn[i], round(p, 1)] for i, p, _ in sig],
            "distritos_todos": [[dn[i], round(p, 3)] for i, p, _ in pd_[k]],
            "atravessa_distritos": len(sig) > 1,
            "subprefeitura": sub[d0["cd_sub"]]["nome"], "regiao": d0["regiao"],
            "vizinhos": [ids[nomes[i]] for i, _ in viz[k]],
            "enderecos": v1[n]["enderecos"], **{c: ender[n][c] for c in ("enderecos_no_poligono", "faces", "ceps") if n in ender},
        }
        if n in inc:
            a["evidencia"] = inc[n]
        if norm(v1[n]["distrito"]) != norm(dn[sig[0][0]]):
            trocou.append([n, v1[n]["distrito"], dn[sig[0][0]], round(float(sig[0][1]), 1)])
        out[ids[n]] = a
    gravar(DERIVADOS / "atributos.json", out, indent=None, separators=(",", ":"))
    ar = np.array([a["area_km2"] for a in out.values()])
    rel = {"bairros": len(out), "significancia": {"min_pct": MIN_PCT, "min_m2": MIN_M2},
           "mais_de_3pct_fora_do_limite_oficial": sorted(a["bairro"] for a in out.values() if sum(p for _, p in a["distritos_todos"]) < 97),
           "atravessam_distritos": sum(a["atravessa_distritos"] for a in out.values()),
           "partes_separadas_mais_de_1km": sorted([[a["bairro"], a["distancia_partes_m"]] for a in out.values() if a["distancia_partes_m"] > 1000], key=lambda t: -t[1]),
           "distrito_predominante_diferente_da_v1": trocou,
           "area_km2_percentis": dict(zip(["min", "p10", "p25", "p50", "p75", "p90", "max"], np.percentile(ar, [0, 10, 25, 50, 75, 90, 100]).round(4).tolist()))}
    gravar(RELATORIOS / "atributos.json", rel, indent=1)
    alt = nomes_alternativos(nomes, g, os.environ.get("TRABALHO"))
    for x in alt:
        x["bairros"] = [ids[b] for b in x["bairros"]]
    alvo = DERIVADOS / "nomes_alternativos.json"
    if os.environ.get("TRABALHO") or not alvo.exists():
        gravar(alvo, alt, indent=0)
    print({k: v if not isinstance(v, list) else (len(v), v[:12]) for k, v in rel.items()})
    print("nomes alternativos", pd.Series([x["tipo"] for x in alt]).value_counts().to_dict())


if __name__ == "__main__":
    principal()
