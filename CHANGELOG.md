# Mudanças

## Não publicado (branch `sprint/evolucao-2026-12`)

**Mapa**
- Refeito em MapLibre, com tudo servido da própria pasta. O mapa-base antigo (CARTO) passou a exigir chave.
- Busca por rua, CEP, estação, parque, nome popular e coordenada, com tolerância a erro.
- Ficha com distritos por percentual, vizinhos, estações, evidência do limite e exportação.
- Comparação, raios, lugares e imóveis no navegador, medição, foto aérea, tema escuro e 3D.
- Links que guardam a visualização, botão voltar, uso em celular e mapa reserva sem WebGL.

**Dados**
- Cobertura sem lacunas nem sobreposições, derivada da V1. A V1 não foi alterada.
- Identificadores estáveis, distritos por percentual, subprefeituras e vizinhos.
- Camadas oficiais do GeoSampa.
- V2 experimental, validação cruzada e mapa de evidência.

**Correções**
- O botão de validação quebrava (`valLayer.getBounds is not a function`).
- Falha numa camada opcional impedia o mapa de abrir.
- A conferência usava a primeira ocorrência de nomes repetidos.
- O distrito predominante de 18 bairros estava desatualizado ou vinha de limite simplificado.
