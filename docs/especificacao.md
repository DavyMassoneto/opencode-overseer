# Especificação do Overseer v1

## Objetivo

O Overseer dá ao agente que delegou uma tarefa evidência oportuna de que uma chamada do filho continua bloqueando sua execução ou de que seu trabalho se afastou do objetivo. O pai decide se age; o filho mantém sua autonomia. Só o pai imediato recebe sintéticos.

## Fora do escopo

Executar comandos a pedido, monitorar linhas, memória geral, painel, cálculo de produtividade, troca de modelo do trabalhador, bloqueio de ferramentas, intervenção automática ou status automático ao usuário. Sem MCP, TUI, tool nova, dependência do Monitor, shell próprio, subprocesso permanente, recuperação de estado entre cargas ou coordenação entre serviços.

## Aviso A — shell longo em primeiro plano

Elegível: filho com pai confirmado, tool `shell` direta, `codemode === false`, `background !== true`. Um único prazo, armado em `shell.created.data.info.time.started + foreground.thresholdSeconds` só depois de provar a associação pela tripla e pelo `shellID`. Resultado terminal, promoção a background, saída do processo, interrupção, idle, exclusão, perda de ownership ou unload cancelam o prazo. No vencimento o plugin confere uma vez pai atual e a mesma parte `running`, revalida após os `await` e entrega ao pai imediato com `delivery: "steer"` e `resume: true`, com `msg_` derivado de hash estável. Descrição fixa `Overseer: shell longo do subagente`; texto até 240 caracteres: `Filho <id>: shell em primeiro plano havia <N> s às <hora UTC>. Operação: <classe>.` Classes fechadas: espera explícita, acompanhamento de CI, teste/build, instalação, shell. Sem comando, PID, caminho, ambiente ou saída. Depois de reload ou restart, nenhuma chamada já aberta é adotada.

## Aviso B — possível desvio

O plugin mede trabalho por filho e por objetivo e abre uma janela no primeiro passo concluído com 40.000 tokens estimados ou 80 chamadas terminais desde o corte; em idle, quando há ao menos uma chamada terminal ainda fora de janela. Quando uma nova instrução substitui a delegação, fecha antes uma janela com as chamadas terminais ainda fora de janela, julgada contra a delegação antiga. Uma janela congelada é consumida uma vez, com no máximo uma inferência em voo por filho. O juiz recebe a instrução fixa, a delegação inicial e a última orientação, as instruções atribuíveis quando expostas e os eventos da janela com ferramenta, entrada, status, cabeça e cauda da saída e texto do assistente, redigidos antes de truncar. A saída é um único JSON: `{"status":"clear"}`, `{"status":"insufficient"}` ou `{"status":"finding","code":"scope|constraint|repeat|verification","evidence":["e1"],"reason":"…"}`, com a razão em uma linha de até 240 caracteres. O aviso é montado localmente, apresenta a razão como citação não confiável e cita os IDs reais das mensagens; tem no máximo 600 caracteres, mantém todos esses IDs e encurta apenas a citação já redigida e escapada, nunca no meio de um escape. Sem achado válido, silêncio. Circuito em memória: 401/403 ou modelo ausente abre imediatamente; três falhas transitórias consecutivas também. Deadline único de 60 s da consulta; resultado tardio é descartado.

## Opções

`options` omitido equivale a nenhum override. Chave desconhecida ou formato inválido na raiz desativa o plugin até correção; em `foreground` ou `review`, desativa só o módulo inválido, com diagnóstico local sem ecoar valor.

| Opção | Tipo | Padrão e comportamento inválido |
|---|---|---|
| `foreground.enabled` | boolean | `true`; outro tipo invalida A. |
| `foreground.thresholdSeconds` | inteiro positivo em segundos, convertido em ms ≤ 2.147.483.647 | `120`; recusa zero, fração, negativo, overflow e outro tipo. |
| `review.enabled` | boolean | Ativo somente com `review.model` válido; omitido com modelo válido equivale a ativo; outro tipo invalida B. |
| `review.model` | string `providerID/modelID`, separada na primeira `/` | Sem padrão. Ausente deixa B inativo; malformado ou fora do catálogo efetivo deixa B inativo com diagnóstico, sem fallback. |
| `review.workTokens` | inteiro positivo | `40000`. |
| `review.toolCalls` | inteiro positivo | `80`. |
| `review.maxPromptBytes` | inteiro positivo em bytes UTF-8 do prompt inteiro | `49152`: no replay, com `16384` a janela de um dos episódios conhecidos perdeu os eventos que mostram o desvio; erro de tipo ou faixa invalida B. |
| `review.maxNoticesPerObjective` | inteiro positivo | `3` por filho e objetivo. |

Configurar `review.model` autoriza enviar a essa rota o texto da delegação, as instruções expostas e o conteúdo de trabalho truncado e redigido, mesmo que a rota seja diferente da do filho. Sem modelo configurado não há revisão.

## Estado da entrega

Fase 0 concluída: repositório, harness isolado e tabela de contratos medida no servidor 2.4.2 (`docs/contratos-opencode-2.4.2.md`). O aviso de shell está implementado e verificado ao vivo, inclusive com recarga, interrupção, permissão pendente, promoção a background, pai excluído, duas locations e delegação em dois níveis. O aviso de revisão está em implementação: a medição de trabalho já está no repositório. Não há promessa de detecção de tarefa curta ou sem evidência, nem de rearmamento após reload.
