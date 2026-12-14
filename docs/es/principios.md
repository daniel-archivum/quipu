# Principios de Quipu

> Idiomas: [English](../en/principles.md) · [Português (Brasil)](../pt-BR/principios.md) · **Español**
>
> La versión en inglés es la referencia. Cuando las traducciones no coincidan, prevalece el
> inglés, y la diferencia es un bug.

Estas son las reglas con las que comienza todo proyecto nacido de Quipu. Cada regla trae el
**porqué**, porque una regla sin motivo se salta la primera vez que molesta. Una regla solo es
real cuando un **check** la verifica; las líneas "Verificado por" dicen cuál. Los checks que
todavía no existen están marcados como *(planificado)*.

## 1. La documentación describe el código

1. Toda afirmación en `architecture/` describe lo que está en el código, verificado en la fuente.
   Nunca lo que otro documento dice que hace el código.
   *Por qué:* la documentación copiada de otra documentación diverge en silencio, y la
   documentación equivocada es peor que ninguna: quien la lee confía en ella.
2. Una afirmación que no se puede verificar en el código (un paso manual en un servidor, un
   número medido una sola vez) lleva **fecha** y se **marca** como tal.
3. **Intención** y **estado** son cosas distintas. Una decisión tomada en la entrevista, antes de
   que exista código, es `planificada`. Pasa a `verificada` cuando apunta a código que resuelve.
   *Verificado por:* el grafo de la arquitectura *(planificado)*.
4. Los planes y las investigaciones viven en **issues**, no en archivos. Los archivos guardan lo
   que existe.

## 2. Decisiones y reglas de negocio se registran por separado

| | ADR | Regla de negocio (RN) |
|---|---|---|
| Responde | por qué la solución técnica es esta | qué exige el negocio |
| Quién decide | ingeniería | el negocio (cliente, producto) |
| Ciclo de vida | inmutable; una decisión que cambia recibe un ADR nuevo que reemplaza al anterior | vigente; versionada, cambia cuando cambia el negocio |
| Forma | contexto, decisión, consecuencias | `RN-012`: enunciado, motivo, responsable, excepciones + escenarios Gherkin |

Toda RN tiene al menos un escenario, y todo escenario tiene una prueba.
*Verificado por:* `br-coverage` *(planificado)*.

## 3. El desarrollo sigue un pipeline, no la improvisación

| # | Etapa | Gate |
|---|---|---|
| 1 | **Issue** con el plan | issue vinculada al PR |
| 2 | **Destino de la superficie**: toda ruta, tabla, función, bucket o servicio nuevo se declara antes del código | superficie declarada |
| 3 | **Regla y contrato**: RN y escenario; contrato de API o cola | `br-coverage`, validación de contrato |
| 4 | **Datos y seguridad**: matriz CRUD por rol (con el motivo de cada celda) antes de cualquier tabla | matriz aprobada, luego medida |
| 5 | **Prueba junto con el código**: si cambia el comportamiento, la prueba va en el mismo commit | contrato de tareas de Turborepo |
| 6 | **Documentación en el mismo PR** | drift por impacto |
| 7 | **Pull request**: bots evaluados, todo aviso ignorado justificado en un comentario | checks obligatorios en verde |
| 8 | **Merge: solo personas.** Un agente nunca aprueba ni fusiona un PR | revisión obligatoria |
| 9 | **Deploy solo por CI**: staging automático, producción con aprobación | entorno protegido |

Los gates **bloquean por defecto**. Bajar un gate a "solo avisa" requiere un ADR.
*Por qué:* un gate que solo informa se ignora cuando aprieta el plazo.

## 4. Monorepo con un único contrato de tareas

1. Un repositorio desde el primer commit: `apps/`, `services/`, `packages/`, `infra/`,
   `tooling/`. Convertirlo en monorepo después cuesta mucho más que empezar con uno.
2. **Todo workspace implementa las mismas tareas**, sea cual sea su lenguaje: `lint`,
   `typecheck` (si tiene tipos), `test`, `test:integration` (si tiene dependencias externas),
   `security`, `build` (si genera un artefacto). Los workspaces que no son JavaScript reciben un
   `package.json` mínimo que delega en un ejecutor dentro de `tooling/`.
3. El CI ejecuta solo lo que afectó el PR (`turbo run … --affected`), con `TURBO_SCM_BASE`
   apuntando a la rama base. *Por qué:* sin eso, el CI no encuentra la rama base en el checkout y
   ejecuta todo en silencio.
4. Las **pruebas protegidas** (fronteras de seguridad, autorización, contratos congelados) se
   ejecutan siempre, fuera de `--affected`.
5. Un workspace sin tarea `test`, o con cero pruebas, reprueba el PR.
   *Verificado por:* `quipu-check task-contract`.

## 5. Servicios, no un monolito

Separable por construcción, granular por criterio.

1. Cada servicio es su propio workspace y tiene **deploy independiente**.
2. Un servicio **nunca importa código de otro servicio**; el código compartido vive en
   `packages/`.
3. Cada servicio **es dueño de sus datos**. Otro servicio los lee por la API o por una cola,
   nunca directamente de la tabla.
4. Los servicios se comunican solo mediante **contratos versionados** (OpenAPI para HTTP,
   AsyncAPI para colas) en `packages/contracts`.
5. Sin dependencias en ciclo entre servicios.
   *Verificado por (2, 5):* `quipu-check boundaries`, para imports de JavaScript y TypeScript y
   dependencias entre workspaces.
6. Todo servicio nace con: health check, límites de memoria y CPU, timeouts menores que los de
   quien lo llama, consumidores idempotentes con reintentos y cola de mensajes muertos, trazas
   distribuidas.
7. **Cuándo separar:** escala diferente, una falla que no puede tumbar al resto, frontera de
   seguridad o de datos sensibles, lenguaje diferente, equipo diferente, trabajo largo o
   asíncrono. Un servicio por entidad CRUD es un antipatrón. Cada corte es un ADR con su
   criterio.

## 6. Base de seguridad (siempre activa)

1. **Ningún puerto abierto directamente a internet.** Denegar por defecto. Solo el proxy de borde
   recibe tráfico externo; bases de datos, colas, cachés y paneles de administración nunca son
   públicos.
   - En un VPS, los servicios publican puertos solo en `127.0.0.1`. *Por qué:* Docker escribe sus
     propias reglas de iptables y **pasa por encima de ufw y firewalld**; un puerto publicado en
     `0.0.0.0` queda expuesto aunque el firewall esté "cerrado".
   - SSH solo con clave, sin login de root e, idealmente, no público (VPN o túnel autenticado).
   *Verificado por:* `quipu-check compose-ports`; una excepción exige `# quipu: public-port ADR-nnnn`
   en la línea, citando un ADR que exista.
2. **Una capa de borde entre el usuario y la infraestructura** siempre que sea posible
   (Cloudflare, CloudFront + WAF, Azure Front Door, Cloud Armor…): TLS, WAF, protección DDoS,
   límite de peticiones, origen oculto. El origen acepta tráfico **solo desde el borde**; un
   túnel sin puerto de entrada es la forma más simple.
3. **Ningún secreto en el frontend.** Todo lo que llega al navegador es público. Solo van allí
   claves diseñadas para ser públicas. Tres capas: escaneo de secretos antes del commit y en el
   CI; lista permitida de variables expuestas al frontend; escaneo del artefacto generado
   (`dist/`).
   *Por qué:* los patrones de `.gitignore` dejan pasar el nombre real del archivo; el escáner no.
   *Verificado por:* `quipu-check secrets` y gitleaks en el CI; `quipu-check public-env`;
   `quipu-check dist-secrets` en el `build` de cada app.
4. **Prefiera una SPA estática** cuando el producto lo permita: archivos estáticos en una CDN, sin
   servidor de aplicación expuesto, sin código de servidor donde un secreto pueda filtrarse. El
   frontend nunca habla directamente con un servicio interno. Cuando el SEO o la primera carga
   exijan SSR, un gate adicional verifica la frontera entre servidor y cliente.
5. El tenant y la identidad vienen de la **sesión**, nunca del payload de la petición.
6. El CI hace deploy mediante **OIDC**, sin claves de larga duración; actions de terceros fijadas
   por hash de commit; `permissions:` mínimas.
   *Verificado por:* `quipu-check actions-pinned`; `quipu pin-actions` hace la fijación.
7. Dependencias escaneadas, lockfile obligatorio, SBOM generado; imágenes de contenedor mínimas,
   sin root, escaneadas.
8. Toda regla de seguridad se **mide, no se declara**: un job programado escanea los puertos
   expuestos e intenta alcanzar el origen directamente. Ambos deben coincidir con el estado
   declarado.

## 7. Infraestructura como código con OpenTofu

1. La infraestructura se escribe en **HCL** y se ejecuta con **OpenTofu**.
   *Por qué:* OpenTofu es open source (MPL-2.0) y lo mantiene la Linux Foundation, mientras que
   Terraform pasó a la Business Source License en 2023; OpenTofu cifra el estado de forma
   nativa; y el HCL sigue siendo compatible con Terraform para los equipos que ya lo usan.
2. Los módulos son **seguros por defecto**: la opción insegura no está disponible sin una
   variable explícita y un ADR.
3. El estado es un secreto: backend remoto, cifrado, con bloqueo, acceso restringido, nunca en el
   repositorio.
4. Pipeline: en el PR, `fmt`, `validate`, `tflint`, `tofu test`, checks de políticas y el **plan
   publicado como comentario en el PR**; en el merge, `apply` en staging; `apply` en producción
   solo con aprobación; un `plan` programado abre una issue cuando la infraestructura real
   diverge.
5. OpenTofu aprovisiona máquinas, redes, DNS y borde; la configuración dentro de una máquina va
   en cloud-init versionado o en una herramienta de gestión de configuración.

## 8. Agnóstico al agente por construcción

1. La inteligencia vive en el **repositorio** (archivos y scripts deterministas), no en un
   agente. Cualquier agente, o una persona sin agente, llega al mismo resultado.
2. `AGENTS.md` es el archivo de instrucciones canónico. Los archivos específicos de cada agente
   (como `CLAUDE.md`) solo lo importan.
3. Las skills usan el formato abierto Agent Skills (`SKILL.md`) en `.agents/skills/`,
   sincronizadas con la carpeta de cada agente mediante un script.
4. La entrevista y los generadores son una **CLI**; las skills de los agentes solo conducen la
   CLI.
5. **Ninguna regla depende de un hook de agente.** Los gates viven en los hooks de git y en el
   CI; los hooks de agente son aceleradores opcionales.

## 9. La documentación de arquitectura crece con el código

Ninguna herramienta lista lo garantiza: las herramientas de IA pueden redactar la actualización,
y la documentación generada puede compararse en el CI, pero nada bloquea el merge cuando la
documentación escrita a mano se queda atrás. Quipu lo hace con un mapa y un gate.

1. Todo documento de arquitectura está en un **mapa de documentación** con el código que describe.
   `quipu new service` y `quipu new app` crean el documento y su entrada en el mapa.
   *Verificado por:* `quipu-check docs-map`: todo documento existe, todo glob sigue coincidiendo
   con un archivo, todo servicio y app está descrito.
2. En cada pull request, el check **Docs** lista los documentos cuyo código cambió. Cada uno se
   actualiza en el mismo PR, o se mantiene a propósito con una línea en la descripción del PR:
   `docs-unchanged: <documento> — <motivo>`. Sin una de las dos, el merge queda bloqueado.
   *Por qué:* sin el motivo, quien revisa no distingue "decidió no actualizar" de "no lo vio".
   *Verificado por:* `quipu-check docs-drift`, con un comentario fijo en el PR.
3. Las referencias a código (`ruta`, `ruta:línea`, `ruta::símbolo`) resuelven. Prefiera
   `ruta::símbolo`: las líneas se desplazan y la referencia sigue "resolviendo" en el lugar
   equivocado. *Verificado por:* `quipu-check doc-refs`.
4. **Un check en verde no es una revisión hecha.** El check compara rutas, no significado. Antes
   de cerrar el PR, relea el flujo buscando afirmaciones de estado ("todavía no", "hoy es cero") y
   contratos que el cambio volvió ambiguos.
5. Un agente puede redactar las actualizaciones (skill `docs-update`), pero decide una persona.

## 10. El manual del usuario es parte del producto

1. Toda funcionalidad que el usuario ve está registrada en `product/features.json` con
   `"audience": "user"` y tiene una **sección del manual** en cada idioma del manual.
   `quipu new feature` crea ambas cosas.
   *Verificado por:* `quipu-check manual-coverage`: una funcionalidad nueva sin sección bloquea;
   la que ya no tenía sección antes del cambio solo genera un aviso.
2. Cada sección está vinculada al código que describe, y el mismo gate Docs pide actualizarla o
   justificarla cuando ese código cambia.
3. Se escribe para quien usa el producto: qué es; escenarios con precondiciones completas, pasos y
   resultado esperado; alertas; solución de problemas. Sin código y sin jerga técnica.
   *Verificado por:* `quipu-check manual-style`.
4. Las **Alertas** son comportamiento intencional. Un defecto real nunca es alerta: va a
   **Solución de problemas** y se convierte en una issue. *Por qué:* avisar a todo usuario sobre
   un bug que quizá nunca encuentre hace que el producto parezca menos confiable de lo que es.
5. Una sección por funcionalidad, con front matter, para que una persona o un asistente que
   responde dudas obtenga exactamente la sección que necesita.

## 11. Los repositorios existentes adoptan por escalones

Una regla que reprueba el primer día se apaga el segundo. Un repositorio que ya tiene código adopta
Quipu sin mover ese código ([ADR-0010](../adr/0010-adopt-existing-repositories-with-a-baseline.md)).

1. La adopción **no modifica código existente**: agrega archivos, un bloque marcado en las
   instrucciones para agentes y un manifiesto que permite deshacerla con exactitud. *Verificado
   por:* `quipu adopt --undo`.
2. Lo que los archivos afirman se vuelve configuración; lo que Quipu deduce se vuelve **pregunta**
   para una persona. *Por qué:* una deducción errónea guardada como configuración es un hecho
   erróneo en el que todos confían.
3. Los problemas de hoy van a una **línea base**: advierten, un problema nuevo bloquea. La línea
   base **solo se achica**. *Verificado por:* `quipu-check baseline`, que bloquea una entrada
   agregada sin ADR.
4. Cada **nivel** de adopción (observar, proteger lo nuevo, documentación viva, completo) es un ADR
   del proyecto. El nivel 3 es el mismo gate de un proyecto que nació con Quipu.
