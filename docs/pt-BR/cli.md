# Comandos e checks

> Idiomas: [English](../en/cli.md) · **Português (Brasil)** · [Español](../es/cli.md)

O que existe hoje. A entrevista (`quipu init`) ainda não foi construída; veja as issues do
repositório.

## Geradores

| Comando | Cria |
|---|---|
| `quipu new service <nome> --type api\|worker\|scheduled-job --lang node\|python [--port 8080]` | um serviço em `services/<nome>` com o contrato de tarefas, um teste que passa, um Dockerfile sem root e um compose que publica só em `127.0.0.1` (workers e jobs não publicam nada), e o documento de arquitetura já no mapa |
| `quipu new app <nome>` | uma SPA estática em `apps/<nome>` com `public-env.json` e um `build` que varre o `dist/` atrás de segredos |
| `quipu new package <nome>` | um pacote compartilhado em `packages/<nome>` |
| `quipu new adr "<título>" [--lang en\|pt-BR\|es]` | o próximo ADR numerado na pasta configurada |
| `quipu new rule <domínio> "<título>" [--lang …]` | a regra de negócio `BR-nnn` e um cenário Gherkin marcado em `rules/<domínio>/behaviors.feature` |
| `quipu new feature <area.nome> "<título>" [--audience user\|internal] [--sources "a/**,b/**"]` | registra a funcionalidade em `product/features.json`; para funcionalidade do usuário, uma seção do manual em cada idioma do manual, ligada ao código |
| `quipu add docs [--lang en\|pt-BR\|es]` | as pastas `architecture/` e `manual/` com seus guias, os dois mapas de documentação e o `product/features.json` |
| `quipu add ci` | o workflow do gate de qualidade (com o gate Docs), um template de PR, a skill `docs-update`, um modelo de deploy por OIDC e os hooks do git, com as actions fixadas por hash |
| `quipu pin-actions` | fixa todo `uses: dono/repo@tag` no hash do commit |
| `quipu test-protected` | roda os testes dos workspaces marcados com `"quipu": { "protected": true }` |
| `quipu branch-protection --repo dono/nome [--apply]` | mostra (ou, com `--apply`, executa) a chamada do `gh` que exige os checks e uma revisão |

Os geradores nunca sobrescrevem um arquivo.

## Checks

`quipu-check <nome>`, ou `quipu-check all` (tudo menos `dist-secrets`, `manual-coverage` e `docs-drift`, que precisam de build ou de uma branch base). Cada achado mostra o arquivo e a linha. Sai com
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
| `docs-map` | um documento ou glob do mapa não aponta para nada, ou um serviço ou app não é descrito por nenhum documento de arquitetura |
| `doc-refs` | uma referência a código na arquitetura (`caminho`, `caminho:linha`, `caminho::simbolo`) não resolve |
| `manual-style` | uma seção do manual não tem a forma esperada (o que é, cenários com pré-condições, passo a passo e resultado esperado, solução de problemas) ou contém código ou jargão técnico |
| `manual-coverage` | uma funcionalidade nova do usuário não tem seção no manual (a que já estava sem seção só gera aviso; passe `--base`) |
| `docs-drift` | a mudança mexeu em código que um documento descreve, e o documento não foi atualizado nem justificado (`--base`, `--event`, `--markdown <pasta>` para o comentário no PR) |

Uma linha pode ser excluída do `secrets` com `quipu: allow-secret`, e uma porta pode ser pública
com `# quipu: public-port ADR-nnnn`. As duas exceções ficam visíveis na revisão, e a da porta exige
um ADR que exista.

## Mantendo a documentação atual

Em todo pull request o job **Docs** roda o `docs-drift` e publica o resultado como comentário
fixo. Para cada documento listado, atualize-o no PR ou acrescente uma linha na descrição do PR:

```
docs-unchanged: architecture/services/billing.md — só mudou uma mensagem de log interna
```

Editar a descrição roda o job de novo. A skill `docs-update` conduz um agente pelos mesmos
passos.

## Configuração

`quipu.config.json` na raiz do repositório:

```json
{
  "adrDir": "architecture/decisions",
  "rulesDir": "rules",
  "language": "en",
  "checks": { "actions-pinned": { "level": "warn", "adr": "0007" } },
  "docs": {
    "architectureDir": "architecture",
    "maps": { "architecture": "architecture/_meta/map.yaml", "manual": "manual/_meta/map.yaml" },
    "manualDir": "manual",
    "manualLanguages": ["en", "pt-BR", "es"],
    "manualAllowedTerms": [],
    "featuresFile": "product/features.json"
  }
}
```

Um check só pode ser rebaixado para `warn` com um `adr` que exista.

## Serviços Python

O Turborepo roda serviços Python pelo `quipu-run-python`, então toda linguagem segue o mesmo
contrato de tarefas: `lint` roda o ruff, `typecheck` roda o mypy, `test` roda
`pytest tests/unit`, `security` roda a varredura de segredos e o pip-audit. Sem o pip-audit
instalado, ele avisa localmente e falha no CI.
