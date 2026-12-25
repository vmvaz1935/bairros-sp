# Desenvolvimento

## Rodar o mapa

```bash
python -m http.server 8000 -d docs     # http://localhost:8000
```

Sem build: `docs/js/` são módulos ES lidos direto pelo navegador. `?simples` força o mapa reserva, sem WebGL.

| Módulo | Papel |
|---|---|
| `app.js` | Estado, eventos e ações |
| `mapa.js`, `mapa-simples.js` | MapLibre e o reserva em Leaflet, com a mesma API |
| `estilo.js`, `camadas.js` | Cartografia e catálogo de camadas |
| `vistas.js`, `ui.js` | HTML do painel e peças de interface |
| `busca.js`, `geo.js`, `estado.js`, `exportar.js`, `dados.js`, `guardados.js` | Lógica pura, sem tela |

## Testes

```bash
pip install -r requirements-dev.txt && playwright install chromium
pytest                    # tudo, cerca de 3 minutos
pytest -m "not e2e"       # só dados e geometria, poucos segundos
python scripts/benchmarks/medir_mapa.py             # desempenho
python scripts/benchmarks/medir_mapa.py --capturas  # imagens
```

Os testes geométricos usam formas sintéticas e não precisam dos endereços.

## Refazer os dados

**Parcial, sem os endereços:**

```bash
python scripts/08_corrigir_topologia.py          # V1 -> cobertura válida
python scripts/09_baixar_camadas_publicas.py     # GeoSampa; aceita nomes de camadas
python scripts/10_calcular_atributos.py          # distritos, vizinhos, identificadores
python scripts/12_exportar_web.py                # docs/data/
```

**Completa:** rode 01 a 05, depois 08 e 09, e então, com a pasta que tem `faces.pkl` e `cnefe_cep.pkl`:

```bash
export TRABALHO=.
python scripts/experimental/tracar_v2.py $TRABALHO
python scripts/validacao/validar.py $TRABALHO
python scripts/validacao/incerteza.py $TRABALHO
python scripts/validacao/relatorio_v1_v2.py
python scripts/10_calcular_atributos.py          # com TRABALHO, refaz também os nomes do Censo
python scripts/11_indice_ruas_ceps.py
python scripts/12_exportar_web.py
pytest
```

O script 05 grava em `dados/bairros_sp.geojson`. Para experimentar sem tocar na versão canônica, rode numa cópia da pasta. Precisa de cerca de 4 GB de RAM.

## Atualizar uma base

- **CEPs:** troque `dados_brutos/cep_sp.csv` e `SHA256SUMS`, refaça tudo e compare com `relatorio_v1_v2.py`. Bairros novos ganham identificadores no fim de `identificadores.csv`; os antigos não mudam.
- **GeoSampa:** rode 09, 10 e 12.
- **MapLibre ou Leaflet:** copie os arquivos do pacote npm para `docs/vendor/` e rode `pytest`.

## Publicar

GitHub Pages, branch `main`, pasta `/docs`. Os caminhos são relativos e funcionam em subdiretório. O navegador precisa receber `.mjs` como JavaScript; o GitHub Pages já faz isso.
