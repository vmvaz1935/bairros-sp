# Fontes

## Em uso

| Fonte | Autor | Referência | Licença | Uso | Limitações |
|---|---|---|---|---|---|
| [CNEFE 2022](https://www.ibge.gov.br/estatisticas/sociais/populacao/38734-cadastro-nacional-de-enderecos-para-fins-estatisticos.html) | IBGE | Censo 2022 | Dados abertos do IBGE, com citação | Endereços e coordenadas | Sem código de bairro para a capital |
| [CEPs do Brasil](https://data.mendeley.com/datasets/g97jb8fp57/1) | I. Zimmermann, a partir de cep.la | 2018 | CC BY 4.0 | Bairro de cada CEP, ruas da busca | Antiga; a origem anterior (cep.la) não documenta a coleta |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Colaboradores | Extração da V1 | ODbL | Recorte da V1, conferência, nomes populares | Distritos simplificados um a um |
| [GeoSampa](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa) (WFS e ortofoto) | Prefeitura de São Paulo | Baixado em 25/12/2026 | CC BY-SA 4.0 | Distritos, subprefeituras, transporte, parques, foto aérea | Ortofoto é de 2020 |
| [OpenFreeMap](https://openfreemap.org) | OpenFreeMap, OpenMapTiles | Semanal | Livre, com crédito | Ruas e prédios | Serviço gratuito, sem garantia de disponibilidade |
| [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Tilezen, AWS Open Data | – | Várias, com crédito | Relevo no 3D | Cerca de 30 m de resolução |

Camadas do GeoSampa: nomes no WFS, SHA-256 da origem e data em [`dados/camadas/manifesto.json`](../dados/camadas/manifesto.json).

**Licenças que não se misturam.** ODbL e CC BY-SA 4.0 não são compatíveis entre si para bases derivadas. Por isso as camadas do GeoSampa ficam em arquivos próprios. O cruzamento de bairro com distrito (`atributos.json`) usa as duas fontes: os créditos das duas precisam aparecer em qualquer reuso, e vale consultar um advogado antes de um uso comercial.

## Avaliadas e não adotadas

| Fonte | Por que não |
|---|---|
| [OpenCEP](https://opencep.com/) | Mais nova que 2018 e com licença MIT, mas não achei documentada a origem dos dados. É a melhor candidata se a procedência for esclarecida |
| [CEP Brasil 2026](https://www.kaggle.com/datasets/jurandifranca/cep-brasil-2026/data) (Kaggle) | Mistura bases de 2018 e 2023 com endereços da base de CNPJ |
| CARTO (mapa-base da versão antiga) | Passou a exigir chave e escreve "API KEY REQUIRED" sobre o mapa |
| Quadras viárias do GeoSampa | 37% das quadras têm mais de um bairro. Agregar por quadra piorou o acerto |
| Preços de imóveis, indicadores socioeconômicos | Nenhuma fonte aberta por bairro postal. O mapa não mostra o que não tem |
