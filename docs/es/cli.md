# Comandos y checks

> Idiomas: [English](../en/cli.md) · [Português (Brasil)](../pt-BR/cli.md) · **Español**

Lo que existe hoy. La entrevista (`quipu init`) todavía no está construida; vea las issues del
repositorio.

## Generadores

| Comando | Crea |
|---|---|
| `quipu new service <nombre> --type api\|worker\|scheduled-job --lang node\|python [--port 8080]` | un servicio en `services/<nombre>` con el contrato de tareas, una prueba que pasa, un Dockerfile sin root y un compose que publica solo en `127.0.0.1` (workers y jobs no publican nada) |
| `quipu new app <nombre>` | una SPA estática en `apps/<nombre>` con `public-env.json` y un `build` que escanea `dist/` en busca de secretos |
| `quipu new package <nombre>` | un paquete compartido en `packages/<nombre>` |
| `quipu new adr "<título>" [--lang en\|pt-BR\|es]` | el siguiente ADR numerado en la carpeta configurada |
| `quipu new rule <dominio> "<título>" [--lang …]` | la regla de negocio `BR-nnn` y un escenario Gherkin marcado en `rules/<dominio>/behaviors.feature` |
| `quipu add ci` | el workflow del gate de calidad, una plantilla de deploy por OIDC y los hooks de git, con las actions fijadas por hash |
| `quipu pin-actions` | fija cada `uses: dueño/repo@tag` al hash de su commit |
| `quipu test-protected` | ejecuta las pruebas de los workspaces marcados con `"quipu": { "protected": true }` |
| `quipu branch-protection --repo dueño/nombre [--apply]` | muestra (o, con `--apply`, ejecuta) la llamada de `gh` que exige los checks y una revisión |

Los generadores nunca sobrescriben un archivo.

## Checks

`quipu-check <nombre>`, o `quipu-check all`. Cada hallazgo muestra el archivo y la línea. Sale con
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

Una línea puede excluirse de `secrets` con `quipu: allow-secret`, y un puerto puede ser público
con `# quipu: public-port ADR-nnnn`. Ambas excepciones quedan visibles en la revisión, y la del
puerto exige un ADR que exista.

## Configuración

`quipu.config.json` en la raíz del repositorio:

```json
{
  "adrDir": "architecture/decisions",
  "rulesDir": "rules",
  "language": "en",
  "checks": { "actions-pinned": { "level": "warn", "adr": "0007" } }
}
```

Un check solo puede bajarse a `warn` con un `adr` que exista.

## Servicios Python

Turborepo ejecuta los servicios Python mediante `quipu-run-python`, así que todo lenguaje sigue el
mismo contrato de tareas: `lint` ejecuta ruff, `typecheck` ejecuta mypy, `test` ejecuta
`pytest tests/unit`, `security` ejecuta el escaneo de secretos y pip-audit. Sin pip-audit
instalado, avisa en local y falla en el CI.
