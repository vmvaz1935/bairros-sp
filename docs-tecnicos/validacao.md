# Validação

Os Correios não publicam limites. Nenhuma medida aqui prova que uma divisa está certa.

| Medida | Independente da construção? | O que diz |
|---|---|---|
| Pontos do OpenStreetMap | Sim | Se o nome aparece no lugar esperado por outra fonte |
| Polígonos do OpenStreetMap (20 comparáveis) | Sim | Indício fraco: quase todos são comunidades pequenas |
| Validação cruzada, CEP inteiro escondido | Em parte: mesma base, ruas não vistas | Acerto em ruas sem dado |
| Validação cruzada, bloco de 500 m escondido | Em parte: mesma base, áreas não vistas | Acerto em áreas sem dado |
| Nome anotado pelo recenseador | Só o nome; a coordenada é a mesma | Concordância de nome |
| Faces dentro do próprio bairro (86%) | Não | Fidelidade ao dado de entrada |

Todos os números, com denominadores, recortes por região, densidade, tamanho e distância à divisa, estão em [v1_x_v2.md](relatorios/v1_x_v2.md) e [validacao.json](relatorios/validacao.json).

## Defeito corrigido

`06_conferir.py` compara cada ponto com a **primeira** ocorrência do nome. Como há nomes repetidos ("Jardim São Luís" aparece mais de uma vez), ele informa distâncias de até 41 km. Também mede em graus × 111.000. `scripts/validacao/pontos.py` considera todas as ocorrências e mede em UTM. O script antigo foi mantido como registro.

## Refazer

```bash
python scripts/experimental/tracar_v2.py  <pasta com faces.pkl>
python scripts/validacao/validar.py       <pasta com faces.pkl>
python scripts/validacao/incerteza.py     <pasta com faces.pkl>
python scripts/validacao/relatorio_v1_v2.py
```
