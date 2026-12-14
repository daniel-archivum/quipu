# Princípios do Quipu

> Idiomas: [English](../en/principles.md) · **Português (Brasil)** · [Español](../es/principios.md)
>
> A versão em inglês é a referência. Quando as traduções discordarem, vale o inglês, e a
> discordância é um bug.

Estas são as regras com que todo projeto nascido do Quipu começa. Cada regra traz o **porquê**,
porque regra sem motivo é pulada na primeira vez que incomoda. Uma regra só é real quando um
**check** a verifica; as linhas "Verificado por" dizem qual. Checks que ainda não existem estão
marcados como *(planejado)*.

## 1. A documentação descreve o código

1. Toda afirmação em `architecture/` descreve o que está no código, verificado na fonte. Nunca o
   que outro documento diz que o código faz.
   *Por quê:* documentação copiada de documentação diverge em silêncio, e documentação errada é
   pior que nenhuma: quem lê confia nela.
2. Afirmação que não dá para verificar no código (um passo manual num servidor, um número medido
   uma vez) é **datada** e **marcada** como tal.
3. **Intenção** e **estado** são coisas diferentes. Uma decisão tomada na entrevista, antes de
   existir código, é `planejada`. Ela vira `verificada` quando aponta para código que resolve.
   *Verificado por:* o grafo da arquitetura *(planejado)*.
4. Plano e investigação moram em **issues**, não em arquivos. Arquivos guardam o que existe.

## 2. Decisões e regras de negócio são registradas separadamente

| | ADR | Regra de negócio (RN) |
|---|---|---|
| Responde | por que a solução técnica é esta | o que o negócio exige |
| Quem decide | engenharia | o negócio (cliente, produto) |
| Ciclo de vida | imutável; decisão que mudou ganha ADR novo que supersede o antigo | vigente; versionada, muda quando o negócio muda |
| Forma | contexto, decisão, consequências | `RN-012`: enunciado, motivo, dono, exceções + cenários Gherkin |

Toda RN tem pelo menos um cenário, e todo cenário tem um teste.
*Verificado por:* `br-coverage` *(planejado)*.

## 3. O desenvolvimento segue um pipeline, não improviso

| # | Etapa | Gate |
|---|---|---|
| 1 | **Issue** com o plano | issue ligada ao PR |
| 2 | **Destino da superfície**: toda rota, tabela, função, bucket ou serviço novo é declarado antes do código | superfície declarada |
| 3 | **Regra e contrato**: RN e cenário; contrato de API ou fila | `br-coverage`, validação de contrato |
| 4 | **Dados e segurança**: matriz CRUD por papel (com o motivo de cada célula) antes de qualquer tabela | matriz aprovada, depois medida |
| 5 | **Teste junto com o código**: mudou comportamento, o teste vai no mesmo commit | contrato de tarefas do Turborepo |
| 6 | **Documentação no mesmo PR** | drift por impacto |
| 7 | **Pull request**: bots avaliados, todo aviso ignorado justificado em comentário | checks obrigatórios verdes |
| 8 | **Merge: só humanos.** Agente nunca aprova nem mescla PR | revisão obrigatória |
| 9 | **Deploy só por CI**: stage automático, produção com aprovação | ambiente protegido |

Os gates **bloqueiam por padrão**. Rebaixar um gate para "só avisa" exige um ADR.
*Por quê:* gate que só reporta é ignorado quando o prazo aperta.

## 4. Monorepo com um contrato único de tarefas

1. Um repositório desde o primeiro commit: `apps/`, `services/`, `packages/`, `infra/`,
   `tooling/`. Transformar em monorepo depois custa muito mais do que começar com um.
2. **Todo workspace implementa as mesmas tarefas**, qualquer que seja a linguagem: `lint`,
   `typecheck` (se tiver tipos), `test`, `test:integration` (se tiver dependência externa),
   `security`, `build` (se gerar artefato). Workspaces que não são JavaScript ganham um
   `package.json` mínimo que delega para um executor em `tooling/`.
3. O CI roda só o que o PR afetou (`turbo run … --affected`), com `TURBO_SCM_BASE` apontando
   para a branch base. *Por quê:* sem isso, o CI não acha a branch base no checkout e roda tudo
   em silêncio.
4. **Testes protegidos** (fronteiras de segurança, autorização, contratos congelados) rodam
   sempre, fora do `--affected`.
5. Workspace sem tarefa `test`, ou com zero testes, reprova o PR.
   *Verificado por:* `quipu-check task-contract`.

## 5. Serviços, não um monólito

Separável por construção, granular por critério.

1. Cada serviço é um workspace próprio e tem **deploy independente**.
2. Um serviço **nunca importa código de outro serviço**; código compartilhado mora em
   `packages/`.
3. Cada serviço **é dono dos seus dados**. Outro serviço lê pela API ou por uma fila, nunca
   direto da tabela.
4. Os serviços conversam só por **contratos versionados** (OpenAPI para HTTP, AsyncAPI para
   filas) em `packages/contracts`.
5. Sem dependência em ciclo entre serviços.
   *Verificado por (2, 5):* `quipu-check boundaries`, para imports de JavaScript e TypeScript e
   dependências entre workspaces.
6. Todo serviço nasce com: health check, limite de memória e CPU, timeouts menores que os de
   quem o chama, consumidores idempotentes com retentativa e fila de mensagens mortas,
   rastreamento distribuído.
7. **Quando separar:** escala diferente, falha que não pode derrubar o resto, fronteira de
   segurança ou de dado sensível, linguagem diferente, equipe diferente, trabalho longo ou
   assíncrono. Um serviço por entidade de CRUD é antipadrão. Cada corte é um ADR com o seu
   critério.

## 6. Base de segurança (sempre ativa)

1. **Nenhuma porta aberta direto para a internet.** Negar por padrão. Só o proxy de borda recebe
   tráfego de fora; banco, fila, cache e painéis de administração nunca são públicos.
   - Na VPS, os serviços publicam porta só em `127.0.0.1`. *Por quê:* o Docker escreve as
     próprias regras de iptables e **passa por cima do ufw e do firewalld**; uma porta publicada
     em `0.0.0.0` fica exposta mesmo com o firewall "fechado".
   - SSH só com chave, sem login de root e, de preferência, não público (VPN ou túnel com
     autenticação).
   *Verificado por:* `quipu-check compose-ports`; uma exceção exige `# quipu: public-port ADR-nnnn`
   na linha, citando um ADR que exista.
2. **Uma camada de borda entre o usuário e a infraestrutura** sempre que possível (Cloudflare,
   CloudFront + WAF, Azure Front Door, Cloud Armor…): TLS, WAF, proteção contra DDoS, limite de
   requisições, origem escondida. A origem aceita tráfego **só da borda**; um túnel sem porta de
   entrada é o jeito mais simples.
3. **Nenhum segredo no front.** Tudo que vai para o navegador é público. Só vai para lá chave
   feita para ser pública. Três camadas: varredura de segredos antes do commit e no CI; lista
   permitida das variáveis expostas ao front; varredura do artefato gerado (`dist/`).
   *Por quê:* padrão do `.gitignore` deixa passar o nome real do arquivo; o scanner não.
   *Verificado por:* `quipu-check secrets` e gitleaks no CI; `quipu-check public-env`;
   `quipu-check dist-secrets` no `build` de todo app.
4. **Prefira SPA estática** quando o produto permitir: arquivos estáticos numa CDN, sem servidor
   de aplicação exposto, sem código de servidor onde um segredo possa vazar. O front nunca fala
   direto com um serviço interno. Quando SEO ou a primeira carga exigirem SSR, um gate extra
   verifica a fronteira entre servidor e cliente.
5. Tenant e identidade vêm da **sessão**, nunca do payload da requisição.
6. O CI faz deploy por **OIDC**, sem chave de longa duração; actions de terceiros fixadas por
   hash do commit; `permissions:` mínimas.
   *Verificado por:* `quipu-check actions-pinned`; `quipu pin-actions` faz a fixação.
7. Dependências varridas, lockfile obrigatório, SBOM gerado; imagens de contêiner mínimas, sem
   root, varridas.
8. Toda regra de segurança é **medida, não declarada**: um job agendado varre as portas expostas
   e tenta alcançar a origem direto. As duas coisas precisam bater com o estado declarado.

## 7. Infraestrutura como código com OpenTofu

1. A infraestrutura é escrita em **HCL** e executada com **OpenTofu**.
   *Por quê:* o OpenTofu é open source (MPL-2.0) e mantido pela Linux Foundation, enquanto o
   Terraform passou para a Business Source License em 2023; o OpenTofu criptografa o estado de
   forma nativa; e o HCL continua compatível com Terraform para equipes que já o usam.
2. Os módulos são **seguros por padrão**: a opção insegura não está disponível sem uma variável
   explícita e um ADR.
3. O estado é segredo: backend remoto, criptografado, com trava, acesso restrito, nunca no
   repositório.
4. Pipeline: no PR, `fmt`, `validate`, `tflint`, `tofu test`, checks de política e o **plan
   postado como comentário no PR**; no merge, `apply` em stage; `apply` em produção só com
   aprovação; um `plan` agendado abre uma issue quando a infraestrutura real diverge.
5. O OpenTofu provisiona máquinas, redes, DNS e borda; a configuração de dentro da máquina fica
   no cloud-init versionado ou numa ferramenta de gerência de configuração.

## 8. Agnóstico ao agente por construção

1. A inteligência mora no **repositório** (arquivos e scripts determinísticos), não num agente.
   Qualquer agente, ou uma pessoa sem agente, chega ao mesmo resultado.
2. `AGENTS.md` é o arquivo de instruções canônico. Arquivos específicos de agente (como
   `CLAUDE.md`) só o importam.
3. As skills usam o formato aberto Agent Skills (`SKILL.md`) em `.agents/skills/`, sincronizadas
   para a pasta de cada agente por um script.
4. A entrevista e os geradores são uma **CLI**; as skills dos agentes só conduzem a CLI.
5. **Nenhuma regra depende de hook de agente.** Os gates moram nos hooks do git e no CI; hooks de
   agente são aceleradores opcionais.

## 9. A documentação de arquitetura cresce com o código

Nenhuma ferramenta pronta garante isso: ferramentas de IA conseguem rascunhar a atualização, e
documentação gerada pode ser comparada no CI, mas nada bloqueia o merge quando a documentação
escrita à mão fica para trás. O Quipu faz isso com um mapa e um gate.

1. Todo documento de arquitetura está num **mapa de documentação** com o código que ele descreve.
   `quipu new service` e `quipu new app` criam o documento e a entrada no mapa.
   *Verificado por:* `quipu-check docs-map`: todo documento existe, todo glob ainda casa com um
   arquivo, todo serviço e app está descrito.
2. Em todo pull request, o check **Docs** lista os documentos cujo código mudou. Cada um é
   atualizado no mesmo PR, ou mantido de propósito com uma linha na descrição do PR:
   `docs-unchanged: <documento> — <motivo>`. Sem uma das duas, o merge fica bloqueado.
   *Por quê:* sem o motivo, quem revisa não distingue "decidiu não atualizar" de "não viu".
   *Verificado por:* `quipu-check docs-drift`, com um comentário fixo no PR.
3. As referências a código (`caminho`, `caminho:linha`, `caminho::simbolo`) resolvem. Prefira
   `caminho::simbolo`: as linhas se deslocam e a referência continua "resolvendo" no lugar errado.
   *Verificado por:* `quipu-check doc-refs`.
4. **Check verde não é revisão feita.** O check compara caminhos, não significado. Antes de
   fechar o PR, releia o fluxo procurando afirmações de estado ("ainda não", "hoje é zero") e
   contratos que a mudança tornou ambíguos.
5. Um agente pode rascunhar as atualizações (skill `docs-update`), mas quem decide é uma pessoa.

## 10. O manual do usuário faz parte do produto

1. Toda funcionalidade que o usuário vê está registrada em `product/features.json` com
   `"audience": "user"` e tem uma **seção do manual** em cada idioma do manual. O
   `quipu new feature` cria as duas coisas.
   *Verificado por:* `quipu-check manual-coverage`: funcionalidade nova sem seção bloqueia; a que
   já estava sem seção antes da mudança só gera aviso.
2. Cada seção está ligada ao código que descreve, e o mesmo gate Docs pede que ela seja
   atualizada ou justificada quando esse código muda.
3. É escrito para quem usa o produto: o que é; cenários com pré-condições por extenso, passo a
   passo e resultado esperado; alertas; solução de problemas. Sem código e sem jargão técnico.
   *Verificado por:* `quipu-check manual-style`.
4. **Alertas** são comportamento intencional. Um defeito real nunca é alerta: vai para
   **Solução de problemas** e vira uma issue. *Por quê:* avisar todo usuário sobre um bug que ele
   talvez nunca encontre faz o produto parecer menos confiável do que é.
5. Uma seção por funcionalidade, com front matter, para que uma pessoa ou um assistente que
   responde dúvidas busque exatamente a seção de que precisa.

## 11. Repositórios existentes adotam em degraus

Regra que reprova no primeiro dia é desligada no segundo. Um repositório que já tem código adota o
Quipu sem mover esse código ([ADR-0010](../adr/0010-adopt-existing-repositories-with-a-baseline.md)).

1. A adoção **não altera código existente**: acrescenta arquivos, um bloco marcado nas instruções
   para agentes e um manifesto que permite desfazê-la com exatidão. *Verificado por:*
   `quipu adopt --undo`.
2. O que os arquivos afirmam vira configuração; o que o Quipu deduz vira **pergunta** para uma
   pessoa. *Por quê:* uma dedução errada gravada como configuração é um fato errado em que todos
   confiam.
3. Os problemas de hoje vão para uma **linha de base**: eles avisam, um problema novo bloqueia. A
   linha de base **só encolhe**. *Verificado por:* `quipu-check baseline`, que bloqueia um item
   acrescentado sem ADR.
4. Cada **nível** de adoção (observar, proteger o novo, documentação viva, completo) é um ADR do
   projeto. O nível 3 é o mesmo gate de um projeto que nasceu com o Quipu.
