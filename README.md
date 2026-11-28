# @davy121/opencode-vigia

Server plugin for OpenCode v2. Two independent mechanisms, one destination: the immediate parent session of a subagent.

> Vigia gives the agent that delegated a task timely evidence that a child call keeps blocking its execution or that the delegated work has drifted from the objective. The parent decides whether to act; the child keeps its autonomy.

Both mechanisms send a synthetic message to the session that delegated the work — never a user message, never to the child, never as a message addressed to the user. An idle parent is woken by it; a busy parent reads it before its next model call. The child is not interrupted and does not see the notice.

The design is in [docs/especificacao.md](docs/especificacao.md), the architecture in [docs/architecture.md](docs/architecture.md), the measured host contracts in [docs/contratos-opencode-2.4.2.md](docs/contratos-opencode-2.4.2.md), the proposed text for orchestration instructions in [docs/integracao-orquestracao.md](docs/integracao-orquestracao.md) and the project rules in [AGENTS.md](AGENTS.md).

Requires OpenCode v2 with `@opencode/plugin` and `@opencode/schema` 2.4.1 or later; the behaviour was measured on a 2.4.2 server.

## Out of scope

Running commands on request, watching the lines a command prints, a general memory, a dashboard, productivity accounting, changing the worker's model, blocking tools, taking over the work, or publishing status to the user automatically. No MCP, no TUI, no new tool, no own shell, no permanent subprocess, no dependency on the Monitor, no state recovered across loads and no coordination between services.

## Install

```sh
opencode plugin add @davy121/opencode-vigia
```

## Configuration

```jsonc
{
  "plugins": [
    {
      "package": "@davy121/opencode-vigia",
      "options": { "foreground": { "thresholdSeconds": 60 } },
    },
  ],
}
```

`options` omitted means no override. A value with the wrong type or outside the accepted range disables the mechanism it belongs to, and an unknown key at the root stops the plugin until it is fixed; the failure mode is silence, never a different value quietly in place of yours. The plugin does not write to your configuration.

## What the parent receives

### A long foreground call

A child session runs a `shell` tool call directly, in the foreground: not through Code Mode, not with `background: true`. When the process has been running for `foreground.thresholdSeconds` and the call is still running at that moment, the child's parent receives one notice.

At the deadline the plugin asks the server once for the child's current parent and for the call's part; it delivers only if the parent is the same one it recorded and the part is still `running`. Terminal results, process exit, a move to the background, interruption, the child going idle, the deletion of the child or of the parent, and the unloading of the plugin all cancel the watch before the deadline.

The texts are fixed and written in Portuguese:

- description: `Vigia: shell longo do subagente`
- text: `Filho <id>: shell em primeiro plano havia <N> s às <hora UTC>. Operação: <classe>.`

For example: `Filho ses_child: shell em primeiro plano havia 2 s às 05:30:00Z. Operação: shell.`

`N` is the whole number of seconds between the start of the process and the notice, and the time is UTC. The class is read from the form of the command and is one of `espera explícita`, `acompanhamento de CI`, `teste/build`, `instalação` or `shell`. The command, its output, its paths and its environment never appear in the notice or in its metadata. The text is capped at 240 characters. A call produces at most one notice, and the message ID is derived from the parent, the child, the message and the call, so delivering the same notice again does not add a second message.

### A possible deviation (review)

With `review.model` set, a judge model reads a window of the child's work and the parent receives a notice only when the judge reports a possible deviation with evidence. The rest of the time the review is silent.

A window closes on the first finished step that brings the child to `review.workTokens` estimated new tokens or `review.toolCalls` finished tool calls since the last cut; when the child goes idle, it closes if at least one finished tool call is not yet in a window. When a new instruction replaces the delegation, a window closes first for the finished tool calls of the old delegation that were not yet in a window, and that window is judged against the old delegation. A frozen window is judged once, and at most one judge call is in flight per child. The judge receives the delegation (the initial one and the latest), the instructions the child received and the window's events: for each event the tool name, the input, the status, the head and the tail of the output and the assistant text, with obvious secret patterns removed before truncation and the whole prompt bounded by `review.maxPromptBytes`.

The notice is built by the plugin, in Portuguese, from a validated judgement:

- description: `Vigia: revisar trabalho delegado`
- text: `Vigia: possível desvio`, the child session ID, the fixed label of the finding code — one of `scope`, `constraint`, `repeat`, `verification` — followed by the judge's reason as an untrusted, escaped and redacted quotation, and the real message IDs behind the evidence.

The judge never writes the notice. The notice is capped at 600 characters; every evidence message ID is kept and only the already redacted and escaped quotation is shortened, never in the middle of an escape. A second, different deviation of the same code with other evidence can be reported; a duplicate is dropped. After `review.maxNoticesPerObjective` notices for one child and one objective, no further judge call is made for that objective.

A judgement with no finding — `clear`, `insufficient`, an unreadable answer or a failure — produces no message.

## Options

```jsonc
{
  "plugins": [
    {
      "package": "@davy121/opencode-vigia",
      "options": {
        "foreground": { "enabled": true, "thresholdSeconds": 120 },
        "review": { "model": "<providerID>/<modelID>", "workTokens": 40000 },
      },
    },
  ],
}
```

| Option | Type | Default | What an invalid value does |
| --- | --- | --- | --- |
| `foreground.enabled` | boolean | `true` | another type disables the foreground notice |
| `foreground.thresholdSeconds` | integer, seconds, from 1 to 2147483 | `120` | zero, a fraction, a negative number, more than 2147483 or another type disables the foreground notice |
| `review.enabled` | boolean | active only with a valid `review.model`; omitted with a valid model means active | another type disables the review |
| `review.model` | string `providerID/modelID`, split at the first `/` | none | omitted leaves the review inactive; malformed or not in the server's catalog leaves it inactive, with one local diagnostic, and no fallback to another model |
| `review.workTokens` | positive integer | `40000` | disables the review |
| `review.toolCalls` | positive integer | `80` | disables the review |
| `review.maxPromptBytes` | positive integer, UTF-8 bytes of the whole prompt | `16384`; the smallest value approved between `16384` and `49152` becomes the default | a type or range error disables the review |
| `review.maxNoticesPerObjective` | positive integer | `3`, per child and objective | disables the review |

Setting `review.model` is the authorization to send the delegation text, the instructions the subagent received and bounded, secret-redacted excerpts of the subagent's tool inputs and outputs to that model, even when it is on a different route from the subagent's. Redaction is best effort: obvious secret patterns are removed, before truncation, but no filter is complete. Configure it only if you accept that this content reaches that model.

## Limits

- Without `review.model` there is no review; the foreground notice works on its own.
- Nothing is re-armed after a reload or a restart. A call that was already running is not watched, and the counters start again from zero with the next events.
- The parent is not pre-empted. A notice is read before the parent's next model call and can wake an idle parent; it does not interrupt a running one.
- A notice reports a duration or a possible deviation. Neither is a diagnosis, and neither says what to do.
- The review is retrospective: it cannot prevent an action that already happened.
- The plugin never interrupts the child, never changes its model and never executes commands.
- Where the parent or the running call cannot be confirmed, the plugin stays silent.
- Delegation depth is OpenCode's own: with the default `experimental.subagent_depth` a child cannot delegate again.

## Review status

<!-- REVIEW-STATUS: filled by the maintainer after the replay evaluation -->

## Development

```sh
npm ci
npm run validate
```

`validate` runs Biome, the type checker and the Vitest suite. Tests are real: no mocks, no fakes and no fake timers, and every verification also includes an input that must be rejected.

```sh
npm run test:live
```

The live suite is not part of `npm test`. It starts a private OpenCode 2.4.2 server on loopback from the `@opencode/cli` development dependency, with the real model credential read read-only from the local OpenCode store, and it fails closed instead of falling back. Each run builds its own roots under `VIGIA_TEST_SCRATCH` (default: a folder in the operating system's temporary directory) and compares them to a manifest before the first write.

## Releases

Every push to `main` runs the checks, then the release workflow computes the next version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag with [git-cliff](https://git-cliff.org), updates `package.json` and `CHANGELOG.md`, publishes to npm, pushes the tag and creates the GitHub release. `feat` bumps the minor and `fix`/`perf` bump the patch; other types do not release. The first release is `v0.1.0`.
