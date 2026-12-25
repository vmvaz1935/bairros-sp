# Metodologia

## Reconstrução (V1)

Os seis passos estão no [README](../README.md#método). Parâmetros, no código:

| Parâmetro | Valor | Onde |
|---|---|---|
| Qualidade de coordenada aceita (`NV_GEO_COORD`) | 1 a 3 | `04_tracar_bairros.py` |
| Suavização: endereços por face / vizinhos divergentes | até 15 / 6 de 8, duas rodadas | `04` |
| Fragmentos reatribuídos | menos de 0,05 km² (04); menos de 25% da parte principal e de 0,3 km² (05) | `04`, `05` |
| Simplificação | 0,00005° e 0,00004°, bairro a bairro | `04`, `05` |
| Semente do deslocamento de pontos repetidos | 0 | `04` |

A execução completa reproduz `dados/bairros_sp.geojson` byte a byte (SHA-256 `b0d06126…`).

## Correção topológica

Simplificar cada bairro isolado fez vizinhos deixarem de dividir a mesma linha: a V1 tem 6.777 lacunas e 4.879 pares sobrepostos, quase todos com poucos metros de largura. `08_corrigir_topologia.py` reencaixa as fronteiras em conjunto (`shapely.coverage_clean`), sem mudar rótulo de nenhuma face.

- **Encaixe:** 0,5 m, o tamanho do buffer usado na V1.
- **Lacuna máxima:** 40 m. As mais largas chegam a 33 m e vêm dos distritos do OSM, também simplificados um a um. A capital não tem enclaves, então toda lacuna interna é erro.
- **Efeito:** 1,76 km² mudam de lado, somados os dois lados. A mudança mediana de área é 0,09% por bairro; em 108 bairros passa de 1%, e a maior é 10,3%, num bairro de 532 m².
- **Hausdorff:** mediana de 4 m. O máximo (1,8 km) é uma lacuna muito fina e comprida que passou inteira para um vizinho.

## Simplificação para o site

`coverage_simplify` de 3 m, seguida de TopoJSON com grade de 100 mil passos (cerca de 0,5 m). [Comparação completa](relatorios/simplificacao.json):

| Modo | Tolerância | Lacunas | Sobreposições |
|---|---|---|---|
| Conjunta | 3 m | 0 | 0 |
| Individual | 3 m | 501 | 235 |
| Individual | 5 m | 770 | 335 |

## Atributos

- **Medidas** em SIRGAS 2000 / UTM 23S (EPSG:31983), no Python e no navegador. As duas projeções diferem menos de 1 cm.
- **Distritos** vêm do GeoSampa. Uma relação só conta como significativa a partir de 5% da área do bairro e 1 ha; abaixo disso é diferença de desenho entre fontes. Todos os percentuais ficam em `distritos_todos`. Em 18 bairros o distrito predominante mudou em relação à V1, porque a V1 calculou antes de mover fragmentos ou usou o limite do OSM.
- **Subprefeitura e região** são as do distrito predominante.
- **Vizinhos** dividem pelo menos 5 m de fronteira. Encostar só num canto não conta.
- **Ponto de referência** é o centro do maior círculo que cabe na maior parte do bairro. O centroide pode cair fora.
- **Endereços:** `enderecos` conta pelo CEP; `enderecos_no_poligono` conta o que cai dentro do contorno. A densidade usa o segundo.

## Evidência dos limites

`scripts/validacao/incerteza.py` classifica uma grade de 250 m pela distância à face mais próxima, densidade de faces, concordância entre vizinhas e estabilidade entre V1 e V2. As regras e os cortes estão no próprio arquivo e em [incerteza.json](relatorios/incerteza.json). É uma regra de leitura, **não uma probabilidade**.

## Termos

| Termo | O que é aqui |
|---|---|
| Bairro postal | Nome de bairro que os Correios dão ao CEP |
| Parte (componente) | Cada área contínua de um bairro |
| Distrito, subprefeitura | Unidades oficiais da Prefeitura |
| Nome popular | Nome do OpenStreetMap ou de uso corrente, sem polígono |
| Nome imobiliário | Nome de mercado, sem polígono |
| Nome anotado no Censo | Localidade escrita pelo recenseador (500 endereços ou mais, 75% deles num raio de 1,5 km) |
