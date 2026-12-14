# Comandos y checks

> Idiomas: [English](../en/cli.md) · [Português (Brasil)](../pt-BR/cli.md) · **Español**

Lo que existe hoy. La entrevista (`quipu init`) todavía no está construida; vea las issues del
repositorio.

## Generadores

| Comando | Crea |
|---|---|
| `quipu new service <nombre> --type api\|worker\|scheduled-job --lang node\|python [--port 8080]` | un servicio en `services/<nombre>` con el contrato de tareas, una prueba que pasa, un Dockerfile sin root y un compose que publica solo en `127.0.0.1` (workers y jobs no publican nada), y su documento de arquitectura ya en el mapa |
| `quipu new app <nombre>` | una SPA estática en `apps/<nombre>` con `public-env.json` y un `build` que escanea `dist/` en busca de secretos |
| `quipu new package <nombre>` | un paquete compartido en `packages/<nombre>` |
| `quipu new adr "<título>" [--lang en\|pt-BR\|es]` | el siguiente ADR numerado en la carpeta configurada |
| `quipu new rule <dominio> "<título>" [--lang …]` | la regla de negocio `BR-nnn` y un escenario Gherkin marcado en `rules/<dominio>/behaviors.feature` |
| `quipu new feature <area.nombre> "<título>" [--audience user\|internal] [--sources "a/**,b/**"]` | registra la funcionalidad en `product/features.json`; para funcionalidades del usuario, una sección del manual en cada idioma del manual, vinculada al código |
| `quipu add docs [--lang en\|pt-BR\|es]` | las carpetas `architecture/` y `manual/` con sus guías, los dos mapas de documentación y `product/features.json` |
| `quipu add ci` | el workflow del gate de calidad (con el gate Docs), una plantilla de PR, la skill `docs-update`, una plantilla de deploy por OIDC y los hooks de git, con las actions fijadas por hash |
| `quipu pin-actions` | fija cada `uses: dueño/repo@tag` al hash de su commit |
| `quipu test-protected` | ejecuta las pruebas de los workspaces marcados con `"quipu": { "protected": true }` |
| `quipu branch-protection --repo dueño/nombre [--apply]` | muestra (o, con `--apply`, ejecuta) la llamada de `gh` que exige los checks y una revisión |
| `quipu run <tarea> [--base <ref>]` | ejecuta una tarea del contrato (`lint`, `test`…) en cada workspace, npm o declarado en `quipu.config.json`; con `--base`, solo en los workspaces que cambiaron desde esa ref |

Los generadores nunca sobrescriben un archivo.

## Checks

`quipu-check <nombre>`, o `quipu-check all` (todo excepto `dist-secrets`, `manual-coverage` y `docs-drift`, que necesitan un build o una rama base). Cada hallazgo muestra el archivo y la línea. Sale con
código 1 cuando hay algún error.

| Check | Falla cuando |
|---|---|
| `task-contract` | un workspace no tiene `quipu.kind`, una tarea obligatoria o ningún archivo de prueba |
| `boundaries` | un servicio depende de otro o lo importa, o los workspaces forman un ciclo |
| `compose-ports` | un compose publica un puerto sin `127.0.0.1` |
| `public-env` | una app expone una variable pública fuera de `public-env.json`, o lista una que parece secreta |
| `secrets` | un archivo que git confirmaría contiene una credencial |
| `dist-secrets` | el build de una app contiene una credencial |
| `actions-pinned` | una action de terceros no está fijada a un hash de commit |
| `docs-map` | un documento o glob del mapa no apunta a nada, o un servicio o app no está descrito por ningún documento de arquitectura |
| `doc-refs` | una referencia a código en la arquitectura (`ruta`, `ruta:línea`, `ruta::símbolo`) no resuelve |
| `manual-style` | una sección del manual no tiene la forma esperada (qué es, escenarios con precondiciones, pasos y resultado esperado, solución de problemas) o contiene código o jerga técnica |
| `manual-coverage` | una funcionalidad nueva del usuario no tiene sección en el manual (la que ya no la tenía solo genera aviso; pase `--base`) |
| `docs-drift` | el cambio tocó código que un documento describe, y el documento no se actualizó ni se justificó (`--base`, `--event`, `--markdown <carpeta>` para el comentario en el PR) |
| `baseline` | repositorios adoptados: la línea base es inválida, cita un ADR que no existe, creció sin ADR (`--base`) o no está vacía en el nivel 3 |

Una línea puede excluirse de `secrets` con `quipu: allow-secret`, y un puerto puede ser público
con `# quipu: public-port ADR-nnnn`. Ambas excepciones quedan visibles en la revisión, y la del
puerto exige un ADR que exista.

## Mantener la documentación al día

En cada pull request el job **Docs** ejecuta `docs-drift` y publica el resultado como comentario
fijo. Para cada documento listado, actualícelo en el PR o agregue una línea en la descripción del
PR:

```
docs-unchanged: architecture/services/billing.md — solo cambió un mensaje de log interno
```

Editar la descripción vuelve a ejecutar el job. La skill `docs-update` guía a un agente por los
mismos pasos.

## Adoptar Quipu en un repositorio existente

Para un repositorio que ya tiene código ([ADR-0010](../adr/0010-adopt-existing-repositories-with-a-baseline.md)).
En la raíz del repositorio, con un clon de Quipu:

```bash
node /ruta/a/quipu/tooling/cli/bin/quipu.mjs adopt --dry-run      # lo que crearía
node /ruta/a/quipu/tooling/cli/bin/quipu.mjs adopt --lang es --level 1
```

| Comando | Hace |
|---|---|
| `quipu adopt [--level 0\|1\|2] [--lang en\|pt-BR\|es] [--docs-dir <carpeta>] [--yes] [--dry-run]` | detecta lenguajes, unidades de código, infraestructura, CI, ADRs y archivos de agente; configura lo que los archivos afirman; crea las carpetas de documentación, un documento de arquitectura `planificado` por unidad, el ADR de la adopción, la línea base, `.quipu/adoption-report.md` y `.quipu/answers.json`; copia el tooling a `.quipu/tooling/`; agrega el workflow `quipu.yml` en repositorios de GitHub |
| `quipu adopt --update [--yes]` | aplica las respuestas, configura las unidades que aparecieron después, depura la línea base y actualiza la copia del tooling |
| `quipu adopt --undo [--force]` | quita lo que la adopción agregó; los archivos que el equipo editó después se quedan, salvo con `--force` |
| `quipu baseline prune` | quita de la línea base los problemas corregidos |

- **Nada de lo existente se reescribe.** Solo archivos nuevos, más un bloque entre
  `<!-- quipu:start -->` y `<!-- quipu:end -->` en `AGENTS.md` y `CLAUDE.md`. Si `architecture/` o
  `manual/` ya existen, usa `--docs-dir` (por ejemplo `docs/quipu`). Los ADRs existentes numerados
  `NNNN-` se conservan, con su numeración, y el ADR de la adopción toma el número siguiente.
- **Detectado o inferido.** Un Dockerfile o una configuración de Vite afirman qué es una carpeta;
  una carpeta dentro de `libs/` solo lo sugiere. Lo inferido se vuelve pregunta; `--yes` acepta
  todas las sugerencias. El tipo de servicio siempre se pregunta. `.quipuignore` (como
  `.gitignore`) oculta rutas de la detección.
- **Niveles:** 0 observa; 1 bloquea problemas nuevos, salvo en la documentación; 2 bloquea todo
  problema nuevo; 3 exige la línea base vacía. Subir de nivel es un ADR nuevo.
- **Línea base:** los problemas de hoy advierten, los nuevos bloquean. Solo se achica; una entrada
  agregada después necesita `"adr"` con un ADR que exista. Una unidad configurada después, por una
  respuesta, trae los problemas que ya tenía bajo el ADR de la adopción.
- Desde entonces los checks corren desde la copia: `node .quipu/tooling/checks/bin/quipu-check.mjs all`.

## Configuración

`quipu.config.json` en la raíz del repositorio:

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

Un check solo puede bajarse a `warn` con un `adr` que exista.

`workspaces` declara unidades de código sin moverlas (lo usan los repositorios adoptados; una
entrada con la ruta de un workspace npm agrega o reemplaza el tipo, el tipo de servicio y las
tareas). `adoption` solo existe en repositorios adoptados, y su nivel necesita un ADR que exista,
como un check rebajado.

## Servicios Python

Turborepo ejecuta los servicios Python mediante `quipu-run-python`, así que todo lenguaje sigue el
mismo contrato de tareas: `lint` ejecuta ruff, `typecheck` ejecuta mypy, `test` ejecuta
`pytest tests/unit`, `security` ejecuta el escaneo de secretos y pip-audit. Sin pip-audit
instalado, avisa en local y falla en el CI.
