"""Gera, a partir da V1 publicada, uma cobertura sem lacunas nem sobreposições.

A V1 simplifica cada bairro isoladamente, então vizinhos deixaram de compartilhar
a mesma linha. Aqui as fronteiras são reencaixadas em conjunto (coverage_clean) sem
mudar nenhum bairro de lugar. `dados/bairros_sp.geojson` não é alterado.

Parâmetros
  ENCAIXE_M  distância para unir vértices quase iguais. 0,5 m é o que o buffer da V1 introduz.
  LACUNA_M   largura máxima de uma lacuna preenchida. A maioria nasce da simplificação da V1
             (cerca de 5 m por lado). As mais largas, de até 33 m, vêm dos limites de distrito do
             OSM, simplificados um a um. Não há enclave de outro município dentro da capital, então
             toda lacuna interna é erro; 40 m cobre todas as observadas.
"""
import numpy as np
import shapely

from comum import DADOS, DERIVADOS, RELATORIOS, colecao, feicao, geometrias, gravar, ler, metricas_cobertura, para_wgs

ENCAIXE_M = 0.5
LACUNA_M = 40.0


def corrigir(g, lacuna=LACUNA_M, encaixe=ENCAIXE_M):
    g = shapely.coverage_clean(np.asarray(g), gap_width=lacuna, snapping_distance=encaixe)
    return g


def principal():
    f = ler(DADOS / "bairros_sp.geojson")["features"]
    osm = ler(DADOS / "osm_bairros_e_distritos.geojson")["features"]
    mun = shapely.union_all(geometrias([x for x in osm if x["properties"]["layer"] == "distrito"]))
    # fecha as frestas de simplificação entre os distritos do OSM
    mun = mun.buffer(10, join_style="mitre").buffer(-10, join_style="mitre")
    antes = geometrias(f)
    depois = corrigir(antes)
    if shapely.is_empty(depois).any():
        raise SystemExit("algum bairro sumiu na correção")
    da = shapely.area(depois) - shapely.area(antes)
    dif = shapely.area(shapely.symmetric_difference(antes, depois))
    rel = {
        "parametros": {"encaixe_m": ENCAIXE_M, "lacuna_m": LACUNA_M},
        "antes": metricas_cobertura(antes, mun),
        "depois": metricas_cobertura(depois, mun),
        "alteracao": {
            "bairros_com_mudanca_de_area_acima_de_1pct": int((abs(da) / shapely.area(antes) > 0.01).sum()),
            "maior_mudanca_de_area_pct": round(float((abs(da) / shapely.area(antes)).max() * 100), 3),
            "mudanca_mediana_pct": round(float(np.median(abs(da) / shapely.area(antes)) * 100), 4),
            "area_total_alterada_km2": round(float(dif.sum()) / 1e6, 4),
            "hausdorff_mediana_m": round(float(np.median(shapely.hausdorff_distance(antes, depois))), 2),
            "hausdorff_max_m": round(float(shapely.hausdorff_distance(antes, depois).max()), 2),
        },
    }
    gravar(RELATORIOS / "topologia_v1.json", rel, indent=1)
    out = [feicao(g, {"bairro": x["properties"]["bairro"]}, 7) for x, g in zip(f, para_wgs(depois))]
    gravar(DERIVADOS / "bairros_v1_topologia.geojson", colecao(out), separators=(",", ":"))
    for k in ("antes", "depois", "alteracao"):
        print(k, rel[k])


if __name__ == "__main__":
    principal()
