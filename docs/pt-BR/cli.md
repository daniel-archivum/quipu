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
| `quipu run <tarefa> [--base <ref>]` | roda uma tarefa do contrato (`lint`, `test`…) em todo workspace, npm ou declarado no `quipu.config.json`; com `--base`, só nos workspaces que mudaram desde essa ref |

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
| `baseline` | repositórios adotados: a linha de base é inválida, cita um ADR que não existe, cresceu sem ADR (`--base`) ou não está vazia no nível 3 |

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

## Adotar o Quipu num repositório existente

Para um repositório que já tem código ([ADR-0010](../adr/0010-adopt-existing-repositories-with-a-baseline.md)).
Na raiz do repositório, com um clone do Quipu:

```bash
node /caminho/do/quipu/tooling/cli/bin/quipu.mjs adopt --dry-run      # o que seria criado
node /caminho/do/quipu/tooling/cli/bin/quipu.mjs adopt --lang pt-BR --level 1
```

| Comando | Faz |
|---|---|
| `quipu adopt [--level 0\|1\|2] [--lang en\|pt-BR\|es] [--docs-dir <pasta>] [--yes] [--dry-run]` | detecta linguagens, unidades de código, infraestrutura, CI, ADRs e arquivos de agente; configura o que os arquivos afirmam; cria as pastas de documentação, um documento de arquitetura `planejado` por unidade, o ADR da adoção, a linha de base, `.quipu/adoption-report.md` e `.quipu/answers.json`; copia o tooling para `.quipu/tooling/`; acrescenta o workflow `quipu.yml` em repositórios do GitHub |
| `quipu adopt --update [--yes]` | aplica as respostas, configura unidades que surgiram depois, enxuga a linha de base e atualiza a cópia do tooling |
| `quipu adopt --undo [--force]` | remove o que a adoção acrescentou; arquivos que o time editou depois ficam, a não ser com `--force` |
| `quipu baseline prune` | tira da linha de base os problemas corrigidos |

- **Nada que existe é reescrito.** Só arquivos novos, mais um bloco entre `<!-- quipu:start -->`
  e `<!-- quipu:end -->` no `AGENTS.md` e no `CLAUDE.md`. Se `architecture/` ou `manual/` já
  existir, use `--docs-dir` (por exemplo `docs/quipu`). ADRs existentes numerados `NNNN-` são
  mantidos, com a numeração, e o ADR da adoção pega o número seguinte.
- **Detectado ou inferido.** Um Dockerfile ou uma configuração do Vite afirmam o que uma pasta é;
  uma pasta dentro de `libs/` só sugere. O inferido vira pergunta; `--yes` aceita todas as
  sugestões. O tipo de serviço é sempre perguntado. O `.quipuignore` (como o `.gitignore`)
  esconde caminhos da detecção.
- **Níveis:** 0 observa; 1 bloqueia problema novo, menos na documentação; 2 bloqueia todo problema
  novo; 3 exige a linha de base vazia. Subir de nível é um ADR novo.
- **Linha de base:** os problemas de hoje avisam, os novos bloqueiam. Ela só encolhe; um item
  acrescentado depois precisa de `"adr"` com um ADR que exista. Uma unidade configurada depois,
  por uma resposta, traz os problemas que já tinha sob o ADR da adoção.
- Daí em diante os checks rodam da cópia: `node .quipu/tooling/checks/bin/quipu-check.mjs all`.

## Configuração

`quipu.config.json` na raiz do repositório:

```json
{
  "adrDir": "architecture/decisions",
  "rulesDir": "rules",
  "language": "en",
  "checks": { "actions-pinned": { "level": "warn", "adr": "0007" } },
  "workspaces": [{ "path": "api", "kind": "service", "type": "api", "tasks": { "lint": "ruff check .", "test": "pytest" } }],
  "adoption": { "level": 1, "adr": "0002", "baseline": ".quipu/baseline.json" },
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

`workspaces` declara unidades de código sem movê-las (usado por repositórios adotados; uma entrada
com o caminho de um workspace npm acrescenta ou substitui o tipo, o tipo de serviço e as tarefas).
`adoption` só existe em repositórios adotados, e o nível precisa de um ADR que exista, como um
check rebaixado.

## Serviços Python

O Turborepo roda serviços Python pelo `quipu-run-python`, então toda linguagem segue o mesmo
contrato de tarefas: `lint` roda o ruff, `typecheck` roda o mypy, `test` roda
`pytest tests/unit`, `security` roda a varredura de segredos e o pip-audit. Sem o pip-audit
instalado, ele avisa localmente e falha no CI.
