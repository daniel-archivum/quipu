# Arquitectura

Cómo **es** el sistema, verificado contra el código. Los planes viven en issues; las decisiones
en `decisions/`.

## Cómo esta carpeta se mantiene al día

1. Todo documento está en `architecture/_meta/map.yaml` con el código que describe.
2. En cada pull request, el check **Docs** lista los documentos cuyo código cambió. Cada uno se
   actualiza en el mismo PR, o se mantiene a propósito con una línea en la descripción del PR:
   `docs-unchanged: <documento> — <motivo>`. Sin una de las dos, el merge queda bloqueado.
3. `quipu new service` y `quipu new app` crean el documento y su entrada en el mapa, así que nada
   nace sin documentación. Un servicio o app fuera del mapa reprueba en `docs-map`.
4. Cite el código como `ruta::símbolo`; `doc-refs` verifica que resuelva.

## Dos cosas que el check no ve

El check compara rutas, no significado. Antes de cerrar el PR, relea el flujo que cambió y busque
**afirmaciones de estado** ("todavía no", "hoy es cero", un número medido) y **contratos que el
cambio volvió ambiguos**. Ponga fecha a toda afirmación de estado, o no la escriba.
