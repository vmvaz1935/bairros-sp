"""Contrato dos arquivos do site e regressões dos dados publicados."""
import csv
import hashlib

import numpy as np
import pytest
import shapely

from comum import DADOS, DERIVADOS, WEB, geometrias, ler, metricas_cobertura, para_utm
from topojson_min import decodificar


@pytest.fixture(scope="module")
def tabela():
    t = ler(WEB / "bairros.json")
    return {r[0]: dict(zip(t["colunas"], r)) for r in t["linhas"]}


@pytest.fixture(scope="module")
def geo():
    return decodificar(ler(WEB / "bairros.topo.json"), "bairros")


def test_v1_canonica_intacta():
    h = hashlib.sha256((DADOS / "bairros_sp.geojson").read_bytes()).hexdigest()
    assert h == "b0d06126ce9c3072d1b8a2d106ba8b8d9afeaf52a10a09496b5af6dd091cdf8d"


def test_nenhum_bairro_sumiu(tabela, geo):
    v1 = {f["properties"]["bairro"] for f in ler(DADOS / "bairros_sp.geojson")["features"]}
    assert len(v1) == 1854 and {b["bairro"] for b in tabela.values()} == v1 and set(geo) == set(tabela)


def test_identificadores_unicos_e_estaveis(tabela):
    with open(DADOS / "identificadores.csv", encoding="utf-8") as f:
        r = list(csv.DictReader(f))
    assert len({x["id"] for x in r}) == len({x["bairro"] for x in r}) == len({x["slug"] for x in r}) == len(r)
    fixo = {x["bairro"]: x["id"] for x in r}
    assert fixo["Jardim Paulista"] == "b0780"  # links já compartilhados dependem disto
    assert all(fixo[b["bairro"]] == f"b{i:04d}" for i, b in tabela.items())


def test_topologia_corrigida():
    m = metricas_cobertura(geometrias(ler(DERIVADOS / "bairros_v1_topologia.geojson")["features"]))
    assert (m["invalidos"], m["vazios"], m["lacunas_internas"], m["pares_sobrepostos_1m2"]) == (0, 0, 0, 0)


def test_site_mantem_areas(tabela, geo):
    ids = sorted(geo)
    g = np.array([geo[i] for i in ids])
    assert shapely.is_valid(g).mean() > .995  # a grade de 1e5 pode colar vértices em pontas finas
    u = shapely.area(para_utm(g)) / 1e6
    a = np.array([tabela[i]["area_km2"] for i in ids])
    grandes = a > .01
    assert np.abs(u / a - 1)[grandes].max() < .02
    assert u.sum() == pytest.approx(a.sum(), rel=1e-4)


def test_vizinhanca_simetrica(tabela):
    for i, b in tabela.items():
        assert i not in b["vizinhos"]
        assert all(i in tabela[v]["vizinhos"] for v in b["vizinhos"])


def test_ponto_de_referencia_dentro(tabela, geo):
    assert all(geo[i].contains(shapely.Point(b["ponto"])) for i, b in tabela.items())


def test_distritos_somam(tabela):
    todos = {a["bairro"]: a for a in ler(DERIVADOS / "atributos.json").values()}
    for b in tabela.values():
        assert 0 < sum(p for _, p in b["distritos"]) <= 100.2
    # o recorte da V1 usa o OSM; perto da divisa do município ele passa alguns metros do limite oficial
    fora = [n for n, a in todos.items() if sum(p for _, p in a["distritos_todos"]) < 97]
    assert len(fora) < 35
    assert len({b["distritos"][0][0] for b in tabela.values()}) == 96


def test_nomes_alternativos_apontam_para_bairros(tabela):
    n = ler(WEB / "nomes.json")
    assert all(x["bairros"] and set(x["bairros"]) <= set(tabela) and x["fonte"] and x["nota"] for x in n)
    j = next(x for x in n if x["nome"] == "Jardins")
    assert {tabela[i]["bairro"] for i in j["bairros"]} == {"Jardim Paulista", "Jardim América", "Jardim Europa", "Jardim Paulistano"}


def test_cep_sem_posicao_quando_ha_poucos_enderecos(tabela):
    d = ler(WEB / "cep" / "014.json")
    assert all(len(v) in (2, 4) and v[0] in tabela for v in d.values())
    assert any(len(v) == 2 for f in (WEB / "cep").iterdir() for v in ler(f).values())


def test_manifesto_confere_com_arquivos():
    for nome, a in ler(WEB / "manifesto.json")["arquivos"].items():
        assert hashlib.sha256((WEB / nome).read_bytes()).hexdigest()[:16] == a["sha256"], nome
