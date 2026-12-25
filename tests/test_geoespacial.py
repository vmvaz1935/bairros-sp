"""Regras geográficas com geometrias pequenas e sintéticas."""
import importlib
import random

import numpy as np
import pytest
import shapely
from shapely.geometry import MultiPolygon, Point, Polygon, box

from comum import metricas_cobertura, norm, para_utm, para_wgs, slug
from topojson_min import codificar, decodificar

atributos = importlib.import_module("10_calcular_atributos")
topologia = importlib.import_module("08_corrigir_topologia")
web = importlib.import_module("12_exportar_web")
ruas = importlib.import_module("11_indice_ruas_ceps")
camadas = importlib.import_module("09_baixar_camadas_publicas")


def test_projecao_ida_e_volta():
    p = shapely.points([[-46.6559, -23.5614], [-46.80, -23.99]])
    assert np.allclose(shapely.get_coordinates(para_wgs(para_utm(p))), shapely.get_coordinates(p), atol=1e-9)


def test_distancia_metrica_de_um_grau_de_latitude():
    a, b = para_utm(Point(-46.65, -23.55)), para_utm(Point(-46.65, -23.56))
    assert a.distance(b) == pytest.approx(1107.4, abs=1.5)  # 0,01 grau no elipsoide GRS80


def test_area_com_buraco():
    g = Polygon([(0, 0), (100, 0), (100, 100), (0, 100)], [[(40, 40), (60, 40), (60, 60), (40, 60)]])
    assert g.area == 10000 - 400
    assert not g.contains(Point(50, 50))


def test_metricas_acham_lacuna_e_sobreposicao():
    quadro = [box(0, 0, 30, 10), box(0, 20, 30, 30), box(0, 10, 10, 20), box(20, 10, 30, 20)]  # buraco no meio
    m = metricas_cobertura(np.array(quadro + [box(25, 0, 35, 10)]))
    assert m["lacunas_internas"] == 1 and m["area_lacunas_internas_km2"] == pytest.approx(1e-4)
    assert m["pares_sobrepostos_1m2"] == 1 and not m["cobertura_valida"]


def test_correcao_fecha_fresta_sem_mover_vizinhos():
    g = np.array([box(0, 0, 100, 100), box(103, 0, 200, 100), box(0, 100, 200, 200), box(0, -100, 200, 0)])
    r = topologia.corrigir(g)
    m = metricas_cobertura(r)
    assert m["lacunas_internas"] == 0 and m["cobertura_valida"]
    assert abs(shapely.area(r).sum() - 60000) < 1
    assert max(shapely.hausdorff_distance(g, r)) <= 4


def test_simplificacao_conjunta_mantem_divisa_comum():
    rnd = random.Random(1)
    meio = [(50 + rnd.uniform(-2, 2), y) for y in range(0, 101, 5)]
    a, b = Polygon([(0, 0), *meio, (0, 100)]), Polygon([(100, 0), (100, 100), *meio[::-1]])
    r = shapely.coverage_simplify(np.array([a, b]), 4)
    assert shapely.coverage_is_valid(r) and shapely.get_num_coordinates(r).sum() < shapely.get_num_coordinates([a, b]).sum()


def test_topojson_ida_e_volta_com_enclave_e_multiparte():
    furo = [(-46.66, -23.56), (-46.65, -23.56), (-46.65, -23.55), (-46.66, -23.55)]
    fora = Polygon([(-46.70, -23.60), (-46.60, -23.60), (-46.60, -23.50), (-46.70, -23.50)], [furo])
    dentro = Polygon(furo)
    duas = MultiPolygon([box(-46.60, -23.60, -46.58, -23.55), box(-46.55, -23.60, -46.53, -23.55)])
    t = codificar({"b": [(fora, 1, {}), (dentro, 2, {}), (duas, 3, {})]}, quant=1e6)
    r = decodificar(t, "b")
    for k, g in ((1, fora), (2, dentro), (3, duas)):
        assert r[k].symmetric_difference(g).area < 1e-7
    usados = [a for g in t["objects"]["b"]["geometries"] for p in ([g["arcs"]] if g["type"] == "Polygon" else g["arcs"]) for x in p for a in x]
    assert len(usados) == len(t["arcs"]) + 1  # a divisa do enclave é guardada uma vez e usada duas


def test_vizinhos_exigem_divisa_e_nao_so_canto():
    g = np.array([box(0, 0, 10, 10), box(10, 0, 20, 10), box(10, 10, 20, 20)])
    v = [[i for i, _ in x] for x in atributos.vizinhos(g)]
    assert v == [[1], [0, 2], [1]]


def test_parcelas_somam_cem_por_cento():
    r = atributos.parcelas(np.array([box(0, 0, 10, 10)]), np.array([box(0, 0, 7, 10), box(7, 0, 20, 10)]))[0]
    assert [round(p) for _, p, _ in r] == [70, 30]


def test_ponto_interno_fica_dentro_de_forma_concava():
    u = Polygon([(0, 0), (100, 0), (100, 100), (80, 100), (80, 20), (20, 20), (20, 100), (0, 100)])
    assert not u.contains(u.centroid) and u.contains(atributos.ponto_interno(u))


def test_nomes_normalizados():
    assert norm("Jd. São  Luís (Zona Leste)") == "JARDIM SAO LUIS"
    assert slug("Jardim Paulistano (Zona Norte)") == "jardim-paulistano-zona-norte"
    assert slug("Colônia (Zona Sul)") != slug("Colônia (Zona Leste)")


@pytest.mark.parametrize("e,s", [("Praça da Sé - lado ímpar", "Praça da Sé"), ("Avenida Paulista - de 612 a 1510 - lado par", "Avenida Paulista"), ("Rua Pio II", "Rua Pio II")])
def test_rua_sem_complemento(e, s):
    assert ruas.limpa(e) == s


def test_parque_proposto_fica_de_fora():
    b = {"tx_tipo_categoria": "Parque Urbano", "nm_area": "Sape", "qt_area_metro": "10000"}
    assert camadas.parque({**b, "tx_situacao": "Proposto - outros"}) is None
    assert camadas.parque({**b, "tx_situacao": "Parque - SVMA"})["ha"] == 1.0
