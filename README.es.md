# Quipu

> [English](README.md) · [Português (Brasil)](README.pt-BR.md) · **Español**

El quipu era la forma inca de guardar la memoria de un imperio: cordones unidos por nudos, cada
nudo un registro. Quipu hace lo mismo con un proyecto de software. Cada decisión, regla de
negocio, servicio y parte de la infraestructura es un nudo, conectado al código que lo
implementa.

Quipu es una **base para nuevos proyectos que empieza por la arquitectura**. En lugar de partir
de una carpeta vacía, se parte de una entrevista que hace temprano las preguntas que importan,
registra las respuestas como decisiones y genera un proyecto que ya tiene:

- **Documentación de arquitectura** que describe el código y se verifica contra él.
- **Decisiones (ADRs) y reglas de negocio** registradas por separado, cada regla con escenarios y
  pruebas.
- **Un pipeline de desarrollo** con gates: issue, declaración de la superficie, reglas, seguridad,
  pruebas en el mismo commit, documentación en el mismo PR, merge solo por personas, deploy solo
  por CI.
- **Una base de seguridad**: ningún puerto abierto a internet, una capa de borde delante del
  origen, ningún secreto en el frontend, SPA estática por defecto.
- **Servicios, no un monolito**, en un **monorepo con Turborepo** y un único contrato de tareas
  para todos los lenguajes.
- **Infraestructura como código** en HCL con **OpenTofu**, segura por defecto.
- **Un grafo de la arquitectura** que crece con el código.
- Herramientas **agnósticas al agente**: funciona con Claude Code, Codex, Antigravity o sin ningún
  agente.

## Estado

**Diseño inicial.** Lo que existe hoy son los principios y las decisiones detrás de ellos. La
entrevista, los generadores, los checks y los módulos de infraestructura se están construyendo;
el roadmap vive en las issues del repositorio.

## Empiece aquí

- [Principios](docs/es/principios.md): las reglas con las que comienza todo proyecto generado, y
  por qué.
- [Decisiones](docs/adr/README.md) (en inglés): por qué Quipu está construido así.
- [Cómo contribuir](CONTRIBUTING.md) (en inglés)

## Licencia

[Apache-2.0](LICENSE)
