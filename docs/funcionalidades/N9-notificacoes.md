# N9 — Notificações e contador de não lidas

Combinado com o Natan em 29/10/2026 ("sim para todos" nas 7 perguntas).

## Por quê

Ninguém fica sabendo quando chega mensagem: não há notificação no celular nem no PC, nem número de
não lidas em canal, DM ou chat da chamada (só o chat dentro da chamada conta, em `layout-controls.js`).

## Decisões

1. **O que notifica:** toda mensagem nova de outra pessoa, em qualquer canal, DM ou chat de sala de
   voz que a pessoa não esteja olhando (app fechado, minimizado, em segundo plano ou em outro canal).
   Configurações ganham duas chaves: "Notificações de mensagens" e "Som de mensagem" (ligadas por padrão).
2. **Som:** "tlim" discreto quando o app está visível mas em outro canal. Não toca se já está olhando
   o canal, nem para o chat da sala em que a pessoa está na chamada (ali só sobe o número). Com o app
   escondido o som vem da notificação do sistema.
3. **Lido sincronizado:** o servidor guarda até onde cada pessoa leu cada canal (`reads`), e ler num
   aparelho zera o número nos outros. Precisa reiniciar o servidor uma vez (pedir antes). Com o
   servidor antigo, o cliente conta por aparelho (`localStorage`), sem quebrar.
4. **Android:** a notificação chega enquanto o TAV estiver rodando (a VPN mantém o processo vivo).
   App fechado de vez não recebe; sem push do Google e sem notificação fixa extra.
5. **Onde aparece o número:** em cada canal/sala/DM na lateral (âmbar, "99+" no máximo), total no
   botão da lateral no celular, título "(N) TAV", barra de tarefas piscando no PC, bolinha no ícone
   do Android (launchers que suportam).
6. **Texto:** título "Bia em #geral" (DM: "Bia"; sala: "Bia em Sala da galera"), corpo com o começo
   da mensagem (ou "Enviou um arquivo"). Na tela de bloqueio do Android: "Nova mensagem no TAV".
   Tocar na notificação abre o app no canal.
7. **Versões:** Android 0.4.10 e desktop 0.3.6, publicadas pelos atualizadores (autorizado).

## Testes que garantem

- `test/server.test.js`: `GET /api/unread`, `POST /api/channels/:id/read`, acesso, linha de base.
- `test/check-unread.mjs` (Playwright, 2 clientes): contador, título, lido em outra aba zera,
  servidor sem `/api/unread`, notificação web chamada só quando deve.
- `test/android-call-bridge.mjs` ou check próprio para a ponte `rodaNotify`.
- Hardware real (não substituível): notificação no Android físico e no Windows/Linux.
