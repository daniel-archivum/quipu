# Comandos e checks

> Idiomas: [English](../en/cli.md) · **Português (Brasil)** · [Español](../es/cli.md)

O que existe hoje. A entrevista (`quipu init`) ainda não foi construída; veja as issues do
repositório.

## Geradores

| Comando | Cria |
|---|---|
| `quipu new service <nome> --type api\|worker\|scheduled-job --lang node\|python [--port 8080]` | um serviço em `services/<nome>` com o contrato de tarefas, um teste que passa, um Dockerfile sem root e um compose que publica só em `127.0.0.1` (workers e jobs não publicam nada) |
| `quipu new app <nome>` | uma SPA estática em `apps/<nome>` com `public-env.json` e um `build` que varre o `dist/` atrás de segredos |
| `quipu new package <nome>` | um pacote compartilhado em `packages/<nome>` |
| `quipu new adr "<título>" [--lang en\|pt-BR\|es]` | o próximo ADR numerado na pasta configurada |
| `quipu new rule <domínio> "<título>" [--lang …]` | a regra de negócio `BR-nnn` e um cenário Gherkin marcado em `rules/<domínio>/behaviors.feature` |
| `quipu add ci` | o workflow do gate de qualidade, um modelo de deploy por OIDC e os hooks do git, com as actions fixadas por hash |
| `quipu pin-actions` | fixa todo `uses: dono/repo@tag` no hash do commit |
| `quipu test-protected` | roda os testes dos workspaces marcados com `"quipu": { "protected": true }` |
| `quipu branch-protection --repo dono/nome [--apply]` | mostra (ou, com `--apply`, executa) a chamada do `gh` que exige os checks e uma revisão |

Os geradores nunca sobrescrevem um arquivo.

## Checks

`quipu-check <nome>`, ou `quipu-check all`. Cada achado mostra o arquivo e a linha. Sai com
código 1 quando há algum erro.

| Check | Falha quando |
|---|---|
| `task-contract` | um workspace não tem `quipu.kind`, uma tarefa obrigatória ou nenhum arquivo de teste |
| `boundaries` | um serviço depende de outro ou importa outro, ou os workspaces formam um ciclo |
| `compose-ports` | um compose publica uma porta sem `127.0.0.1` |
| `public-env` | um app expõe uma variável pública fora do `public-env.json`, ou lista uma com cara de segredo |
| `secrets` | um arquivo que o git commitaria contém uma credencial |
| `dist-secrets` | o build de um app contém uma credencial |
| `actions-pinned` | uma action de terceiro não está fixada num hash de commit |

Uma linha pode ser excluída do `secrets` com `quipu: allow-secret`, e uma porta pode ser pública
com `# quipu: public-port ADR-nnnn`. As duas exceções ficam visíveis na revisão, e a da porta exige
um ADR que exista.

## Configuração

`quipu.config.json` na raiz do repositório:

```json
{
  "adrDir": "architecture/decisions",
  "rulesDir": "rules",
  "language": "en",
  "checks": { "actions-pinned": { "level": "warn", "adr": "0007" } }
}
```

Um check só pode ser rebaixado para `warn` com um `adr` que exista.

## Serviços Python

O Turborepo roda serviços Python pelo `quipu-run-python`, então toda linguagem segue o mesmo
contrato de tarefas: `lint` roda o ruff, `typecheck` roda o mypy, `test` roda
`pytest tests/unit`, `security` roda a varredura de segredos e o pip-audit. Sem o pip-audit
instalado, ele avisa localmente e falha no CI.
