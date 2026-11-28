# Desempenho

- O leitor de eventos é rápido e sem I/O: normaliza e enfileira. Inferência, entrega e qualquer `await` de rede ficam fora do caminho do evento.
- Estado por filho, com uma fila ordenada e um redutor; nada de varredura do histórico a cada evento.
- Uma inferência em voo por filho e duas por instância dona; excedente é coalescido, nunca refeito por chunk antigo.
- Estruturas limitadas ao material selecionável e ao objetivo corrente; janelas consumidas são descartadas.
- Nada de polling, timer de saúde ou rearmamento por progresso. Um prazo por chamada elegível em A e um deadline por consulta do juiz em B.
- Unload cancela timers, assinatura e consultas em curso; memória não sobrevive à carga.
