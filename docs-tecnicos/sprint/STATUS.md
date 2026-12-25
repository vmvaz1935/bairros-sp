# Estado da sprint

- **Branch:** `sprint/evolucao-2026-12`
- **Commit inicial:** `dfe3290` (main)
- **Último commit:** ver `git log -1`
- **Etapa:** P0 e P1 concluídos. P2 concluído. P3: 3D, prédios e relevo prontos; isócronas, dados sociais e tiles próprios não iniciados.
- **Testes:** 105 aprovados (`pytest`, cerca de 4 minutos).
- **Pendências:** [BACKLOG.md](BACKLOG.md)

## Retomar

1. `git switch sprint/evolucao-2026-12`
2. `pip install -r requirements-dev.txt && playwright install chromium && pytest`
3. **Próxima ação:** abrir o mapa num celular de verdade. Depois, investigar os 115 nomes com partes distantes, em `docs-tecnicos/relatorios/atributos.json`.

Os dados intermediários (`faces.pkl`, `cnefe_cep.pkl`) não estão no repositório. Os scripts 01 a 04 os recriam em cerca de 4 minutos.
