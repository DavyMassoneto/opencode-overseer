# Responsabilidade

- `composition` monta e encerra; não decide regra de negócio.
- `modules` possui o estado e as decisões; não importa `@opencode/plugin` nem fala HTTP.
- `integration/opencode` traduz, resolve identidade e entrega; não calcula prazo nem julga trabalho.
- O núcleo não executa shell, não escreve em disco, não lê banco e não cria sessão auxiliar.
- O hook registra identidade e nada mais: não muta a entrada, não espera I/O e não captura o comando.
- Um módulo não importa `internal/` de outro; a comunicação passa por `public/`.
- Falha de B não para A; falha de A não impede B de registrar trabalho.
- Em dúvida sobre identidade, ownership ou estado atual, a resposta é silêncio.
