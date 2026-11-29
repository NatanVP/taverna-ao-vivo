# N7 — Visual de taverna e análise da interface

Revisão com o Natan em 20/10/2026. Maquete aprovada: https://claude.ai/artifact/E1JpD9bb9cYHEKeQH38zUN

## Decisões

1. **Direção**: taverna à noite, high fantasy. Madeira escura, ouro velho nos destaques, violeta "arcano" em links/menções/ao vivo, texto cor de pergaminho, brilho de vela em quem está falando (único efeito animado; desligado com "reduzir movimento").
2. **Nome visível**: Taverna (no lugar de Roda). Não muda contas, instalação, IDs de app nem atualizador.
3. **Vocabulário**: padrão de aplicativo (Canais, Salas de voz, Mensagens diretas, Membros). A taverna é só estética.
4. **Fontes**: Cinzel em títulos e marca; Alegreya Sans no texto. Servidas pelo próprio servidor (a política de segurança não permite fontes externas).
5. **Status (N4)**: online (verde), ausente (amarelo), não perturbe (vermelho; silencia o toque de chamada como o antigo "Ocupado"), invisível (cinza para os outros).
6. **Ausente automático**: após 10 min sem interação; volta a online ao interagir.
7. **Foto de perfil**: a foto ou GIF aparece ao lado das mensagens sempre que existir (já é assim; GIF animado). Emoji só quando não há foto.

## Ordem de implementação

1. ✅ Tema (cores, fontes, nome) e correções gerais: agrupar mensagens seguidas, ações da mensagem só ao passar o mouse, botões de arquivo próprios, texto "ao Sala".
2. ✅ Barra lateral: salas de voz com participantes (N2), mensagens diretas com foto (N1), status (N4), painel do usuário no rodapé.
3. ✅ Perfil com banner (N3) e cartão de perfil.
4. ✅ Configurações em páginas (N7) e chat da chamada em gaveta.
5. ✅ Painel de sons (N5) e quem assiste a transmissão (N6) — ver `N5-N6-sons-e-transmissao.md`.
6. ✅ Layout de celular (gaveta de canais) e ajustes de chamada no celular.

## Problemas achados na análise (capturas de 20/10/2026)

- Configurações num formulário único com ~30 campos.
- Editar/Apagar/Fixar visíveis embaixo de toda mensagem; mensagens seguidas não agrupadas.
- No celular (390 px) a barra de canais fica aberta e espreme o chat.
- Botões de arquivo nativos em inglês ("Choose File") no perfil e no painel de sons.
- "Bem-vindo ao Sala da galera" (concordância) e boas-vindas de canal de texto numa sala de voz.
- Lista de membros sem separação por status e com muito espaço vazio.

## Parte 2 — o que foi decidido na implementação

- **Um clique na sala de voz entra na chamada.** O botão "Entrar na chamada" continua para voltar depois de sair. Mensagem direta não entra sozinha (lá a chamada toca para a outra pessoa).
- **Prévia da transmissão ao passar o mouse**: só seria possível para quem já está na mesma sala (o vídeo vai direto entre as pessoas, sem passar pelo servidor). Para quem está fora: selo "AO VIVO" com a dica "Fulano está transmitindo".
- **Invisível**: o servidor esconde a pessoa da lista de conectados e mostra "online" como status salvo para os outros; dentro de uma sala de voz ela aparece.
- **Ausente automático**: 10 min sem mexer no app; falar na chamada conta como atividade; não altera o status salvo.
- "Ocupado" virou "Não perturbe" (migração automática); continua silenciando o toque de chamada.

Testes: `test/status-presence.test.js` (servidor) e `test/check-sidebar.mjs` (navegador).

## Parte 3 — o que foi decidido (escolhas do Claude; o Natan pediu para seguir sem perguntas)

- **Banner**: imagem PNG/JPG/WebP recortada no navegador em 5:2 (960×384) ou GIF animado (até 5 MB e 1500×1000). Sem imagem, uma cor escolhida; sem cor, gradiente de madeira com brasa.
- **Título** opcional de até 40 caracteres, em itálico violeta embaixo do nome.
- **Cartão** abre ao clicar no nome/foto de quem escreveu, na lista de membros e no menu do participante. O seu cartão tem "Editar perfil"; o painel do rodapé continua indo direto ao editor.
- Cliente antigo que salva o perfil não apaga título nem cor.

Testes: `test/profile-banner.test.js` (servidor) e `test/check-profile-card.mjs` (navegador).

## Parte 4 — configurações em páginas e chat em gaveta (combinado com o Natan em 20/10/2026)

Maquete aprovada: opção B (janela grande sobre o chat), em `.superpowers/brainstorm/` (local).

- **Janela grande** com menu lateral agrupado: *Você* (Minha conta, Perfil), *Chamada* (Voz e vídeo, Câmera, Transmissão, Atalhos, Sons), *Taverna* (Aparência) e "Sair da conta" no fim.
- **Sem botão de salvar**: cada ajuste vale na hora. Exceção: Perfil continua com "Salvar perfil".
- **Chat da chamada vira gaveta**: saem do cabeçalho da chamada o seletor de posição e o botão "Esconder chat". No lugar, uma alça na borda onde o chat fica (▲ embaixo, ◀ à direita, ▶ à esquerda), que inverte a seta quando aberto.
- A posição do chat (embaixo/esquerda/direita, com desenhos) vai para **Aparência**.
- Ideias do Claude aprovadas: a alça mostra o **número de mensagens novas** em violeta; em Aparência, **abrir o chat sozinho quando chega mensagem** (desligado por padrão).
- Escolha do Claude (pergunta sem resposta): na primeira chamada o chat começa **recolhido**; depois lembra como a pessoa deixou.
- Escolhas do Claude: Aparência também tem "Reduzir movimento" (desliga o brilho de vela); a engrenagem do topo e o botão do rodapé abrem em Voz e vídeo; o painel do usuário abre em Perfil; depois de salvar o perfil a janela continua aberta.

## Parte 6 — celular (pedido do Natan em 20/10/2026; escolhas do Claude, ele pediu para seguir)

- **Gaveta de canais** até 650 px: fechada ao abrir; ☰ abre por cima do chat; fecha ao escolher conversa/perfil/configurações, tocar fora ou Esc; mic e fone do rodapé não fecham. Acima de 650 px nada muda.
- **Áudio desligado** mostra microfone e fone riscados na sala de voz (ensurdecer também silencia o microfone).
- **Viva-voz** com ícone desenhado, ao lado do fone; desligado fica neutro (é o normal no celular), ligado fica aceso.
- **Trocar câmera**: botão com texto no próprio quadro, além do botão da barra.
- Adiado pelo Natan: "som do painel não sai fora da Taverna" — investigar depois. Pista: o app instalado no PC é de 13/10 (sem atalhos globais da 0.3.5).

Testes: `test/check-mobile-drawer.mjs`, `test/android-call-bridge.mjs`, `test/check-sidebar.mjs`.

## Passagem para a próxima sessão (29/10/2026)

Entregue hoje (detalhes no topo de `docs/ESTADO.md`): visual Carvão (N8), chamada que volta sozinha e mantém o
microfone, Android 0.4.9 (notificação de controle, ícone TAV) e N9 notificações + não lidas (Android 0.4.10, desktop
0.3.6 publicados).

**Pendente de autorização do Natan (perguntar antes):**
1. Reiniciar o servidor de produção (porta 4317): liga o lido sincronizado entre aparelhos (`reads`, `/api/unread`,
   `new: true`). Sem isso o cliente conta por aparelho. Derruba as chamadas por alguns segundos.
2. Reinstalar o app Linux no PC do Natan (`node scripts/instalar-linux.mjs`, com o TAV fechado).

**Depende de aparelho real:** notificação de mensagem no Android (inclusive em segundo plano fora de chamada), toast e
barra de tarefas no Windows, troca de app durante chamada (0.4.9), som baixo no viva-voz (medir com `adb` pelo Wi-Fi:
`adb pair`/`adb connect`, logs `adb logcat -s RodaCall`).

**Próximas partes:** etapa 2 do N8 (nome do grupo, tópico, sala editáveis; exige reinício); enfeites da tela de login
(✳ ↗ ◡); empate na paginação do servidor (#4); `scripts/capturas.mjs` estoura o tempo no passo do celular.

## Passagem anterior (20/10/2026)

Feito e commitado: bloco E (E2 toque em DM, E6 seletor de tela, E8), Taverna partes 1 e 2. Suíte: 35 unitários + 24 de navegador/desktop passando.

**Pendente de autorização do Natan (perguntar antes de fazer):**
1. ✅ Feito em 20/10, 16:34 (e de novo após a parte 3). ~~Reiniciar o servidor de produção (PID do `iniciar-servidor.sh`, porta 4317). Urgente: a interface nova já é servida do disco, mas o servidor antigo não conhece os status novos (Não perturbe é salvo como Online) nem envia `presence-media` (ícones de mudo na barra lateral podem sair errados). Também ativa o toque em DM.~~
2. Gerar e publicar o app desktop 0.3.4 (seletor de tela, nome Taverna na janela). Versão já está em 0.3.4 nos quatro lugares.

**Próximas partes, na ordem** (decisões já aprovadas acima; passar pelo Grill Me o que ainda não foi detalhado):
3. ✅ Perfil com banner (N3) e cartão de perfil ao clicar em alguém (banner, título opcional tipo "Barda de nível 7", bio, botão de mensagem).
4. ✅ Configurações em páginas (Minha conta, Perfil, Voz e vídeo, Câmera, Transmissão, Atalhos, Sons, Aparência). Testes: `check-settings-window.mjs`, `check-chat-drawer.mjs`.
5. Painel de sons (N5): botão Tocar vira Parar enquanto toca; atalho de teclado por som e um para parar tudo (perguntar: só com o app em foco ou atalho global no desktop?). Quem está assistindo a transmissão (N6).
6. Layout de celular: barra de canais como gaveta.

Revisão visual: `node scripts/capturas.mjs <pasta>` sobe um servidor temporário e fotografa login, chat, chamada, menu, configurações, perfil, painel de sons e celular. Olhe as imagens antes de dar uma parte visual por concluída.
