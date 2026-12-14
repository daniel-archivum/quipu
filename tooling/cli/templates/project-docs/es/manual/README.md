# Manual del usuario

Cómo funciona cada funcionalidad y cómo la usa una persona en pantalla, con sus palabras, no las
del código. Lo leen personas y cualquier asistente que responda dudas sobre el producto.

## Cómo se mantiene al día

1. Toda funcionalidad que el usuario ve está en `product/features.json` con
   `"audience": "user"`. `quipu new feature` la registra y crea su sección en cada idioma del
   manual.
2. Una funcionalidad nueva sin sección bloquea el merge (`manual-coverage`).
3. Cada sección está vinculada al código que describe en `manual/_meta/map.yaml`; cuando ese código
   cambia, el check **Docs** pide actualizar o justificar la sección, igual que en la
   arquitectura.
4. `manual-style` mantiene la forma y el lenguaje: qué es, escenarios con precondiciones, pasos y
   resultado esperado, solución de problemas; sin código y sin jerga técnica.

## Reglas de escritura

- Toda afirmación se verifica en el código actual, no en otro documento.
- Las precondiciones se escriben completas; nunca remiten a otro escenario.
- Las **Alertas** son comportamiento intencional. Un defecto real nunca es alerta: va a
  **Solución de problemas** y se convierte en una issue.
