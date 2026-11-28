# Legibilidade

- Uma função faz uma coisa, com nome que diz o que ela devolve ou faz, sem abreviação.
- O corpo de controle de fluxo fica em linhas separadas, sempre com chaves.
- Ternário só para expressão muito pequena; quando o `if` lê melhor, use o `if`.
- Nomes de domínio em inglês no código (`child`, `objective`, `look`, `notice`, `deadline`); texto ao usuário em português.
- Sem comentário de código. Se a intenção não está clara no nome e na estrutura, o problema é o nome ou a estrutura.
- Arquivos curtos, pastas coesas; constantes e textos fora do corpo da implementação.
- Nenhuma duplicação de texto de aviso: rótulo, descrição e template vivem em `constants.ts` do módulo que os usa.
- Um barrel por pasta, com apenas `export *` ou `export { default as Name }`.
