# Arquitetura do Overseer

O Overseer dá ao agente que delegou uma tarefa evidência oportuna de que uma chamada do filho continua bloqueando sua execução ou de que seu trabalho se afastou do objetivo. O pai decide se age; o filho mantém sua autonomia.

Plugin de servidor do OpenCode v2, pacote `@davy121/opencode-overseer`, ID `davy121.overseer`, entrada `src/entry.ts`. Um processo do servidor pode carregar o plugin em mais de uma location; cada instância tem seu próprio ciclo `setup`/cleanup e escuta os próprios eventos.

## Os dois mecanismos

- **A — fato determinístico.** Um shell em primeiro plano de uma sessão filha, iniciado a partir de `shell.created` e associado à chamada pela tripla `(childID, messageID, callID)` e pelo `shellID`, arma **um** prazo. Ao vencer, o plugin confere uma vez o pai atual e a mesma parte `running` e, se ainda valer, entrega um aviso ao pai imediato.
- **B — julgamento.** O plugin mede trabalho por filho e por objetivo (tokens novos e chamadas concluídas), fecha uma janela, envia a janela a um modelo juiz por `ctx.experimental.generate.text` e transforma um achado válido em aviso, com deduplicação e circuito de falhas em memória.

Os dois compartilham o destino (pai imediato) e a entrega por `ctx.session.synthetic`, não um fluxo único de gatilho. A não dispara B. O aviso de shell está implementado em `src/modules/foreground/` e verificado em servidor real; do aviso de revisão existe, no código, a medição de trabalho em `src/modules/review/internal/work/`.

## Pastas

- `src/entry.ts` declara o plugin; `src/index.ts` é o barrel público.
- `src/composition/` monta e encerra as partes a partir de `Plugin.Context`, inclusive o `AbortController` da carga. É o único lugar que conhece todos os módulos.
- `src/modules/` guarda o núcleo, sem SDK: dono das chamadas, dos prazos, das janelas, do contrato do juiz e da deduplicação.
- `src/integration/opencode/` traduz eventos e hooks em observações normalizadas, resolve identidade e entrega sintéticos. O adaptador de inferência não recebe capacidade de agir em sessões.
- `src/modules/*/public/` é a fronteira que o replay e os testes de núcleo consomem; `internal/` não é importado de fora do módulo.
- `tests/fixtures/` é o harness descartável; `tests/integration/` contém só testes, com e sem modelo.

Um barrel `index.ts` por pasta; imports entre áreas pelo alias `#overseer/*`; dentro da área, relativo. O núcleo não importa `@opencode/plugin`.

## Fronteiras

O plugin não escreve em disco, não abre subprocesso, não lê banco de dados e não guarda estado entre cargas. Não há MCP, TUI, tool nova, shell próprio, subprocesso permanente, painel, coordenação entre serviços nem dependência do `@davy121/opencode-monitor`. O Monitor observa linhas de comandos que o agente escolhe executar; não é a sede para supervisão de delegações.

Cada instância pertence à sua location. Antes de avisar, o plugin confere pai, parte e geração; em dúvida, silêncio. Após reload ou restart nada é rearmado.

## Contrato do host

O que o plugin recebe do OpenCode 2.4.2 está medido em `docs/contratos-opencode-2.4.2.md`, com o que é observado, ausente ou diferente do desenho. Duas divergências registradas ali receberam decisão: o tool `subagent` nativo devolve antes de o filho terminar e o pai fica ocioso, como o desenho previa; e `ctx.experimental.generate.text` falha apenas dentro do `setup`, antes de os providers da configuração serem registrados, e funciona depois do evento `model.updated` — por isso nem o juiz é chamado nem `review.model` é conferido no `setup`, e sim quando a primeira revisão vence, com nova conferência depois de `model.updated`. O sinal de ociosidade vem do hook `experimental.idle`, porque o evento `session.idle` não chega ao plugin.

## Harness de teste

Cada execução ao vivo usa uma pasta nova sob o scratch aprovado, com ambiente montado por allowlist, um manifesto de caminhos conferido por um processo de preflight antes da primeira escrita, `serve --hostname 127.0.0.1 --port <porta própria>` e `GET /api/info` comparado ao manifesto antes de qualquer POST. A credencial ativa é lida em modo somente leitura pelo controlador e passada apenas como variável de ambiente do servidor de teste. O plugin de teste `tests/fixtures/contract-probe` (fora do tarball) grava o que a API do plugin entrega; o tarball publicado não contém testes, fixtures nem o probe.
