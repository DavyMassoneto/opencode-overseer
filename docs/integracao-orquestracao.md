# Integração com a orquestração

O Overseer não escreve nas instruções de nenhum agente. O parágrafo abaixo é uma **proposta** para o usuário inserir nas próprias instruções de orquestração, onde elas dizem o que fazer com um aviso vindo de uma sessão filha; este repositório não edita essas instruções.

Ele cobre os dois tipos de aviso: o de shell, que descreve uma espera observada, e o de revisão, que é um possível desvio.

## Texto proposto

> Avisos `Overseer` são internos. Um aviso de shell descreve uma espera observada; um aviso de revisão é um possível desvio, não uma ordem nem prova isolada. Leia as evidências e, se for agir, confira uma vez a chamada e a delegação atuais. Deixe o trabalho legítimo seguir; se necessário, oriente o filho, considere mover a sessão para background ou interrompê-la dentro da autorização. Não faça polling, não escale modelo, não retransmita o aviso como status e não peça confirmação de rotina. Envolva o usuário somente em decisão dele.
