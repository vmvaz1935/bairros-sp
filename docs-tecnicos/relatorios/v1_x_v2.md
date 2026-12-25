# V1 x V2: comparação dos traçados

**Conclusão: a V2 não deve substituir a V1.** O ganho aparece quando se esconde um CEP inteiro
(0,52 ponto) e não se repete quando se esconde um bloco de 500 m (-0,28 ponto,
com intervalo de 95% que inclui o zero). Nos blocos, mais bairros pioram do que melhoram. A diferença nos pontos do OSM é de poucos pontos entre 454.

Duas partes da V2 valem ser aproveitadas mesmo assim: a **proteção de bairros pequenos** e o **traçado com fronteira
compartilhada**. A segunda já está na V1 topológica, que mantém o desenho da V1.

## Achados sobre a V1

- A suavização da V1 **apaga 19 bairros** que existem na base de CEPs. São 1.873 na base e 1.854 no mapa. Endereços entre parênteses: Chácara Pouso Alegre (21), Chácara São Luís (14), Conjunto dos Bancários (6), Itupu (10), Jardim Alva (13), Jardim Assunção (27), Jardim Cupecê (3), Jardim Heliomar (23), Jardim Ormendina (14), Jardim Santa Filomena (15), Vila Augusto (48), Vila Eliete (22), Vila Elisio (7), Vila Germaine (18), Vila Malvina (28), Vila Morro Grande (22), Vila Nogueira (25), Vila Stela (1), Vila Vanda (20).
  São poucos endereços cada, e parte pode ser erro da base de CEPs. A V2 os mantém.
- Só **86,1% das faces** caem dentro do polígono do bairro do seu CEP. O resto é efeito da suavização e
  da limpeza de fragmentos. O mapa é uma generalização: não serve para dizer o bairro postal de um endereço exato.
- 37% das quadras do CNEFE têm endereços de dois ou mais bairros. A divisa postal costuma passar pelo miolo da quadra, porque o CEP vale
  para os dois lados da rua. Por isso agregar por quadra piora o resultado, e ajustar o limite a eixos de rua não foi adotado.

## Mapa contra mapa

| Métrica | V1 publicada | V1 topológica | V2 | V2 − V1 |
|---|---|---|---|---|
| Bairros representados | 1.854 | 1.854 | 1.873 | +19 |
| Geometrias inválidas | 0 | 0 | 0 | 0 |
| Cobertura do limite oficial (%) | 99,674 | 99,737 | 99,996 | +0,322 |
| Área sobreposta (km²) | 0,787 | 0,000 | 0,000 | -0,787 |
| Área descoberta (km²) | 4,960 | 4,000 | 0,062 | -4,899 |
| Lacunas internas | 6.777 | 0 | 1 | -6.776 |
| Componentes (fragmentação) | 2.229 | 2.233 | 2.224 | -5 |
| Bairros em mais de uma parte | 247 | 252 | 230 | -17 |
| Faces dentro do próprio bairro (%), dependente | 86,06 | 86,08 | 87,18 | +1,12 |
| Pontos OSM comparáveis | 454 | 454 | 455 | +1 |
| Pontos OSM dentro do bairro de mesmo nome (%) | 67,4 | 67,4 | 67,9 | +0,5 |
| Idem, sem rótulos de distrito (%) | 73,2 | 73,2 | 73,5 | +0,3 |
| Distância mediana, todos os pontos (m) | 0,0 | 0,0 | 0,0 | 0,0 |
| Distância mediana dos que caem fora (m) | 239,4 | 239,4 | 237,6 | -1,8 |
| P90 (m) | 686,3 | 686,3 | 734,3 | +48,0 |
| P95 (m) | 2.156,9 | 2.157,2 | 1.996,3 | -160,6 |
| Até 50 m (%) | 74,4 | 74,4 | 75,4 | +1,0 |
| Até 100 m (%) | 78,2 | 78,2 | 78,5 | +0,3 |
| Até 250 m (%) | 83,9 | 83,9 | 84,4 | +0,5 |
| Até 500 m (%) | 87,7 | 87,7 | 88,1 | +0,4 |
| Até 1.000 m (%) | 91,0 | 91,0 | 91,0 | 0,0 |
| IoU mediano com polígonos OSM | 0,288 | 0,288 | 0,356 | +0,068 |
| Nome anotado pelo recenseador (%), dependente | 64,64 | 64,65 | 64,77 | +0,13 |
| Tamanho do GeoJSON (MB) | 6,1 | 3,9 | 7,6 | +1,5 |
| Traçado (s) | 214 | – | 68 | -146 |

As métricas marcadas "dependente" usam os mesmos endereços da construção. Medem fidelidade, não precisão.

## Validação cruzada

O mapa inteiro é refeito cinco vezes por versão, com limpeza de fragmentos, sempre sem um quinto dos CEPs ou dos blocos. Mede-se em quantas faces
escondidas o mapa acerta o bairro. As duas versões usam o mesmo traçador, para isolar o efeito da rotulagem. Os parâmetros foram escolhidos com
a semente 0 e avaliados com a semente 1; as faces são as mesmas, então ainda há algum otimismo a favor da V2.

| Dobra | Faces | Grupos | V1 (%) | V2 (%) | Variação em pontos (IC 95%) | Bairros ±5 pontos: melhoram / pioram |
|---|---|---|---|---|---|---|
| CEP inteiro retido | 244.290 | 46.650 | 70,17 | 70,69 | 0,52 (0,36 a 0,69) | 127 / 69 de 1.174 |
| Bloco de 500 m retido | 244.290 | 4.736 | 64,76 | 64,48 | -0,28 (-0,58 a 0,02) | 205 / 216 de 1.174 |

### Por recorte (CEP retido | bloco retido)

| Recorte | Faixa | Faces | V1 | V2 | Dif. | V1 bl. | V2 bl. | Dif. bl. |
|---|---|---|---|---|---|---|---|---|
| Região | Centro | 5.708 | 77,1 | 77,1 | 0,0 | 72,2 | 72,5 | 0,2 |
| Região | Leste | 86.821 | 71,3 | 72,0 | 0,7 | 65,6 | 65,5 | -0,2 |
| Região | Norte | 47.909 | 70,6 | 70,9 | 0,2 | 63,4 | 63,0 | -0,3 |
| Região | Oeste | 23.115 | 72,6 | 73,7 | 1,1 | 66,4 | 66,4 | -0,0 |
| Região | Sul | 80.612 | 67,6 | 68,0 | 0,4 | 63,8 | 63,3 | -0,5 |
| Endereços/km² | a. até 1 mil | 10.916 | 61,4 | 61,0 | -0,4 | 65,2 | 66,5 | 1,3 |
| Endereços/km² | b. 1 a 4 mil | 42.673 | 71,3 | 72,0 | 0,6 | 66,8 | 65,7 | -1,1 |
| Endereços/km² | c. 4 a 8 mil | 132.651 | 71,1 | 71,8 | 0,7 | 64,6 | 64,5 | -0,1 |
| Endereços/km² | d. mais de 8 mil | 58.050 | 68,8 | 69,0 | 0,2 | 63,5 | 63,2 | -0,3 |
| Faces do bairro | a. até 30 | 6.652 | 35,9 | 36,1 | 0,3 | 25,4 | 24,4 | -1,0 |
| Faces do bairro | b. 31 a 100 | 39.024 | 59,9 | 61,0 | 1,1 | 51,4 | 51,2 | -0,2 |
| Faces do bairro | c. 101 a 300 | 97.555 | 70,0 | 70,5 | 0,5 | 64,9 | 64,7 | -0,2 |
| Faces do bairro | d. mais de 300 | 101.059 | 76,6 | 76,9 | 0,3 | 72,3 | 72,0 | -0,3 |
| Distância à divisa | a. até 25 m | 22.501 | 20,8 | 24,4 | 3,7 | 36,1 | 36,0 | -0,1 |
| Distância à divisa | b. 25 a 50 m | 51.302 | 49,2 | 49,4 | 0,2 | 44,7 | 44,4 | -0,2 |
| Distância à divisa | c. 50 a 100 m | 58.151 | 74,1 | 74,8 | 0,7 | 59,5 | 59,4 | -0,1 |
| Distância à divisa | d. 100 a 200 m | 64.845 | 85,4 | 85,5 | 0,1 | 76,5 | 76,1 | -0,4 |
| Distância à divisa | e. mais de 200 m | 47.491 | 90,7 | 90,4 | -0,3 | 90,4 | 90,0 | -0,5 |

O erro se concentra na divisa e nos bairros pequenos, nas duas versões.

### Bairros que mais pioram na V2, bloco retido (50 faces ou mais)

| Bairro | Faces | V1 | V2 | Dif. |
|---|---|---|---|---|
| Jardim Maracanã | 100 | 52,0 | 11,0 | -41,0 |
| Vila Santos | 57 | 56,1 | 19,3 | -36,8 |
| Vila Divina Pastora | 85 | 36,5 | 3,5 | -32,9 |
| Parque Alves de Lima | 70 | 77,1 | 44,3 | -32,9 |
| Jardim Capelinha | 78 | 37,2 | 9,0 | -28,2 |
| Estância Jaraguá | 71 | 40,9 | 14,1 | -26,8 |
| Vila Fachini | 200 | 72,0 | 45,5 | -26,5 |
| Vila Represa | 59 | 67,8 | 44,1 | -23,7 |
| Jardim Toca | 55 | 94,5 | 70,9 | -23,6 |
| Vila Nova Jaguaré | 125 | 46,4 | 23,2 | -23,2 |
| Jardim Sydney | 206 | 67,5 | 45,6 | -21,8 |
| Jardim Julieta | 79 | 35,4 | 13,9 | -21,5 |
| Capela do Socorro | 84 | 53,6 | 32,1 | -21,4 |
| Vila Centenário | 52 | 51,9 | 30,8 | -21,1 |
| Vila Danubio Azul | 63 | 20,6 | 0,0 | -20,6 |

### Idem, CEP retido

| Bairro | Faces | V1 | V2 | Dif. |
|---|---|---|---|---|
| Jardim Jaraguá | 165 | 78,2 | 52,1 | -26,1 |
| Jardim Itapema | 65 | 84,6 | 67,7 | -16,9 |
| Parque Artur Alvim | 99 | 58,6 | 44,4 | -14,1 |
| Parque Lagoa Rica | 82 | 58,5 | 45,1 | -13,4 |
| Jardim das Pedras | 75 | 52,0 | 38,7 | -13,3 |
| Parque Santo Amaro | 62 | 32,3 | 19,4 | -12,9 |
| Chácara Cruzeiro do Sul | 76 | 72,4 | 60,5 | -11,8 |
| Parque Ipê | 271 | 62,0 | 50,5 | -11,4 |
| Vila Hortência | 70 | 64,3 | 52,9 | -11,4 |
| Jardim Thomaz | 54 | 66,7 | 55,6 | -11,1 |

A lista completa, a confusão entre bairros e o quadro por distrito estão em `validacao.json`.

## Métodos e parâmetros testados

Acerto (%) em faces escondidas, sem a limpeza de fragmentos. `misto_7de8prot_r50_p15_k8` é a V2. "Pequenos": bairros com até 30 faces.

| Método | CEP | Bloco 500 | Bloco 200 | Pequenos (bl. 500) | Faces mudadas | Bairros que somem |
|---|---|---|---|---|---|---|
| voronoi_cru | 67,27 | 64,75 | 73,49 | 27,41 | 0 | 0 |
| v1 | 68,50 | 64,39 | 73,38 | 24,76 | 9.241 | 19 |
| v1_protegida5 | 68,47 | 64,41 | 73,38 | 26,07 | 9.126 | 2 |
| v1_max5end | 67,98 | 64,52 | 73,43 | 26,11 | 4.322 | 4 |
| v1_7de8 | 68,09 | 64,77 | 73,59 | 25,99 | 4.105 | 13 |
| v1_5de8 | 68,56 | 63,60 | 72,47 | 23,03 | 16.796 | 31 |
| quadra | 66,27 | 62,99 | 70,57 | 23,51 | 43.171 | 94 |
| knn4 | 69,14 | 65,23 | 73,84 | 24,28 | 0 | 0 |
| knn6 | 70,12 | 65,47 | 74,50 | 22,01 | 0 | 0 |
| knn8 | 70,61 | 65,34 | 74,66 | 20,44 | 0 | 0 |
| knn12 | 71,19 | 65,12 | 74,83 | 18,42 | 0 | 0 |
| knn16 | 71,44 | 64,78 | 74,78 | 17,08 | 0 | 0 |
| knn8_raio50 | 70,34 | 65,92 | 75,03 | 24,04 | 0 | 0 |
| knn8_n0.25 | 70,76 | 65,26 | 74,56 | 20,35 | 0 | 0 |
| knn8_n0.5 | 70,34 | 64,79 | 74,04 | 20,32 | 0 | 0 |
| potts_b0.5 | 68,13 | 64,66 | 73,44 | 26,61 | 5.517 | 0 |
| potts_b1.0 | 68,85 | 64,03 | 72,91 | 25,17 | 15.251 | 6 |
| potts_b2.0 | 69,05 | 62,82 | 71,44 | 24,31 | 27.532 | 31 |
| misto_cru_r30_p15_k8 | 69,64 | 65,92 | 74,96 | 25,57 | 0 | 0 |
| misto_cru_r50_p0_k8 | 70,34 | 65,92 | 75,03 | 24,04 | 0 | 0 |
| misto_cru_r50_p10_k8 | 70,24 | 65,93 | 75,06 | 24,10 | 0 | 0 |
| misto_cru_r50_p15_k8 | 70,19 | 65,94 | 75,09 | 24,14 | 0 | 0 |
| misto_cru_r50_p20_k8 | 70,11 | 65,97 | 75,13 | 24,23 | 0 | 0 |
| misto_cru_r50_p15_k12 | 70,75 | 66,10 | 75,37 | 23,33 | 0 | 0 |
| misto_cru_r80_p15_k8 | 70,44 | 65,74 | 74,94 | 23,11 | 0 | 0 |
| misto_7de8prot_r30_p15_k8 | 69,92 | 65,65 | 74,74 | 25,11 | 4.052 | 1 |
| misto_7de8prot_r50_p0_k8 | 70,42 | 65,61 | 74,79 | 23,65 | 4.052 | 1 |
| misto_7de8prot_r50_p10_k8 | 70,36 | 65,61 | 74,81 | 23,71 | 4.052 | 1 |
| misto_7de8prot_r50_p15_k8 | 70,33 | 65,62 | 74,84 | 23,75 | 4.052 | 1 |
| misto_7de8prot_r50_p20_k8 | 70,28 | 65,64 | 74,87 | 23,81 | 4.052 | 1 |
| misto_7de8prot_r50_p15_k12 | 70,83 | 65,73 | 75,06 | 23,03 | 4.052 | 1 |
| misto_7de8prot_r80_p15_k8 | 70,53 | 65,45 | 74,69 | 22,84 | 4.052 | 1 |

A vantagem do voto entre vizinhos (até 2 pontos nesta tabela) quase some depois da limpeza de fragmentos, que as duas versões compartilham.
Barreiras físicas (rios, ferrovias, avenidas) não foram testadas.

## Limitações

- Não existe limite oficial de bairro postal. OSM, recenseador e CEP são opiniões diferentes, e concordância não prova precisão.
- Só 20 polígonos do OSM são comparáveis, quase todos favelas e conjuntos. O IoU serve como indício fraco.
- "Fronteira" significa a até 10 m da linha, a ordem de grandeza da simplificação.
- A base de CEPs é de 2018 e alimenta todas as versões. Um erro nela aparece em todas.
