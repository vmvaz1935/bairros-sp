# Relatório final

## Resumo

**Antes:** mapa num arquivo só, com o fundo tomado por "API KEY REQUIRED", modo de validação quebrado, dados lidos da `main` remota e nenhuma verificação automática.

**Agora:** atlas completo em computador e celular, dados topologicamente corretos, validação reproduzível e 105 testes.

### O que foi corrigido

| Problema | Comprovado por |
|---|---|
| Mapa-base exigindo chave | Captura em `capturas/antes/` |
| `valLayer.getBounds is not a function` | Erro no console ao clicar em validação |
| Uma camada fora do ar derrubava tudo (`Promise.all`) | Leitura do código; agora há teste |
| Painel de camadas cobrindo a ficha no celular | Captura |
| 6.777 lacunas e 4.879 sobreposições entre vizinhos | Cálculo |
| Distrito predominante de 18 bairros | Recálculo com limite oficial |
| Conferência usando a primeira ocorrência do nome (até 41 km de erro) | Saída do script 06 |

### Achados que mudam a leitura dos dados

1. **Só 86% das faces caem no bairro do próprio CEP.** O mapa generaliza e não serve para afirmar o bairro postal de um endereço exato.
2. **A V1 absorveu 19 bairros** com 1 a 48 endereços.
3. **A divisa postal corta quadras.** Ajustá-la a ruas pioraria o resultado.
4. **115 nomes têm partes a mais de 1 km** uma da outra, até 54 km.
5. **A V2 não venceu.** Fica como experimento.

## V1 x V2

| Métrica | V1 (mapa) | V2 | Variação |
|---|---|---|---|
| Cobertura territorial | 99,74% | 99,996% | +0,26 |
| Geometrias válidas | 100% | 100% | 0 |
| Concordância espacial (OSM) | 67,4% | 67,9% | +0,5 |
| Acerto com CEP escondido | 70,2% | 70,7% | +0,5 |
| Acerto com bloco escondido | 64,8% | 64,5% | −0,3 |
| Mediana dos que caem fora | 239 m | 238 m | −1 m |
| P95 | 2.157 m | 1.996 m | −161 m |
| Áreas contínuas | 2.233 | 2.224 | −9 |
| Área sobreposta | 0 | 0 | 0 |
| Área descoberta | 4,00 km² | 0,06 km² | −3,94 |
| Tamanho do GeoJSON | 3,9 MB | 7,6 MB | +3,7 |
| Tempo de traçado | 214 s | 68 s | −146 s |

Por região e por bairro: [`v1_x_v2.md`](../relatorios/v1_x_v2.md). Antes e depois do mapa: [`METRICAS.md`](METRICAS.md).

## Revisão independente

Um revisor separado recalculou os números principais com código próprio; todos conferiram. Ele achou 4 defeitos graves e 9 médios, entre eles o link que revelava a localização pela posição da câmera. Os 13 foram corrigidos, e os principais ganharam teste de regressão. A validação cruzada foi conferida por leitura e pelos resultados gravados, sem refazer os traçados.

## Não foi feito

- Rota a pé, tempo de deslocamento e isócrona: exigem servidor.
- Preços e indicadores sociais: sem fonte aberta por bairro postal.
- Barreiras físicas na V2, PMTiles e vector tiles próprios.
- Teste em aparelho físico, Safari, Firefox e leitor de tela real.

## Entrega

- **Branch:** `sprint/evolucao-2026-12`, a partir de `dfe3290`. Sem push, merge ou deploy.
- **Rodar, testar e publicar:** [`desenvolvimento.md`](../desenvolvimento.md). **Licenças:** [`fontes.md`](../fontes.md). **Pendências:** [`BACKLOG.md`](BACKLOG.md).
- **Dependências novas:** MapLibre GL JS 6.23.1, Leaflet 1.9.4 e a fonte Archivo, todos na pasta. No Python, `shapely` passou a exigir 2.2.
- **Capturas:** `capturas/antes/` e `capturas/depois/`.

## Demonstração em cinco minutos

1. `python -m http.server 8000 -d docs` e abra <http://localhost:8000>.
2. Digite **jd paulista** e Enter. Na ficha, veja os dois distritos, as estações e a evidência do limite. Toque em **Comparar**.
3. Faça o mesmo com **Cerqueira César** e **Paraíso**. Abra **Comparar** e mexa nos pesos.
4. Clique em cima de uma divisa: a ficha mostra os dois bairros possíveis.
5. Em **Camadas**, ligue **Metrô e trem** e **Estações**, depois **Evidência dos limites**. Troque a base para **Foto aérea 2020**.
6. Em **Morar**, adicione um lugar e toque no ícone de raio. Cadastre um imóvel deixando o IPTU em branco.
7. Busque **Jardins**, **Panamby** e **Rua Haddock Lobo**.
8. Com um bairro aberto, toque em **3D**.
9. Copie o endereço da página e abra em outra aba.
