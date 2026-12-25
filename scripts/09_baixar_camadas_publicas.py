"""Baixa camadas oficiais do GeoSampa (WFS) e grava versões leves em dados/camadas/.

Licença dos dados: CC BY-SA 4.0, Prefeitura do Município de São Paulo / GeoSampa
(processo SEI 6066.2020/0003044-4). Uso: python scripts/09_baixar_camadas_publicas.py [camada ...]
"""
import collections
import datetime
import hashlib
import json
import re
import sys
import urllib.request

import shapely
from shapely.geometry import shape

from comum import CAMADAS, DADOS, colecao, feicao, gravar, ler, norm, para_wgs

WFS = ("http://wfs.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wfs?service=WFS&version=2.0.0"
       "&request=GetFeature&outputFormat=application/json&srsName=EPSG:31983&typeNames=geoportal:")
MINUSC = {"da", "de", "do", "das", "dos", "e"}
SIGLAS = {"Emtu": "EMTU", "Abd": "ABD", "Term.": "Terminal", "Cptm": "CPTM", "Usp": "USP", "Ceu": "CEU", "Aacd": "AACD",
          "Masp": "MASP", "Ii": "II", "Cemucam": "CEMUCAM", "Cid.": "Cidade", "e. Carvalho": "E. Carvalho",
          "Rodoviario": "Rodoviário", "Eucalíptos": "Eucaliptos", "Anhangüera": "Anhanguera",
          "do O": "do Ó", "M Boi": "M'Boi", "Shangrilá": "Shangri-lá"}


def lexico():
    """Palavra sem acento -> grafia acentuada mais comum nos nomes postais, do OSM e de ruas."""
    c = collections.Counter()
    nomes = [f["properties"]["bairro"] for f in ler(DADOS / "bairros_sp.geojson")["features"]]
    nomes += [f["properties"]["name"] or "" for f in ler(DADOS / "osm_bairros_e_distritos.geojson")["features"]] * 2
    with open(DADOS.parent / "dados_brutos" / "cep_sp.csv", encoding="utf-8") as f:
        nomes += [ln.split(";")[4] for ln in f]
    for n in nomes:
        c.update(w for w in re.findall(r"[^\W\d_]+", n) if len(w) > 1)
    d = {}
    for w, q in c.items():
        k = norm(w, False).lower()
        if q > d.get(k, ("", 0))[1]:
            d[k] = (w, q)
    return {k: w for k, (w, _) in d.items()}


LEX = {}


def titulo(s):
    """'SAO MIGUEL' -> 'São Miguel'. Só acentua palavras que chegam sem acento."""
    s = re.sub(r"\s+", " ", (s or "").strip())
    if not s:
        return None
    if not LEX:
        LEX.update(lexico())

    def palavra(m):
        w = m.group(0)
        if w.isascii():
            w = LEX.get(w.lower(), w)
        w = w[0].upper() + w[1:].lower()
        return w.lower() if w.lower() in MINUSC and m.start() else w

    s = re.sub(r"[^\W\d_]+", palavra, s)
    for a, b in SIGLAS.items():
        s = re.sub(rf"(?<!\w){re.escape(a)}(?!\w)", b, s)
    return s


def bruto(nome):
    with urllib.request.urlopen(WFS + nome, timeout=300) as r:
        b = r.read()
    return json.loads(b)["features"], hashlib.sha256(b).hexdigest()


def pontos(fs, f):
    return [(shape(x["geometry"]), f(x["properties"])) for x in fs if x["geometry"]]


def por_nome(pares):
    """Junta pontos da mesma estação (uma por linha) num ponto só, com a lista de linhas."""
    d = {}
    for g, p in pares:
        d.setdefault(p["nome"], []).append((g, p))
    out = []
    for n, v in d.items():
        g = shapely.union_all([x[0] for x in v]).centroid
        out.append((g, {"nome": n, "linhas": sorted({x[1]["linha"] for x in v}), "tipo": v[0][1]["tipo"]}))
    return out


def estacao(tipo):
    return lambda p: {"nome": titulo(p["nm_estacao_metro_trem"]), "tipo": tipo,
                      "linha": f'{p["cd_identificador_linha"]}-{titulo(p["nm_linha_metro_trem"])}'}


def linha(tipo):
    return lambda p: {"linha": f'{p["cd_identificador_linha"]}-{titulo(p["nm_linha_metro_trem"])}', "tipo": tipo}


def parque(p):
    if p["tx_situacao"].startswith(("Proposto", "Implantacao")):
        return None  # só parques existentes
    return {"nome": titulo(p["nm_area"]), "tipo": p["tx_tipo_categoria"], "ha": round(float(p["qt_area_metro"]) / 1e4, 1)}


def corredor(p):
    return {"nome": titulo(p["nm_corredor"])} if p["dc_tipo_status_corredor_onibus"] == "Em Operação" else None


# camada de saída: (camadas do WFS, conversor, tolerância de simplificação em m, título)
PLANO = {
    "distritos": (["distrito_municipal"], lambda p: {
        "nome": titulo(p["nm_distrito_municipal"]), "sigla": p["sg_distrito_municipal"],
        "codigo": int(p["cd_distrito_municipal"]), "cd_sub": p["cd_identificador_subprefeitura"],
        "regiao": p["nm_regiao_05"]}, None, "Distritos municipais"),
    "subprefeituras": (["subprefeitura"], lambda p: {
        "nome": titulo(p["nm_subprefeitura"]), "sigla": p["sg_subprefeitura"],
        "cd_sub": p["cd_identificador_subprefeitura"], "regiao": p["nm_regiao_05"]}, None, "Subprefeituras"),
    "estacoes": (["estacao_metro", "estacao_trem"], None, None, "Estações de metrô e trem"),
    "linhas": (["linha_metro", "linha_trem"], None, 4, "Linhas de metrô e trem"),
    "terminais": (["terminal_onibus"], lambda p: {"nome": titulo(p["nm_terminal"]), "tipo": titulo(p["nm_tipo_terminal"])}, None, "Terminais de ônibus"),
    "corredores": (["corredor_onibus"], corredor, 4, "Corredores de ônibus"),
    "ciclovias": (["via_bicicleta"], lambda p: {"nome": titulo(p["nm_programa"] or p["nm_trecho_via_bicicleta"]), "tipo": p["tx_tipo_via_bicicleta"]}, 4, "Vias de bicicleta"),
    "parques": (["GEOSAMPA_cadparcs_parque_unidade_conservacao"], parque, 4, "Parques e unidades de conservação"),
    "represas": (["represa_nivel_maximo"], lambda p: {"nome": titulo(p["nm_acidente"])}, 12, "Represas (nível máximo)"),
    "apas": (["GEOSAMPA_cadparcs_area_protecao_apa"], lambda p: {"nome": titulo(p["nm_area_protecao_ambiental"])}, 15, "Áreas de proteção ambiental"),
}


def principal(quais):
    man_p = CAMADAS / "manifesto.json"
    man = json.loads(man_p.read_text()) if man_p.exists() else {}
    for saida in quais or PLANO:
        origens, conv, tol, tit = PLANO[saida]
        pares, sums, n = [], {}, 0
        for o in origens:
            fs, h = bruto(o)
            sums[o], n = h, n + len(fs)
            c = conv or (estacao if saida == "estacoes" else linha)("Metrô" if "metro" in o else "Trem")
            p = [(g, q) for g, q in pontos(fs, c) if q]
            pares += por_nome(p) if saida == "estacoes" else p
        geos = [shapely.make_valid(shapely.force_2d(x[0])) for x in pares]
        if tol:
            geos = [x.simplify(tol) for x in geos]
        fe = [feicao(w, q, 6) for w, (_, q) in zip(para_wgs(geos), pares)]
        gravar(CAMADAS / f"{saida}.geojson", colecao(fe), separators=(",", ":"))
        man[saida] = {
            "titulo": tit, "camadas_wfs": origens, "feicoes_na_origem": n, "feicoes": len(fe),
            "simplificacao_m": tol or 0, "sha256_origem": sums, "baixado_em": datetime.date.today().isoformat(),
            "fonte": "GeoSampa, Prefeitura do Município de São Paulo", "licenca": "CC BY-SA 4.0",
        }
        print(saida, n, "->", len(fe), (CAMADAS / f"{saida}.geojson").stat().st_size)
    gravar(man_p, man, indent=1)


if __name__ == "__main__":
    principal(sys.argv[1:])
