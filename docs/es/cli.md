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

## Configuración

`quipu.config.json` en la raíz del repositorio:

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

Un check solo puede bajarse a `warn` con un `adr` que exista.

## Servicios Python

Turborepo ejecuta los servicios Python mediante `quipu-run-python`, así que todo lenguaje sigue el
mismo contrato de tareas: `lint` ejecuta ruff, `typecheck` ejecuta mypy, `test` ejecuta
`pytest tests/unit`, `security` ejecuta el escaneo de secretos y pip-audit. Sin pip-audit
instalado, avisa en local y falla en el CI.
