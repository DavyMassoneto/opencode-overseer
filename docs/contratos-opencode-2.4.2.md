# Contratos do OpenCode 2.4.2 medidos na fase 0

Execução: `npm run test:live -- host-contract`, servidor privado `@opencode/cli` 2.4.2 em `127.0.0.1`, pasta de trabalho descartável sob o scratch aprovado, pai `vigia-test-parent` delegando ao filho `vigia-test-child`, filho bloqueado num script PowerShell liberado por pipe nomeado. Os identificadores e os caminhos foram removidos; os nomes de campo e a ordem foram preservados. Cada linha foi observada nessa execução, exceto onde diz o contrário.

## Como o plugin foi carregado

- `plugins: [{ "package": "<diretório instalado>" }]` carrega o pacote pelo **diretório** instalado; o log do servidor registra `msg="loading plugin" id="<diretório>"`. Estado: **observado**.
- `setup` roda uma vez por location, quando a location executa trabalho de modelo, não quando a sessão é criada. Estado: **observado** (ver "Duas locations").
- `ctx.location.directory` traz o diretório da location; `ctx.location.workspaceID` veio ausente em todas as instâncias. `ctx.location.project.{id,directory,canonical}` existe. Estado: **observado**.
- `ctx.app` traz `{ name: "cli", version: "2.4.2" }`. Estado: **observado**.

## Eventos por `ctx.event.subscribe`

Ordem observada na delegação (milissegundos relativos, base arbitrária):

```
 0  session.inbox.enqueued        item.type=user
15  session.execution.started
16  session.instructions.updated
16  session.inbox.delivered
23  session.step.started
133 session.tool.input.started   id=toolu_…
166 session.tool.input.ended
166 session.tool.called          id=toolu_…, input, executed
167 hook execute.before          tool=subagent, codemode=false, sessionID, messageID, id
180 hook execute.after           status=completed, tool=subagent
197 session.created              parentID=<pai>, sessionID=<filho>
204 session.tool.progress        id=toolu_…
205 session.tool.success         id=toolu_…, content, executed
205 session.step.ended           finish=tool-calls, tokens{input,output,reasoning,cache{read,write}}, cost
```

O filho recebeu a mesma sequência inicial (`inbox.enqueued` → `execution.started` → `instructions.updated` → `inbox.delivered` → hook `context` → `step.started` → `tool.input.started/ended` → `tool.called` → `execute.before`) e depois, para o shell em primeiro plano:

```
shell.created        info.id=sh_…, info.status=running, info.time.started=<epoch ms>, info.shell, info.command, info.cwd
session.tool.progress id=toolu_…, metadata.shellID=sh_…
hook execute.before   tool=shell, id=toolu_…, codemode=false, background ausente
shell.exited          id=sh_…, status=exited, exit=0
hook execute.after    status=completed
session.tool.success  id=toolu_…, executed
session.step.ended    finish=tool-calls
```

- `session.tool.progress.data.metadata.shellID` liga o processo à tripla: **observado**. O mesmo `metadata` **não** aparece na parte de contexto devolvida por `ctx.session.context()`.
- `session.shell.started` / `session.shell.ended` não foram emitidos para o shell do tool direto nesta execução: **ausente** (não usar como início da chamada).
- `shell.deleted` não ocorreu: **ausente**.
- `session.idle`: **ausente** em duas execuções (nenhum evento em nenhuma sessão ociosa). `session.status` também: **ausente**.
- `session.usage.updated` e `session.usage.recorded` não foram inscritos/medidos nesta rodada: **não exercitados** (os tipos existem na união do cliente).
- `permission.asked`, `session.compaction.*`, `session.inbox.cancelled`, `session.deleted`, `session.moved`, `session.text.delta`: **não exercitados** na fase 0 (o cenário não os provocou); os tipos existem e foram assinados.
- Ao parar o servidor: `location.shutdown` uma vez por instância, depois o cleanup do plugin. Estado: **observado**.

## `ctx.session.context()` durante o bloqueio

Com o processo do filho bloqueado no pipe, `ctx.session.context({sessionID})` devolveu as mensagens da sessão e, para a chamada do shell, a **mesma parte** `tool` com o mesmo `id` (`toolu_…`) e `state.status === "running"`. Estado: **observado**.

- A parte `running` não traz `metadata.shellID`; o vínculo com o processo vem do evento `session.tool.progress`.
- `ctx.session` é o `Pick` esperado: `get`, `list`, `context`, `synthetic`, `prompt`, `generate`, `interrupt`, `move`, `compact`…; sem `message.*`, `active` ou `background`. Estado: **observado** (tipos) e compatível com o uso acima.

## Delegação nativa (`subagent`)

- O tool `subagent` do pai **retorna antes de o filho terminar**: `execute.after status=completed` às 180 ms e o filho criado às 197 ms; o processo do filho só nasceu ~1,8 s depois. Estado: **diferente do desenho** (o desenho supunha o pai bloqueado enquanto o filho trabalho; o pai fica **idle**).
- Consequência medida: no hook `experimental.idle` do pai, `background` lista `[{ kind: "subagent", childSessionID, agent, description }]` com o filho ainda executando. Estado: **observado**.
- `ctx.session.get({sessionID}).parentID` do filho devolve o pai. Estado: **observado**.

## Sintético

- `ctx.session.synthetic({sessionID: <pai idle>, id: "msg_…", text, description, delivery: "steer", resume: true})` chamado **de dentro do hook `experimental.idle`** foi admitido: na sequência, `session.inbox.enqueued` (`item.type=synthetic`) → hook `context` → `session.execution.started` → `session.inbox.delivered` → `session.step.started` → `session.text.ended` → hook `experimental.idle`. O pai ocioso voltou a chamar o modelo com o filho ainda executando o shell. Estado: **observado**.
- Repetir a mesma chamada com o **mesmo `id`** não gerou erro e não criou uma segunda entrada: uma única `session.inbox.enqueued` para aquele `msg_`, e o passo seguiu normalmente. Estado: **observado** (idempotência por `id`).
  Ressalva registrada: o sintético foi admitido 756 ms **antes** de o processo do shell existir; o filho já estava executando o tool shell e o processo continuava bloqueado quando a resposta do pai terminou. O caso "processo já bloqueado no instante da admissão" não foi reproduzido exatamente.

## Hook `context`

- `ctx.session.hook("context", cb)` recebe `{sessionID, agent, model, system, messages, options, tools}`.
- `system[].metadata.experimental.instructions` traz entradas `{ key, text }`. O texto do `AGENTS.md` da location (com um canário inequívoco) **apareceu** no `text` de uma entrada; o `key` foi `core/instructions` em todas as observações — **não** o caminho do arquivo. Estado: **texto observado, proveniência por arquivo ausente**.
- O hook dispara a cada requisição ao modelo, inclusive no passo seguinte ao sintético e no filho.

## Inferência stateless

- `ctx.experimental.generate.text({ model: { providerID: "omniroute", id: "cc/claude-haiku-5-5" }, prompt }, { signal })` falhou com `Generate.ModelNotFoundError` ("Model not found: omniroute/cc/claude-haiku-5-5"), embora `session.prompt` use esse mesmo modelo com sucesso e `opencode models --standalone` o liste. Estado: **diferente do desenho** para a rota configurada.
- A mesma chamada com um modelo do catálogo embutido (`opencode/…-free`) foi aceita e falhou depois, no provedor, com `Generate.ProviderRequestError` ("Free usage limit reached…"). Ou seja: o endpoint funciona e devolve erro de provedor categorizado, mas não resolve um modelo vindo do bloco `providers` da configuração. Estado: **observado**.
- Um modelo inexistente devolve `Generate.ModelNotFoundError`. Estado: **observado**.
- Nenhuma sessão auxiliar foi criada por essas chamadas. Estado: **observado** (a lista de sessões não mudou).
- O retorno é `{ text }`; não há uso/custo. Estado: **compatível com os tipos**; não há telemetria por chamada.

## `ctx.model.list`

- Devolveu `{ location, data }` com modelos visíveis ao seletor; a amostra registrada começou pelos modelos do provedor embutido `opencode`. A lista **não** serviu para provar a presença do modelo configurado. Estado: **diferente do esperado** como catálogo de validação; usar `models`/`provider` do servidor para conferir o catálogo efetivo.

## Duas locations e reload

- Uma sessão criada com `location.directory` diferente só gerou **nova instância do plugin** quando executou trabalho de modelo nessa location (`setup` com `location` = o segundo diretório). Estado: **observado**.
- `client.location.reload()` encerrou as instâncias (`location.shutdown`, depois o cleanup) e rodou `setup` de novo para as duas locations, com novos identificadores de instância. Estado: **observado**.
- Eventos continuaram chegando a todas as instâncias inscritas; a rota por `location` do evento precisa do `location.directory` do próprio evento.

## O que a fase 0 não mediu

- `permission.asked/replied` e a política efetiva de negação no servidor.
- Compaction real, interrupção, exclusão e movimento de sessão.
- Promoção de shell para background e `session.tool.success` com `metadata.status === "running"`.
- Categoria de erro para credencial inválida (401/403) e para aborto por `signal`.
- Custo/tokens por chamada de `generate.text`.

## Fase 1 — o que o mecanismo A acrescentou de medição

Execução: `npm run test:live -- foreground-` (quatro arquivos, limiar de 2 s na configuração de teste; 6 s no caso de recarga). Identificadores e caminhos removidos; nomes de campo preservados.

- **O evento `session.synthetic` não é entregue ao plugin.** Nenhum registro de `session.synthetic` apareceu em nenhuma execução (fase 0 e fase 1). A mensagem sintética é observável como `session.inbox.enqueued` com `data.item.type === "synthetic"`, `data.inboxID` e `data.item.payload.{text,description,metadata}`, seguida de `session.inbox.delivered` com o mesmo `inboxID`. Estado: **ausente** para o evento; **observado** pelo inbox.
- **Entrega a partir de um timer, fora de hook.** `ctx.session.synthetic({sessionID, id, text, description, metadata, delivery: "steer", resume: true})` chamado do retorno de um `setTimeout` do plugin acordou o pai ocioso e ele respondeu, com o filho ainda bloqueado no pipe. Estado: **observado** (`foreground-delivery`).
- **A tripla pode vir do fluxo de eventos.** `session.tool.input.started` traz `data.{sessionID, assistantMessageID, id, name}`; `session.tool.called` traz `data.{sessionID, assistantMessageID, id, input, executed}` sem o nome da ferramenta; `execute.before` traz `tool`, `codemode` e `input`. Com os três, `(childID, messageID, callID)` e o nome fecham sem depender do hook chegar primeiro. Estado: **observado**.
- **`shell.created.data.info.id` e `session.tool.progress.data.metadata.shellID` coincidem** (`sh_…`) e o relógio é `shell.created.data.info.time.started`. Estado: **confirmado** em fase 1.
- **`ctx.session.context()` mostra a mesma parte `running`** durante o bloqueio, com o `id` da chamada. Estado: **confirmado**.
- **Recarga.** `client.location.reload()` encerra as instâncias (`location.shutdown`, cleanup) e reexecuta `setup`; uma chamada aberta antes da recarga não é rearmada e uma chamada nova depois dela avisa normalmente. Estado: **observado** (`foreground-lifecycle`).
- **Pai excluído.** Apagar a sessão pai antes do vencimento produziu zero avisos. Estado: **observado**; não foi distinguido se o silêncio veio do cancelamento pelo evento ou da confirmação que devolveu 404.
- **Não produzido nesta fase:** promoção de shell em primeiro plano para background (`session.tool.success` com `metadata.status === "running"` e o mesmo `shellID`); permissão pendente por mais tempo que o limiar seguida de processo curto (`ask` aprovado `once`); interrupção da sessão filha; delegação em dois níveis (o modelo de teste não delegou de novo a partir do filho) e Code Mode ao vivo (fechado por decisão 2, coberto só no redutor).
- **Diagnóstico de carga do plugin.** Com `plugins: [{ "package": "<diretório>" }]` o servidor registra `msg="loading plugin"` e, quando o `setup` lança, `level=WARN message="failed to load plugin" plugin.id=davy121.vigia`. Não há outro canal do plugin para o teste.

## Fase 1 — lacunas fechadas (`foreground-gaps-*`)

Execução: `npm run test:live -- foreground-gaps` (cinco arquivos, cinco testes, limiar de 4 s; 6 s em interrupção e exclusão). Identificadores e caminhos removidos; ordem dos eventos preservada.

- **Profundidade de subagentes.** A causa de o filho não delegar de novo não era o modelo: a chamada `subagent` do filho falhou com `tool.execution`: "Subagent depth limit reached (1). Increase `experimental.subagent_depth` to allow nested subagents." Com `"experimental": { "subagent_depth": 2 }` na configuração de teste, o agente intermediário (`omniroute/cc/claude-haiku-5-5`) delegou ao neto na primeira tentativa. Estado: **observado**.
- **Promoção por timeout próprio.** Entrada do filho: `shell` com `timeout` de 1000 ms (menor que o limiar). Ordem observada no filho: `session.tool.input.started`, `session.tool.input.ended`, `session.tool.called`, `shell.created`, `session.tool.progress`, `session.tool.success`, `session.step.ended`, e o filho seguiu com novo passo do modelo até `session.execution.succeeded`. Não houve `shell.exited` (o processo continuou vivo). Campos do `session.tool.success`: `data.{sessionID, assistantMessageID, id, content, metadata, executed}`; `data.metadata.{status, truncated, shellID, pid}` com `status: "running"`. A promoção chegou **antes** de `shell.created.data.info.time.started + T`. Resultado: zero avisos. Estado: **observado**.
- **Permissão pendente.** Regra `shell` literal com efeito `ask`. Ordem: `session.tool.called`, `permission.asked` (`data.{id, sessionID, action: "shell", resources, ...}`, com `sessionID` do filho), `permission.replied` só depois da resposta `client.permission.reply({sessionID, requestID, decision: "once"})`; `shell.created` do processo curto veio **depois** de `permission.replied`, seguido de `session.tool.progress`, `shell.exited` (`status: "exited"`) e `session.tool.success` com `metadata.status: "completed"`. Marco de tempo: o aviso real de outra fixture iniciada depois de `permission.asked` chegou mais de T depois do evento. Zero avisos para a chamada com permissão. Estado: **observado**.
- **Interrupção.** `client.session.interrupt({sessionID: filho})` devolveu `{interrupted: true}`. Ordem: `session.tool.failed`, `session.step.failed`, `session.usage.updated`, `session.execution.interrupted` (`data.reason: "user"`), `shell.exited` (`status: "killed"`). A interrupção chegou antes do limiar; zero avisos. Estado: **observado**.
- **Dois níveis.** Raiz → intermediário → neto bloqueado: um aviso, entregue ao intermediário, com o `id` do neto no texto; zero na raiz e zero no neto. Estado: **observado**.
- **Pai excluído.** `client.session.remove` do pai produziu, nesta ordem: `session.deleted` (pai), `session.tool.failed`, `session.step.failed`, `session.execution.interrupted` (`reason: "user"`), `session.deleted` (filho), `shell.exited` (`status: "killed"`). Ou seja, excluir o pai **exclui o filho, interrompe a execução e mata o processo**; os três sinais chegaram antes do vencimento (mais de 500 ms de folga). Estado: **observado**. O cancelamento só por evento de exclusão do pai não é separável aqui, porque o filho e o processo somem junto; o que o teste prova é que nenhum caminho chegou ao vencimento com a chamada viva.
