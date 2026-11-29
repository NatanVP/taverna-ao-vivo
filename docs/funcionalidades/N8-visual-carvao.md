# N8 — Visual "Carvão" (menos cara de IA, mais clima de taverna)

Combinado com o Natan em 29/10/2026 (rodada de perguntas + escolha entre 3 versões no canvas
https://claude.ai/artifact/1G2QXoj79gNfCYvHSu5WBL; escolhida a **A · Carvão**).

## Por quê

A interface atual tem vícios típicos de tela gerada por IA: canal selecionado com faixa dourada na
esquerda e fundo dourado forte, frases de enfeite ("Seu grupo, sua conversa ●", "✳ Só quem foi
convidado. Um cantinho para conversar sem pressa."), títulos em versalete Cinzel em todo lugar e textos
que ainda são do tempo do Roda. O objetivo é uma estrutura familiar e fácil de usar,
com identidade própria vinda do clima (cores quentes, marca, sons, poucas frases certas).

## Decisões

1. **Quanto de taverna:** só detalhes; a taverna vem do clima, não de enfeite em
   cada componente. Sem textura de madeira ou pergaminho (testadas no canvas, não escolhidas).
2. **Canal selecionado:** fundo neutro um pouco mais claro e texto claro, sem faixa lateral nem fundo
   dourado. Âmbar só para o que pede atenção: menção, não lido (contador), ação principal.
3. **Enfeites de texto:** remover "Seu grupo, sua conversa ●" e o bloco "✳ Só quem foi convidado /
   Um cantinho…". A dica "Enter envia · Shift+Enter quebra a linha" fica, discreta.
4. **Tipografia:** Alegreya Sans (já embutida) para tudo; Cinzel só no logo T·A·V e no nome do canal
   no topo. Sem versalete em seções, listas e nomes de canal.
5. **Cores:** paleta "Carvão": carvão quente + âmbar de vela; o roxo some. Só tema escuro.
   - Fundo do chat `#1c1a17`, laterais `#151311`, barra do usuário `#121110`, campos `#26221e`,
     selecionado `#2e2925`, linhas `#2b2723`, texto `#efe6d8`, texto secundário `#ab9f8f` (≥4,5:1).
   - Âmbar `#e3a94f` (tinta sobre âmbar `#1c1408`); menção: fundo âmbar a 8%, etiqueta a 16%.
   - Estados: verde `#5fbf7f` (falando, online); vermelho-brasa `#d9603f` (AO VIVO, desligar, mudo).
6. **Palavreado:** "Canais de texto", "Canais de voz", "Mensagens diretas"; lista de pessoas
   "Na taverna — N" (e "Fora — N"); campo de mensagem "Conversar em #canal" (DM: "Conversar com Nome";
   sala de voz: "Conversar na Sala"); sem tópico do canal ("O papo começa aqui." sai); grupo aparece
   como "A Taverna".
7. **Detalhes de taverna (só estes):** textos de tela vazia e de sala sozinho (já existem); brilho de
   vela atrás de quem fala (anel verde + brilho âmbar suave); ícone de caneca no botão de sons; sons de
   entrar/sair (já existem).
8. **Etapa 2 (depende de reiniciar o servidor, perguntar antes):** nome do grupo, tópico do canal e
   nome da sala editáveis em Configurações. Fora desta entrega.

## Fora do escopo

Tema claro; texturas; mudança de servidor; APK/instalador novos (o Android usa a mesma interface web e
recebe o visual pelo servidor, que serve `public/` do disco).

## Testes que garantem

- `test/check-taverna-ui.mjs` atualizado: fontes (Alegreya no corpo, Cinzel só em `.brand` e título do
  canal), canal selecionado sem `box-shadow` lateral e sem fundo âmbar, ausência dos enfeites,
  rótulos novos, placeholder "Conversar em #geral".
- `node scripts/capturas.mjs` revisado a olho (computador e celular) antes de concluir.
- Regressões: `npm test`, `test:browser`, `check-sidebar`, `check-mobile-drawer`, `check-chat-drawer`,
  `check-settings-window`, `check-profile-card`, `check-stream-controls`, `check-call-grid`.
