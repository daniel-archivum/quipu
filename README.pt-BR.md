# Quipu

> [English](README.md) · **Português (Brasil)** · [Español](README.es.md)

O quipu era a forma inca de guardar a memória de um império: cordões ligados por nós, cada nó um
registro. O Quipu faz o mesmo por um projeto de software. Cada decisão, regra de negócio, serviço
e parte da infraestrutura é um nó, ligado ao código que o implementa.

O Quipu é uma **base para novos projetos que começa pela arquitetura**. Em vez de partir de uma
pasta vazia, você parte de uma entrevista que faz cedo as perguntas que importam, registra as
respostas como decisões e gera um projeto que já tem:

- **Documentação de arquitetura** que descreve o código e é verificada contra ele.
- **Decisões (ADRs) e regras de negócio** registradas separadamente, cada regra com cenários e
  testes.
- **Um pipeline de desenvolvimento** com gates: issue, declaração da superfície, regras,
  segurança, teste no mesmo commit, documentação no mesmo PR, merge só por humanos, deploy só por
  CI.
- **Uma base de segurança**: nenhuma porta aberta para a internet, uma camada de borda na frente
  da origem, nenhum segredo no front, SPA estática por padrão.
- **Serviços, não um monólito**, num **monorepo com Turborepo** e um contrato único de tarefas
  para todas as linguagens.
- **Infraestrutura como código** em HCL com **OpenTofu**, segura por padrão.
- **Um grafo da arquitetura** que cresce com o código.
- Ferramentas **agnósticas ao agente**: funciona com Claude Code, Codex, Antigravity ou sem agente
  nenhum.

## Estado

**Desenho inicial.** O que existe hoje são os princípios e as decisões por trás deles. A
entrevista, os geradores, os checks e os módulos de infraestrutura estão sendo construídos; o
roadmap fica nas issues do repositório.

## Comece por aqui

- [Princípios](docs/pt-BR/principios.md): as regras com que todo projeto gerado começa, e por quê.
- [Decisões](docs/adr/README.md) (em inglês): por que o Quipu é construído assim.
- [Como contribuir](CONTRIBUTING.md) (em inglês)

## Licença

[Apache-2.0](LICENSE)
