# Dicionário de dados

## `dados/derivados/atributos.json`

Objeto com o identificador do bairro como chave.

| Campo | Tipo | Descrição |
|---|---|---|
| `id` | texto | Identificador estável. Nunca é reaproveitado |
| `bairro`, `slug` | texto | Nome postal e versão para URL |
| `area_km2`, `perimetro_km` | número | Em EPSG:31983, na V1 topológica |
| `partes` | inteiro | Áreas contínuas |
| `distancia_partes_m` | inteiro | Distância da parte principal à mais distante, contando só partes com 5% ou mais da principal |
| `centroide`, `ponto` | [lon, lat] | Centroide (pode cair fora) e ponto de referência (sempre dentro) |
| `distritos` | [[nome, %]] | Distritos com relação significativa, do maior para o menor |
| `distritos_todos` | [[nome, %]] | Todos os interceptados. A soma pode ser menor que 100 na borda do município |
| `atravessa_distritos` | booleano | Mais de um distrito significativo |
| `subprefeitura`, `regiao` | texto | Do distrito predominante. Regiões: divisão em cinco do GeoSampa |
| `vizinhos` | [id] | Em ordem decrescente de fronteira comum |
| `enderecos` | inteiro | Endereços cujo CEP leva este nome. Não é população nem domicílios |
| `enderecos_no_poligono` | inteiro | Endereços dentro do contorno |
| `faces`, `ceps` | inteiro | Faces de quadra e CEPs distintos |
| `evidencia` | objeto | `classe`, `motivo` e `perimetro_pct` por classe |

## Outros

| Arquivo | Conteúdo |
|---|---|
| `dados/derivados/nomes_alternativos.json` | `nome`, `tipo` (popular, imobiliario, grafia, recenseador, absorvido), `bairros`, ponto, `fonte`, `nota` |
| `dados/nomes_alternativos_manuais.json` | Os nomes incluídos à mão, cada um com fonte |
| `dados/derivados/validacao_pontos.geojson` | `esperado`, `encontrado`, `dist_m`, `classe` (dentro, fronteira, perto, fora, sem_nome_postal), `origem` |
| `docs/data/bairros.topo.json` | Contornos em TopoJSON; o `id` é o número do identificador |
| `docs/data/bairros.json` | Atributos em colunas |
| `docs/data/ruas.json` | [rua, bairro, lon, lat, CEP]. Sem posição quando há menos de 10 endereços por CEP |
| `docs/data/cep/NNN.json` | CEPs pelos três primeiros dígitos |
| `docs/data/manifesto.json` | Totais da cidade, fontes, tamanhos e SHA-256 |
