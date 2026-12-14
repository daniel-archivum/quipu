# Manual do usuário

Como cada funcionalidade funciona e como uma pessoa a usa na tela, nas palavras dela, não nas do
código. É lido por pessoas e por qualquer assistente que responda dúvidas sobre o produto.

## Como ele se mantém atual

1. Toda funcionalidade que o usuário vê está em `product/features.json` com
   `"audience": "user"`. O `quipu new feature` a registra e cria a seção em cada idioma do manual.
2. Funcionalidade nova sem seção bloqueia o merge (`manual-coverage`).
3. Cada seção está ligada ao código que descreve em `manual/_meta/map.yaml`; quando esse código muda, o
   check **Docs** pede que a seção seja atualizada ou justificada, como na arquitetura.
4. O `manual-style` mantém a forma e a linguagem: o que é, cenários com pré-condições, passo a
   passo e resultado esperado, solução de problemas; sem código e sem jargão técnico.

## Regras de escrita

- Toda afirmação é conferida no código atual, não em outro documento.
- As pré-condições são escritas por extenso; nunca remetem a outro cenário.
- **Alertas** são comportamento intencional. Um defeito real nunca é alerta: vai para
  **Solução de problemas** e vira uma issue.
