# Bairros SP

Atlas dos **1.854 bairros postais** da cidade de São Paulo: um mapa para buscar, comparar e medir bairros, e os dados para reproduzir tudo. Os limites foram reconstruídos a partir de **5,6 milhões de endereços** do Censo 2022.

![Mapa com o Jardim Paulista selecionado](docs-tecnicos/sprint/capturas/depois/computador-bairro.jpg)

A capital não tem bairros com limite oficial. A Prefeitura define só as 32 subprefeituras e os 96 distritos (Lei 11.220/1992), e a Malha de Bairros 2022 do IBGE não inclui o município. Aqui, a divisão reconstruída é a dos Correios.

> **Os limites não são oficiais.** Eles generalizam a divisão postal. Para saber o bairro postal de um endereço exato, use o CEP: 86% das faces de quadra caem no bairro do próprio CEP, e o resto é ajuste do traçado.

## Abrir o mapa

```bash
python -m http.server 8000 -d docs
```

Depois, abra <http://localhost:8000>. Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia os dados. Para publicar, ative o GitHub Pages na pasta `docs/`; não há etapa de build nem chave de API.

| O que dá para fazer | Onde |
|---|---|
| Achar bairro, rua, CEP, distrito, estação, parque ou coordenada, com erro de digitação e abreviação | Busca (tecla `/`) |
| Saber que bairro é um ponto e se ele está em cima da divisa | Clique no mapa |
| Ver área, distritos, vizinhos, estações próximas e a evidência do limite | Explorar |
| Ligar metrô, corredores, ciclovias, parques, foto aérea e qualidade dos dados | Camadas |
| Comparar até cinco bairros com pesos seus | Comparar |
| Guardar lugares e imóveis, ver raios e custo mensal (tudo só no navegador) | Morar |
| Medir, somar bairros, abrir GeoJSON ou KML, exportar | Medir |
| Prédios e relevo | Botão 3D |

O link da barra de endereço guarda bairro, câmera, camadas, comparação e tema. Ele nunca leva lugares pessoais, imóveis nem a sua localização.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `dados/bairros_sp.geojson` | **V1, versão canônica.** 1.854 polígonos (WGS84) com `bairro`, `distrito`, `area_km2`, `enderecos` e `partes` |
| `dados/derivados/bairros_v1_topologia.geojson` | A mesma V1, sem lacunas nem sobreposições entre vizinhos. É o que o mapa mostra |
| `dados/derivados/atributos.json` | Distritos por percentual, subprefeitura, região, vizinhos e evidência de cada bairro |
| `dados/identificadores.csv` | Identificador estável de cada bairro (`b0780` = Jardim Paulista) |
| `dados/camadas/` | Camadas oficiais do GeoSampa, com `manifesto.json` |
| `dados/experimental/` | V2, em teste. **Não substitui a V1** |
| `kml/bairros_sp.kml` | V1 em KML, para o Google My Maps e o Google Earth |
| `dados_brutos/` | Entradas originais: CNEFE 2022 e CEPs de 2018, com `SHA256SUMS` |
| `docs/` | O site. `docs/data/` é gerado por `scripts/12_exportar_web.py` |

Campos: [dicionário de dados](docs-tecnicos/dicionario.md).

## No Google Maps

1. Abra o [Google My Maps](https://www.google.com/mymaps) e crie um mapa.
2. Na camada sem título, clique em **Importar** e envie `kml/bairros_sp.kml`.
3. Em **Estilo uniforme**, troque para **Estilo individual** se as cores não aparecerem.

O mapa fica salvo no Google Drive e abre no app Google Maps do celular, em **Você → Mapas**. No Google Earth web, use **Projetos → Abrir → Importar arquivo KML**.

## Método

1. **Endereços:** todos os endereços da capital no CNEFE 2022 com coordenada de qualidade 1 a 3 (`NV_GEO_COORD`).
2. **Bairro:** cada endereço recebe o bairro dos Correios do seu CEP. A base usada é a de CEPs de 2018 (Mendeley Data), e 99,5% dos endereços casaram.
3. **Faces de quadra:** os endereços são agrupados por face de quadra (setor + quadra + face), o que dá 244 mil faces. Cada face fica com o bairro da maioria dos seus endereços e é representada pela posição mediana deles.
4. **Suavização:** uma face com até 15 endereços cujo bairro difere de pelo menos 6 das 8 faces vizinhas passa a ter o bairro dos vizinhos.
5. **Traçado:** cada face recebe a área mais próxima dela (diagrama de Voronoi), recortada pelo limite do município. As áreas de mesmo bairro são então juntadas.
6. **Limpeza:** pedaços soltos de um bairro, menores que 25% do seu pedaço principal e que 0,3 km², passam para o vizinho com quem fazem a maior fronteira. No fim, 1.607 bairros ficam com um polígono único.

## Conferência

| Medida | Resultado | Base |
|---|---|---|
| Ponto do OpenStreetMap dentro do bairro de mesmo nome | 67,4% | 454 pontos com nome postal, de 577 |
| Idem, sem os rótulos de distrito | 73,2% | 365 pontos |
| Até 500 m do bairro de mesmo nome | 87,7% | 454 pontos |
| Faces de quadra acertadas quando o CEP delas é escondido do traçado | 70,2% | 244.290 faces |
| Idem, escondendo blocos inteiros de 500 m | 64,8% | 244.290 faces |

As duas primeiras medem concordância com outra fonte. As duas últimas medem o acerto em ruas e blocos escondidos do traçado. O erro se concentra a menos de 50 m da divisa e cresce com a distância até o dado mais próximo: no miolo dos blocos escondidos, a mais de 150 m da borda, o acerto cai para 55%. Detalhes em [validação](docs-tecnicos/validacao.md) e [V1 x V2](docs-tecnicos/relatorios/v1_x_v2.md).

## Limitações

- **Divisão postal:** nomes de mercado, como Chácara Klabin e Panamby, não são bairros postais. A busca os encontra e explica.
- **Bairros absorvidos:** 19 bairros postais com 1 a 48 endereços foram juntados aos vizinhos pela suavização da V1. A busca avisa quais são.
- **CEPs novos:** a base de CEPs é de 2018, e 0,5% dos endereços ficam sem bairro.
- **Áreas vazias:** em parques, represas, zonas industriais e na zona rural, a divisa é só interpolação. Veja a camada Evidência dos limites.
- **Partes distantes:** alguns nomes aparecem em áreas a vários quilômetros uma da outra. Podem ser homônimos ou erro na base de CEPs; a ficha avisa.
- **Borda da cidade:** a V1 foi recortada pelo OpenStreetMap e deixa cerca de 4 km² do limite oficial sem bairro (99,7% coberto).

## Como reproduzir

```bash
pip install -r requirements.txt
bash scripts/01_baixar_dados.sh              # remonta o zip do CNEFE e confere o SHA-256
python scripts/02_carregar_cnefe.py          # 02 a 05 geram a V1, idêntica byte a byte
python scripts/03_juntar_cep.py
python scripts/04_tracar_bairros.py
python scripts/05_limpar_fragmentos.py
```

O passo a passo completo, com execução parcial, testes e atualização das bases, está no [guia de desenvolvimento](docs-tecnicos/desenvolvimento.md). Para mexer só no mapa ou nos atributos, não é preciso processar os endereços.

## Fontes e licenças

- IBGE, [CNEFE – Censo Demográfico 2022](https://www.ibge.gov.br/estatisticas/sociais/populacao/38734-cadastro-nacional-de-enderecos-para-fins-estatisticos.html).
- Zimmermann, I. (2019). [Códigos de CEP do Brasil por UF, cidade, bairro e logradouro](https://data.mendeley.com/datasets/g97jb8fp57), Mendeley Data, v1, doi:10.17632/g97jb8fp57.1. Licença CC BY 4.0.
- © colaboradores do [OpenStreetMap](https://www.openstreetmap.org/copyright), licença ODbL.

- [GeoSampa](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa), Prefeitura de São Paulo. Licença CC BY-SA 4.0. Vale para `dados/camadas/`, `docs/data/limites.topo.json` e as camadas de transporte e meio ambiente.
- Mapa-base: [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, dados do OpenStreetMap. Relevo: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Bibliotecas em `docs/vendor/`: MapLibre GL JS (BSD-3) e Leaflet (BSD-2). Fonte Archivo (OFL 1.1).

Os demais dados em `dados/` usam limites do OpenStreetMap e por isso são distribuídos sob a **Open Database License (ODbL)**. O código em `scripts/` e `docs/` é distribuído sob a licença MIT.

## Documentação

[Metodologia](docs-tecnicos/metodologia.md) · [Validação](docs-tecnicos/validacao.md) · [Fontes](docs-tecnicos/fontes.md) · [Dicionário](docs-tecnicos/dicionario.md) · [Desenvolvimento](docs-tecnicos/desenvolvimento.md) · [Mudanças](CHANGELOG.md)
