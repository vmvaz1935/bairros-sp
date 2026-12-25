# Pendências

| Prioridade | Item | Observação |
|---|---|---|
| Alta | Testar em iPhone e Android reais | Só foi testado Chromium emulado. Safari e Firefox não foram testados |
| Alta | Investigar os 115 nomes com partes a mais de 1 km | Lista em `relatorios/atributos.json`. Pode ser CEP trocado na base de 2018 |
| Média | Recortar a V1 pelo limite oficial do GeoSampa | Hoje faltam 4 km² e sobram 5,6 km². Muda a geometria, então pede versão nova |
| Média | Trazer de volta os 19 bairros absorvidos | A V2 já mostra como: proteger bairros com poucas faces |
| Média | Base de CEP nova com origem documentada | Ver `fontes.md` |
| Média | Validação cruzada com faixa de separação entre blocos | O acerto atual é otimista para áreas vazias |
| Baixa | Testar rios, ferrovias e rodovias como evidência auxiliar | Não foi feito na V2 |
| Baixa | Polígonos do OSM mais completos para calcular IoU | Só 20 são comparáveis |
| Baixa | Roteamento e isócronas | Precisa de servidor ou serviço externo |
| Baixa | Dados sociais do Censo por setor | Exige agregação e cuidado com a interpretação |
| Baixa | Revisão jurídica das licenças do cruzamento ODbL e CC BY-SA | Antes de uso comercial |
