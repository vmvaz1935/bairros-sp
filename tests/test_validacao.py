"""Testes da validação, da V2 e da incerteza com dados sintéticos pequenos."""
import pathlib
import sys

import numpy as np
import pytest
import shapely

R = pathlib.Path(__file__).resolve().parent.parent / "scripts"
sys.path[:0] = [str(R), str(R / "validacao"), str(R / "experimental")]
import metodos as M  # noqa: E402
from faces import dobras_bloco, dobras_grupo  # noqa: E402
from incerteza import classificar  # noqa: E402
from pontos import confrontar, indice_nomes, resumo  # noqa: E402

NOMES = ["Jardim São Pedro", "Centro", "Jardim São Pedro (Zona Sul)"]
G = np.array([shapely.box(0, 0, 1000, 1000), shapely.box(1000, 0, 2000, 1000), shapely.box(50_000, 0, 51_000, 1000)])


def _c(nome, x, y, **k):
    return confrontar(nome, shapely.Point(x, y), NOMES, G, shapely.STRtree(G), indice_nomes(NOMES), **k)


def test_nome_repetido_usa_a_ocorrencia_mais_proxima():
    r = _c("Jd. São Pedro", 50_500, 500)  # o script antigo mediria ~49,5 km até a primeira ocorrência
    assert r["dist_m"] == 0 and r["classe"] == "dentro" and len(r["esperado"]) == 2


def test_ponto_na_fronteira_e_fora():
    assert _c("Centro", 1000, 500)["classe"] == "fronteira"
    assert _c("Centro", 995, 500)["classe"] == "fronteira"
    r = _c("Centro", 900, 500)
    assert (r["classe"], r["dist_m"], r["encontrado"]) == ("perto", 100.0, "Jardim São Pedro")
    assert _c("Centro", 500, 500)["classe"] == "fora"


def test_sem_nome_postal_entra_no_denominador_separado():
    s = resumo([_c("Panamby", 500, 500), _c("Centro", 1500, 500), _c("Centro", 900, 500)])
    assert (s["n"], s["sem_correspondencia"], s["dentro_pct"], s["ate_100m_pct"]) == (2, 1, 50.0, 100.0)


def test_homonimo_de_distrito():
    assert _c("Centro", 1500, 500, distritos=frozenset({"CENTRO"}))["homonimo_distrito"]


def test_cep_e_bloco_nunca_vazam_entre_dobras():
    rng = np.random.default_rng(3)
    cep = rng.integers(0, 60, 2000).astype(str)
    P = rng.uniform(0, 5000, (2000, 2))
    for grupo, d in ((cep, dobras_grupo(cep, 5)), (np.floor(P / 500) @ [1000, 1], dobras_bloco(P, 500, 5))):
        assert set(d) == set(range(5))
        for g in np.unique(grupo):
            assert len(np.unique(d[grupo == g])) == 1


@pytest.fixture
def cidade():
    X, Y = np.meshgrid(np.arange(20) * 40.0, np.arange(20) * 40.0)
    P = np.column_stack([X.ravel(), Y.ravel()]) + 20
    lab = (P[:, 0] > 400).astype(np.int64)
    lab[215] = 2  # bairro de uma face só, cercado por outro
    return P, lab, np.full(400, 3.0)


def test_suavizacao_v1_apaga_bairro_minusculo_e_v2_protege(cidade):
    P, lab, n = cidade
    assert 2 not in M.suavizar_v1(P, lab, n)
    assert 2 in M.suavizar_v1(P, lab, n, minimo=7, protege=5)


def test_tracado_e_cobertura_exata_e_nao_perde_bairro(cidade):
    P, lab, _ = cidade
    mun = shapely.box(0, 0, 800, 800)
    g, ids = M.tracar(M.celulas(P, mun), lab)
    assert ids.tolist() == [0, 1, 2] and shapely.coverage_is_valid(g)
    assert shapely.area(g).sum() == pytest.approx(mun.area, rel=1e-6)


def test_fragmento_solto_vai_ao_vizinho():
    p = np.array([shapely.box(0, 0, 1000, 1000), shapely.box(1000, 0, 2000, 1000), shapely.box(2000, 0, 2100, 100), shapely.box(2000, 100, 3000, 1000)])
    p = shapely.coverage_clean(p, gap_width=1)  # insere os vértices comuns
    q, d = M.limpar_fragmentos(p, np.array([0, 1, 0, 2]))
    assert len(q) == 3 and sorted(d) == [0, 1, 2]


def test_regras_de_evidencia():
    c = classificar([10, 100, 200, 500, 10, 10], [30, 30, 30, 0, 30, 30], [1, 1, 1, 1, 1, 0.4], [False] * 4 + [True, False])
    assert c.tolist() == [0, 1, 2, 3, 2, 2]
