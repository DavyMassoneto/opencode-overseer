# Tipagem

- TypeScript estrito, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noEmit`; sem `any`, `unknown`, `Record`, assinatura de índice, asserção, cast, `as const`, `satisfies` ou type guard declarado à mão.
- Tipos e interfaces moram em `types.ts` da pasta; união, interseção, tupla e função ficam em alias nomeado, nunca inline.
- A fronteira valida: dado externo (JSON de arquivo, resposta HTTP, opção do usuário, payload de hook) entra por schema em `schemas.ts` e sai tipado. Nada de `JSON.parse` solto.
- Tipos do SDK não atravessam a fronteira pública de um módulo: `public/` expõe tipos próprios.
- Um tipo derivado da biblioteca é permitido (`Parameters<…>`, `typeof Schema.Type`); um tipo inventado para escapar do compilador não é.
- Predicado que devolve booleano chama-se `isX` ou `hasX` e mora em `predicates.ts`.
