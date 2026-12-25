# Métricas

Medidas nesta sprint. Fontes: `../relatorios/*.json`.

## Dados

| Indicador | V1 publicada | V1 no mapa novo |
|---|---|---|
| Bairros / distritos | 1.854 / 96 | 1.854 / 96 |
| Geometrias inválidas | 0 | 0 |
| Áreas contínuas | 2.229 | 2.233 |
| Pares sobrepostos | 4.879 (0,787 km²) | 0 |
| Lacunas internas | 6.777 (1,674 km²) | 0 |
| Cobertura do limite oficial | 99,67% | 99,74% |
| Pontos do OSM dentro / até 500 m | 67,4% / 87,7% | 67,4% / 87,7% |
| P95 da distância | 2.157 m | 2.157 m |
| Mediana dos que caem fora | 239 m | 239 m |

## Mapa

Chromium sem GPU, 2 núcleos, mediana de 5 execuções (3 na rede lenta).

| Indicador | Original | Novo |
|---|---|---|
| Transferido na abertura | 2.361 KB | 1.013 KB |
| Requisições no celular | 18 | 28 |
| Pronto, rede local, celular | 0,55 s | 0,45 s |
| Pronto, rede de 1,6 Mbps, celular | 12,5 s | 5,3 s |
| Memória JS, celular | 35 MB | 40 MB |
| Busca por "jardim" | 9,9 ms em 1.950 nomes | 9,8 ms em 56 mil nomes e ruas |
| Testes automatizados | 0 | 105 |

Tempo de seleção e fluidez de zoom não foram medidos: sem GPU, o número não representaria um aparelho real.
