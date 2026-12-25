"""Funções compartilhadas: projeção, leitura, normalização de nomes e medidas.

Toda medida em metros é feita em SIRGAS 2000 / UTM 23S (EPSG:31983).
Os arquivos publicados ficam em WGS84 (EPSG:4326).
"""
import json
import pathlib
import re
import unicodedata

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import mapping, shape

RAIZ = pathlib.Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
DERIVADOS = DADOS / "derivados"
CAMADAS = DADOS / "camadas"
WEB = RAIZ / "docs" / "data"
RELATORIOS = RAIZ / "docs-tecnicos" / "relatorios"

_ida = Transformer.from_crs(4326, 31983, always_xy=True)
_volta = Transformer.from_crs(31983, 4326, always_xy=True)


def _aplica(t, g):
    return shapely.transform(g, lambda a: np.column_stack(t.transform(a[:, 0], a[:, 1])))


def para_utm(g):
    """WGS84 -> UTM 23S (geometria ou vetor de geometrias)."""
    return _aplica(_ida, g)


def para_wgs(g):
    """UTM 23S -> WGS84."""
    return _aplica(_volta, g)


def ler(caminho):
    with open(caminho, encoding="utf-8") as f:
        return json.load(f)


def gravar(caminho, obj, **kw):
    caminho = pathlib.Path(caminho)
    caminho.parent.mkdir(parents=True, exist_ok=True)
    kw.setdefault("ensure_ascii", False)
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(obj, f, **kw)


def geometrias(feicoes, utm=True):
    g = np.array([shape(f["geometry"]) for f in feicoes])
    return para_utm(g) if utm else g


def feicao(g_wgs, props, casas=6):
    g = shapely.set_precision(g_wgs, 0) if casas is None else g_wgs
    return {"type": "Feature", "properties": props, "geometry": _arred(mapping(g), casas)}


def _arred(m, casas):
    if casas is None:
        return m

    def r(c):
        return [round(c[0], casas), round(c[1], casas)] if isinstance(c[0], (int, float)) else [r(x) for x in c]

    return {"type": m["type"], "coordinates": r(m["coordinates"])}


def colecao(feicoes, **extra):
    return {"type": "FeatureCollection", **extra, "features": feicoes}


_ABREV = [
    (r"\bJD\b", "JARDIM"), (r"\bVL\b", "VILA"), (r"\bPQ\b|\bPQUE\b", "PARQUE"), (r"\bCH\b", "CHACARA"),
    (r"\bSTA\b", "SANTA"), (r"\bSTO\b", "SANTO"), (r"\bCJ\b|\bCONJ\b", "CONJUNTO"),
    (r"\bRES\b", "RESIDENCIAL"), (r"\bCID\b", "CIDADE"),
]


def norm(s, tira_parenteses=True):
    """Nome sem acento, em maiúsculas, com abreviações expandidas."""
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().upper()
    if tira_parenteses:
        s = re.sub(r"\(.*?\)", "", s)
    for a, b in _ABREV:
        s = re.sub(a, b, s)
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 ]", " ", s)).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", norm(s, False).lower()).strip("-")


def metricas_cobertura(g, area_ref=None):
    """Soma, união, sobreposição e lacunas de um conjunto de polígonos em UTM (km²)."""
    g = np.asarray(g)
    uniao = shapely.union_all(g)
    st = shapely.STRtree(g)
    i, j = st.query(g, predicate="intersects")
    k = i < j
    inter = shapely.area(shapely.intersection(g[i[k]], g[j[k]])) if k.any() else np.zeros(0)
    furos = [shapely.Polygon(r) for p in shapely.get_parts(uniao) for r in p.interiors]
    partes = np.array([len(shapely.get_parts(x)) for x in g])
    r = {
        "poligonos": int(len(g)),
        "invalidos": int((~shapely.is_valid(g)).sum()),
        "vazios": int(shapely.is_empty(g).sum()),
        "vertices": int(shapely.get_num_coordinates(g).sum()),
        "componentes": int(partes.sum()),
        "multipartes": int((partes > 1).sum()),
        "area_somada_km2": round(float(shapely.area(g).sum()) / 1e6, 4),
        "area_uniao_km2": round(float(uniao.area) / 1e6, 4),
        "pares_sobrepostos_1m2": int((inter > 1).sum()),
        "area_sobreposta_km2": round(float(inter.sum()) / 1e6, 5),
        "lacunas_internas": len(furos),
        "area_lacunas_internas_km2": round(sum(f.area for f in furos) / 1e6, 5),
        "cobertura_valida": bool(shapely.coverage_is_valid(g)),
    }
    if area_ref is not None:
        r["area_referencia_km2"] = round(area_ref.area / 1e6, 4)
        r["area_descoberta_km2"] = round(area_ref.difference(uniao).area / 1e6, 5)
        r["area_fora_km2"] = round(uniao.difference(area_ref).area / 1e6, 5)
        r["cobertura_pct"] = round(100 * uniao.intersection(area_ref).area / area_ref.area, 4)
    return r
