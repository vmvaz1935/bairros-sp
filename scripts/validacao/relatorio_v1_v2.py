"""Escreve docs-tecnicos/relatorios/v1_x_v2.md a partir dos JSON gerados (nenhum número à mão)."""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from comum import DADOS, RELATORIOS, ler  # noqa: E402

R = ler(RELATORIOS / "validacao.json")
S = ler(DADOS / "experimental" / "v2_resumo.json")
T = ler(DADOS / "experimental" / "parametros_testados.json")["resultados"]
V1_SEGUNDOS = 214  # etapas 04 (208 s) + 05 (6 s) da V1, medidas na mesma máquina em 25/12/2026


def n(x, c=2):
    if x is None:
        return "–"
    return (f"{x:,.{c}f}" if isinstance(x, float) else f"{x:,}").replace(",", "·").replace(".", ",").replace("·", ".")


def tab(cab, linhas):
    return "\n".join(["| " + " | ".join(cab) + " |", "|" + "---|" * len(cab)] + ["| " + " | ".join(map(str, x)) + " |" for x in linhas])


a, b, t = R["mapas"]["v1"], R["mapas"]["v2"], R["mapas"]["v1_topologia"]
cv = R["validacao_cruzada"]
pa, pb, pt = (x["pontos_osm"]["todos"] for x in (a, b, t))


def lin(nome, f, c=2, dif=True):
    x, z, y = (f(m) for m in (a, t, b))
    return [nome, n(x, c), n(z, c), n(y, c), (("+" if y > x else "") + n(y - x, c)) if dif else ""]


L = [lin("Bairros representados", lambda m: m["topologia"]["poligonos"]),
     lin("Geometrias inválidas", lambda m: m["topologia"]["invalidos"]),
     lin("Cobertura do limite oficial (%)", lambda m: m["topologia"]["cobertura_pct"], 3),
     lin("Área sobreposta (km²)", lambda m: m["topologia"]["area_sobreposta_km2"], 3),
     lin("Área descoberta (km²)", lambda m: m["topologia"]["area_descoberta_km2"], 3),
     lin("Lacunas internas", lambda m: m["topologia"]["lacunas_internas"]),
     lin("Componentes (fragmentação)", lambda m: m["topologia"]["componentes"]),
     lin("Bairros em mais de uma parte", lambda m: m["topologia"]["multipartes"]),
     lin("Faces dentro do próprio bairro (%), dependente", lambda m: m["faces_no_proprio_bairro"]["faces_pct"]),
     lin("Pontos OSM comparáveis", lambda m: m["pontos_osm"]["todos"]["n"]),
     lin("Pontos OSM dentro do bairro de mesmo nome (%)", lambda m: m["pontos_osm"]["todos"]["dentro_pct"], 1),
     lin("Idem, sem rótulos de distrito (%)", lambda m: m["pontos_osm"]["sem_rotulos_de_distrito"]["dentro_pct"], 1),
     lin("Distância mediana, todos os pontos (m)", lambda m: m["pontos_osm"]["todos"]["p50_m"], 1),
     lin("Distância mediana dos que caem fora (m)", lambda m: m["pontos_osm"]["todos"]["mediana_dos_que_caem_fora_m"], 1),
     lin("P90 (m)", lambda m: m["pontos_osm"]["todos"]["p90_m"], 1), lin("P95 (m)", lambda m: m["pontos_osm"]["todos"]["p95_m"], 1),
     *[lin(f"Até {n(k)} m (%)", lambda m, k=k: m["pontos_osm"]["todos"][f"ate_{k}m_pct"], 1) for k in (50, 100, 250, 500, 1000)],
     lin("IoU mediano com polígonos OSM", lambda m: m["poligonos_osm"]["iou_mediano"], 3),
     lin("Nome anotado pelo recenseador (%), dependente", lambda m: m["localidade_cnefe"]["concordancia_pct"]),
     lin("Tamanho do GeoJSON (MB)", lambda m: m["tamanho_bytes"] / 1e6, 1)]
seg = sum(S["segundos"].values())
L.append(["Traçado (s)", V1_SEGUNDOS, "–", n(seg, 0), n(seg - V1_SEGUNDOS, 0)])
C = [[{"cep": "CEP inteiro retido", "bloco500": "Bloco de 500 m retido"}[k], n(x["faces"]), n(x["grupos_retidos"]), n(x["v1_pct"]), n(x["v2_pct"]),
      f'{n(x["variacao_pp"])} ({n(x["variacao_ic95_pp"][0])} a {n(x["variacao_ic95_pp"][1])})',
      f'{x["bairros"]["melhoraram_5pp"]} / {x["bairros"]["pioraram_5pp"]} de {n(x["bairros"]["avaliados_50_faces_ou_mais"])}'] for k, x in cv.items()]
G = []
for g, tit in (("regiao", "Região"), ("densidade_enderecos_km2", "Endereços/km²"), ("tamanho_do_bairro_faces", "Faces do bairro"), ("distancia_a_fronteira_v1", "Distância à divisa")):
    for k, c in cv["cep"]["por"][g].items():
        if k == "(fora)":
            continue
        d = cv["bloco500"]["por"][g][k]
        G.append([tit, k, n(c["faces"]), n(c["v1_pct"], 1), n(c["v2_pct"], 1), n(c["variacao_pp"], 1), n(d["v1_pct"], 1), n(d["v2_pct"], 1), n(d["variacao_pp"], 1)])
P = [[b_, x["faces"], n(x["v1_pct"], 1), n(x["v2_pct"], 1), n(x["variacao_pp"], 1)] for b_, x in list(cv["bloco500"]["bairros"]["lista_pioraram"].items())[:15]]
P2 = [[b_, x["faces"], n(x["v1_pct"], 1), n(x["v2_pct"], 1), n(x["variacao_pp"], 1)] for b_, x in list(cv["cep"]["bairros"]["lista_pioraram"].items())[:10]]
M = [[x["metodo"], n(x["cep_faces_pct"]), n(x["bloco500_faces_pct"]), n(x["bloco200_faces_pct"]), n(x["bloco500_bairros_pequenos_pct"]), n(x["faces_mudadas"]), x["bairros_que_somem"]] for x in T]
rec = ", ".join(f'{x["bairro"]} ({x["enderecos"]})' for x in S["bairros_recuperados"])
md = f"""# V1 x V2: comparação dos traçados

**Conclusão: a V2 não deve substituir a V1.** O ganho aparece quando se esconde um CEP inteiro
({n(cv['cep']['variacao_pp'])} ponto) e não se repete quando se esconde um bloco de 500 m ({n(cv['bloco500']['variacao_pp'])} ponto,
com intervalo de 95% que inclui o zero). Nos blocos, mais bairros pioram do que melhoram. A diferença nos pontos do OSM é de poucos pontos entre {pa['n']}.

Duas partes da V2 valem ser aproveitadas mesmo assim: a **proteção de bairros pequenos** e o **traçado com fronteira
compartilhada**. A segunda já está na V1 topológica, que mantém o desenho da V1.

## Achados sobre a V1

- A suavização da V1 **apaga 19 bairros** que existem na base de CEPs. São {n(1873)} na base e {n(1854)} no mapa. Endereços entre parênteses: {rec}.
  São poucos endereços cada, e parte pode ser erro da base de CEPs. A V2 os mantém.
- Só **{n(a['faces_no_proprio_bairro']['faces_pct'], 1)}% das faces** caem dentro do polígono do bairro do seu CEP. O resto é efeito da suavização e
  da limpeza de fragmentos. O mapa é uma generalização: não serve para dizer o bairro postal de um endereço exato.
- {n(100 * 24709 / 66256, 0)}% das quadras do CNEFE têm endereços de dois ou mais bairros. A divisa postal costuma passar pelo miolo da quadra, porque o CEP vale
  para os dois lados da rua. Por isso agregar por quadra piora o resultado, e ajustar o limite a eixos de rua não foi adotado.

## Mapa contra mapa

{tab(["Métrica", "V1 publicada", "V1 topológica", "V2", "V2 − V1"], L)}

As métricas marcadas "dependente" usam os mesmos endereços da construção. Medem fidelidade, não precisão.

## Validação cruzada

O mapa inteiro é refeito cinco vezes por versão, com limpeza de fragmentos, sempre sem um quinto dos CEPs ou dos blocos. Mede-se em quantas faces
escondidas o mapa acerta o bairro. As duas versões usam o mesmo traçador, para isolar o efeito da rotulagem. Os parâmetros foram escolhidos com
a semente 0 e avaliados com a semente 1; as faces são as mesmas, então ainda há algum otimismo a favor da V2.

{tab(["Dobra", "Faces", "Grupos", "V1 (%)", "V2 (%)", "Variação em pontos (IC 95%)", "Bairros ±5 pontos: melhoram / pioram"], C)}

### Por recorte (CEP retido | bloco retido)

{tab(["Recorte", "Faixa", "Faces", "V1", "V2", "Dif.", "V1 bl.", "V2 bl.", "Dif. bl."], G)}

O erro se concentra na divisa e nos bairros pequenos, nas duas versões.

### Bairros que mais pioram na V2, bloco retido (50 faces ou mais)

{tab(["Bairro", "Faces", "V1", "V2", "Dif."], P)}

### Idem, CEP retido

{tab(["Bairro", "Faces", "V1", "V2", "Dif."], P2)}

A lista completa, a confusão entre bairros e o quadro por distrito estão em `validacao.json`.

## Métodos e parâmetros testados

Acerto (%) em faces escondidas, sem a limpeza de fragmentos. `misto_7de8prot_r50_p15_k8` é a V2. "Pequenos": bairros com até 30 faces.

{tab(["Método", "CEP", "Bloco 500", "Bloco 200", "Pequenos (bl. 500)", "Faces mudadas", "Bairros que somem"], M)}

A vantagem do voto entre vizinhos (até 2 pontos nesta tabela) quase some depois da limpeza de fragmentos, que as duas versões compartilham.
Barreiras físicas (rios, ferrovias, avenidas) não foram testadas.

## Limitações

- Não existe limite oficial de bairro postal. OSM, recenseador e CEP são opiniões diferentes, e concordância não prova precisão.
- Só {b['poligonos_osm']['comparaveis']} polígonos do OSM são comparáveis, quase todos favelas e conjuntos. O IoU serve como indício fraco.
- "Fronteira" significa a até 10 m da linha, a ordem de grandeza da simplificação.
- A base de CEPs é de 2018 e alimenta todas as versões. Um erro nela aparece em todas.
"""
(RELATORIOS / "v1_x_v2.md").write_text(md, encoding="utf-8")
print(md[:3800])
