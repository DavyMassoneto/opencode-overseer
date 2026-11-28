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
