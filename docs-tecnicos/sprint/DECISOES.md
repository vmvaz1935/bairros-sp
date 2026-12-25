# Decisões

| Decisão | Motivo |
|---|---|
| MapLibre local no lugar de Leaflet com CARTO | O CARTO passou a exigir chave. MapLibre dá tema escuro, rótulos próprios e 3D na mesma base |
| Leaflet só como reserva | Aparelhos sem WebGL. Custa nada a quem não usa: carrega sob demanda |
| Sem framework e sem build | 13 módulos ES bastam e o GitHub Pages serve direto |
| V1 intacta; mapa usa a V1 topológica | Mesmo desenho, sem lacunas. A canônica continua com o mesmo SHA-256 |
| **V2 não substitui a V1** | +0,52 ponto com CEP escondido, −0,28 com bloco escondido (intervalo inclui zero). Mais bairros pioram do que melhoram no segundo teste |
| Não ajustar divisas a ruas nem a quadras | 37% das quadras têm mais de um bairro: o CEP vale para os dois lados da rua |
| Não separar nomes com partes distantes | Falta evidência para dizer se são homônimos ou erro de CEP. A ficha avisa |
| Não adotar base de CEP mais nova | As candidatas não documentam a origem |
| TopoJSON em vez de PMTiles | 294 KB comprimidos para a cidade toda. Tiles não compensam nesse tamanho |
| Sem Web Worker nem RBush | Grade própria resolve a consulta por ponto; o MapLibre já usa worker para desenhar |
| GeoSampa em arquivos separados | CC BY-SA e ODbL não se combinam numa base só |
| Link sem câmera quando a vista vem de um lugar privado | A posição da câmera revelava a localização do aparelho |
| Sem rota, isócrona, preço ou indicador social | Nenhuma fonte aberta e adequada sem servidor. Melhor ausente do que inventado |
