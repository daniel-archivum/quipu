# Arquitetura

Como o sistema **é**, verificado contra o código. Planos moram em issues; decisões em
`decisions/`.

## Como esta pasta se mantém atual

1. Todo documento está em `architecture/_meta/map.yaml` com o código que ele descreve.
2. Em todo pull request, o check **Docs** lista os documentos cujo código mudou. Cada um é
   atualizado no mesmo PR, ou mantido de propósito com uma linha na descrição do PR:
   `docs-unchanged: <documento> — <motivo>`. Sem uma das duas, o merge fica bloqueado.
3. `quipu new service` e `quipu new app` criam o documento e a entrada no mapa, então nada nasce
   sem documentação. Serviço ou app fora do mapa reprova no `docs-map`.
4. Cite o código como `caminho::simbolo`; o `doc-refs` confere que resolve.

## Duas coisas que o check não enxerga

O check compara caminhos, não significado. Antes de fechar o PR, releia o fluxo que você mudou e
procure **afirmações de estado** ("ainda não", "hoje é zero", um número medido) e **contratos que
a mudança tornou ambíguos**. Date toda afirmação de estado, ou não a escreva.
