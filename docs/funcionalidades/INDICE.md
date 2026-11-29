# Revisão de funcionalidades — índice

Levantado do código em 20/10/2026 (Roda 0.3.3 servidor/desktop, Android 0.4.4).
Cada item será revisado com o Natan: como funciona hoje → como ele quer → teste → implementação.
O combinado de cada um vai para `docs/funcionalidades/<id>.md`.

Atualizado em 27/11/2026 contra a `main` em 9c0d7fa: foram revistas as linhas que divergiam do código
(A8, B3, C3, C9, C11, C13–C17, D3, E2, E6, E8, E10, F1, F11, F12, G6, G9, H1, H2, I6 e os pedidos N1–N9);
as demais continuam como no levantamento. B3, C9 e E10 já descrevem também a branch `recursos-busca`
(painel de fixadas, busca com destaque e progresso do retorno à chamada).

## Regras da revisão (combinadas em 20/10/2026)

1. Ordem: chamadas (E → F → G → H), depois C, D, A, B, I, J, K.
2. Funcionalidade aprovada sem teste automático ganha um teste antes de ser marcada ✅.
3. O Natan testa no uso real; o navegador automatizado só entra em caso de dúvida ou para verificar uma mudança.
4. Mudanças de servidor vão para produção ao fim de cada bloco, sempre com pergunta antes de reiniciar.
5. Buraco que atrapalha o uso hoje é resolvido no próprio bloco; novidade vai para "A fazer" (fim deste arquivo).
6. Decisões registradas em um arquivo por bloco: `docs/funcionalidades/<letra>-<nome>.md`.

Status: ⬜ não revisado · 🔍 em revisão · ✅ revisado e fechado.
Teste: ✔ coberto por teste automático · ◐ parcial · ✘ sem teste.
"Notei" = comportamento atual que pode não ser o desejado (a confirmar na revisão).

## A. Contas e acesso

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| A1 | Criar conta (usuário 3–24, nome, senha ≥ 8) | `server/index.js` /api/register, `app.js` authMode | ✔ | Cadastro aberto nesta instalação (`RODA_REQUIRE_INVITE=0`): qualquer um na tailnet cria conta |
| A2 | Convites de uso único (24 h) e primeiro convite de administrador | /api/invites | ✔ | Com cadastro aberto, o botão vira "Compartilhar acesso" (copia o endereço) |
| A3 | Login / logout | /api/login, /api/logout | ✔ | Limite de 12 tentativas por IP a cada 10 min |
| A4 | Sessão de 90 dias, renovada no uso | requireUser | ✔ | — |
| A5 | Trocar senha (revoga outras sessões) | /api/password | ✔ | **Não existe "esqueci minha senha"**, nem o admin consegue redefinir a senha de alguém |
| A6 | Perfil de teste sem senha (só no PC anfitrião) | /api/test-profile | ✔ | Ativo nesta instalação |
| A8 | Reconexão automática e aviso de sessão encerrada | `app.js` connect/restoreSession | ◐ | Recupera o histórico perdido na queda; a volta à chamada é o E10 |

## B. Administração

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| B1 | Criar canal de texto ou de voz | /api/channels POST | ✔ | **Não dá para renomear, apagar nem reordenar canais** |
| B2 | Remover membro (desativa e derruba sessões) | /api/users/:id DELETE | ✔ | Não há como reativar; não há lista de removidos |
| B3 | Fixar/desafixar mensagem (só admin) e painel das fixadas | PATCH /api/messages, `pinned-messages.js` | ✔ | O painel mostra só as fixadas do histórico já carregado, com botão para carregar anteriores |
| B4 | Papéis | coluna `role` | ✔ | Só admin/membro; só existe um admin, sem promover outro |

## C. Conversas e mensagens

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| C1 | Canais de texto (geral, jogos) | channels | ✔ | — |
| C2 | Mensagens diretas entre duas pessoas | /api/dm | ✔ | Sem grupo privado de 3+ |
| C3 | Enviar mensagem (até 8000 caracteres, Enter envia), com links e Markdown | composer, `message-links.js`, `markdown.js` | ✔ | Links http/https clicáveis; `**negrito**`, `*itálico*`, código, bloco com três crases e citação com `> `. Sem prévia de links; notificações e busca usam o texto cru |
| C4 | Editar a própria mensagem | PATCH | ✔ | — |
| C5 | Apagar mensagem (autor ou admin) | DELETE | ✔ | — |
| C6 | Reações (qualquer emoji, até 20 diferentes por mensagem) | /reactions | ✔ | Resolvido em 20/10 |
| C7 | Indicador "está digitando" | WS typing | ◐ | — |
| C8 | Histórico (100 por página, "carregar anteriores") | GET messages | ✔ | — |
| C9 | Busca no canal atual, com destaque e navegação entre resultados | ?q=, `message-search.js` | ✔ | Só no canal aberto; sem busca global; não ignora acentos |
| C10 | Anexos até 20 MB, cota total 1 GB, colar imagem | /files | ✔ | Sem limpeza de arquivos de mensagens apagadas |
| C11 | Prévia de imagens no chat e visualizador ao clicar | /files/:id/preview, `image-lightbox.js` | ✔ | O visualizador permite baixar o original |
| C12 | Seletor de emoji (1870 emojis, busca em português) | `emoji-picker.js` | ✔ | Resolvido em 20/10: mensagem, reações, perfil e sons |
| C13 | Notificações de mensagem e número de não lidas (canais, salas, DMs) | `notify.js`, `unread.js`, /api/unread, /read | ✔ | Preferências de notificação e som valem por aparelho; com "Não perturbe" não notifica. Falta conferir em Android e Windows reais (N9) |
| C14 | Respostas com vínculo e menções | — | — | **Não existem**: sem salto para a original nem alerta para quem foi mencionado |
| C15 | Citar mensagem no compositor | `quote.js` | ✔ | É só texto ("> trecho" e "@autor"), editável antes de enviar |
| C16 | Rascunho por conversa e por conta | `chat-drafts.js` | ✔ | Salvo só neste aparelho; anexo não fica guardado |
| C17 | Silenciar notificações de uma conversa | `channel-mute.js`, menu ⋯ | ✔ | Só neste aparelho; as mensagens continuam contando como não lidas |

## D. Perfil e presença

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| D1 | Nome, bio (300), avatar emoji | PATCH /api/profile | ✔ | — |
| D2 | Foto de perfil (PNG/JPG/WebP recortado 512 px; GIF animado até 5 MB) | /api/profile/photo | ◐ | — |
| D3 | Status online/ausente/não perturbe/invisível | `app.js` setIdle, WS idle | ◐ | Vira ausente sozinho após 10 min sem mexer no app (falar na chamada conta). O servidor é testado; o relógio de 10 min no cliente, não |
| D4 | Lista da galera com online/offline | renderPeople | ◐ | — |
| D5 | Ver perfil de alguém e abrir DM | profile() | ◐ | — |

## E. Chamadas — básico

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| E1 | Entrar/sair de sala de voz (até 6) | `call.js` join/leave | ✔ | Malha P2P: cada um envia para todos |
| E2 | Chamada em DM, com toque para a outra pessoa | `server/index.js` startRing, `app.js` showIncoming | ✔ | Toca 30 s, com aceitar/recusar; "Não perturbe" mostra o aviso sem som. Só com o app aberto (Android minimizado: E2b) |
| E3 | Microfone liga/desliga | toggleMic | ✔ | — |
| E4 | Desativar áudio (ensurdecer) | toggleDeafen | ✔ | — |
| E5 | Câmera liga/desliga e troca frontal/traseira | toggleCamera/switchCamera | ✔ | — |
| E6 | Compartilhar tela e trocar a fonte | toggleScreen/changeScreen, `screen-picker.js` | ✔ | Windows e X11: seletor próprio com miniaturas; Wayland: seletor do sistema |
| E7 | Áudio da tela (Windows sem o som do Roda; Linux por aplicativo) | `capture-audio.cjs`, `linux-audio*.cjs` | ◐ | Validação física pendente (doc) |
| E8 | Sons de entrar/sair/mutar | `call-sounds.js` | ✔ | Aprovado no bloco E (`E-chamadas-basico.md`) |
| E9 | Continuar na chamada navegando em outro canal | active-call | ✔ | — |
| E10 | Voltar sozinho à chamada depois de uma queda | `app.js` rejoin, `call-controls.js` | ✔ | Tenta por 3 min, mostra tentativa e tempo restante, permite cancelar e mantém o mute; câmera e tela precisam ser religadas |

## F. Chamadas — áudio

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| F1 | Pressionar para falar (Espaço/V/B/F8, só com o Roda em foco) | Call constructor | ◐ | Sem atalho global; o teste cobre só a escolha da tecla |
| F2 | Ativação por voz + sensibilidade | Microphone.measure | ✘ | — |
| F3 | Filtros de ruído: navegador, RNNoise, DeepFilterNet | `noise-filter.js`, `call-audio.js` | ✔ | Cai para um mais leve se pesar ou falhar e lembra neste aparelho; RNNoise só cai por erro |
| F4 | Cancelamento de eco, ganho automático | getUserMedia | ✘ | — |
| F5 | Compressor de voz | `compressor-worklet.js` | ✔ | — |
| F6 | Volume do microfone (0–200%) e volume recebido (0–400%) | settings | ◐ | — |
| F7 | Volume/silenciar por pessoa (voz, tela, sons) | participant menu | ✔ | Salvo só neste aparelho |
| F8 | Bitrate de áudio 64–384 kbps | setQuality | ◐ | — |
| F9 | Medidor de microfone (prévia) | settings | ✘ | — |
| F10 | Viva-voz e reforço de voz no celular | `android-call.js`, `call-audio.js`, APK | ✔ | Revisado em 07/11/2026: volume de chamada, limitador e queda de rede (`F10-volume-e-queda-android.md`) |
| F11 | Nivelar o volume das vozes recebidas (ligado por padrão) | `leveler-worklet.js`, `call-audio.js` | ✔ | — |
| F12 | Abaixar música, sons e áudio de transmissões enquanto alguém fala | `call-ducking.js` | ✔ | Ligado por padrão (65%), só neste aparelho e só nos sons do TAV; escuta com fone real pendente |

## G. Chamadas — vídeo

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| G1 | Qualidade da câmera (720p–4K, 15/30/60 fps, 2–32 Mbps) | videoConstraints | ◐ | — |
| G2 | Qualidade da tela (original–4K, até 50 Mbps, texto × movimento) | idem | ◐ | — |
| G3 | Fundo: desfoque, cor lisa, imagem | `call-background.js` | ✔ | "Cor lisa" é sempre o mesmo verde-escuro; não dá para escolher a cor |
| G4 | Prévia da câmera sem entrar na chamada | settings | ✔ | — |
| G5 | Espelhar e esconder a própria imagem | settings | ✘ | — |
| G6 | Grade, destacar, tela cheia, janela flutuante | render/tile tools, `call-fullscreen.js` | ✔ | Tela cheia com botão de sair e controles que somem após 3 s; fecha sozinha quando o vídeo em destaque some; no toque, o primeiro só mostra os controles e outro na imagem os esconde |
| G7 | Ocultar vídeo de alguém | participant menu | ✘ | — |
| G8 | Estatísticas (codec, resolução, RTT, perda) | statistics | ✔ | — |
| G9 | Qualidade "Econômico" por quem assiste a uma transmissão | `stream-quality.js` | ✔ | Até 2 Mbps e 15 FPS só para aquele espectador; desempenho com seis máquinas não medido |

## H. Extras da chamada

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| H1 | Painel de sons: biblioteca do grupo, trechos de até 60 s | `soundboard.js`, `shortcuts.js` | ✔ | "Tocar" vira "Parar" no próprio som; atalho por som e para parar (globais no desktop) |
| H2 | Música: /play YouTube ou arquivo, fila de 30, pausar/pular/parar | `music.js` | ◐ | Teste cobre a música de arquivo, não o YouTube real. Fila some quando o servidor reinicia; YouTube pode ter anúncio |
| H3 | Gravação local de até 2 min (WebM) com aviso aos outros | `call-recording.js` | ✔ | Voz dos amigos só com permissão deles |

## I. Layout e interface

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| I1 | Recolher a coluna de conversas | layout-controls | ◐ | — |
| I2 | Painel da galera (coluna ou gaveta no celular) | people-drawer | ✔ | — |
| I3 | Posição do chat na chamada (embaixo/esquerda/direita) e esconder chat | layout-controls | ✔ | — |
| I4 | Redimensionar painéis e chat | panel/chat-resize | ✔ | — |
| I5 | Layout de celular (320–1100 px) | style.css | ✔ | — |
| I6 | Visual "Carvão" (escuro quente, âmbar) | style.css | ✔ | Ver `N8-visual-carvao.md`; sem tema claro |

## J. Clientes e plataforma

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| J1 | Desktop: tela de conexão e "Trocar servidor" | `desktop/connect.*`, main.cjs | ✔ | — |
| J2 | Desktop Windows: Tailscale integrado no instalador/launcher | private-network.cjs | ✔ | — |
| J3 | Desktop Windows: atualização automática assinada | windows-updater.cjs | ✔ | — |
| J4 | Desktop: pedido de permissão de mídia por sessão | main.cjs | ✔ | — |
| J5 | Android: VPN só do Roda, tela inicial, atualizador, chamada em segundo plano | `android/roda.patch` | ◐ | Sem compartilhar a própria tela no Android; teste físico pendente |
| J6 | Navegador puro (sem instalar) | — | ✔ | Precisa do Tailscale |
| J7 | Linux desktop sem atualizador | `scripts/instalar-linux.mjs` | ◐ | Atualização é manual: `node scripts/instalar-linux.mjs`. O `.desktop` precisa se chamar `roda-privada.desktop` para os atalhos globais no Wayland |

## K. Servidor e operação

| ID | Funcionalidade | Onde | Teste | Notei |
| --- | --- | --- | --- | --- |
| K1 | Rede privada Tailscale Serve | docs/REDE-PRIVADA.md | — | Decidido: manter (conversa de 20/10) |
| K2 | TURN/STUN opcional | /api/rtc | ✘ | Configurado vazio; não necessário na tailnet |
| K3 | Publicação de versões Android/Windows | scripts/publish-* | ✔ | — |
| K4 | Backup dos dados | — | — | **Não existe** rotina de backup do banco e das chaves de assinatura |

## A fazer (novidades anotadas durante a revisão)

- **E2b** — Toque de chamada em DM com o app Android minimizado/fechado (notificação nativa; exige APK novo).

### Pedidos do Natan em 20/10/2026

- **N1** (no código, 20/10) — Mensagens diretas na barra lateral com a foto/GIF de perfil da pessoa, não só o nome.
- **N2** (no código, 20/10) — Clicar na sala de voz já entra na chamada. Embaixo da sala, a lista de quem está nela com ícones de mudo e áudio desligado e o selo "AO VIVO", que abre a transmissão ao clicar (pedido original: prévia ao passar o mouse).
- **N3** (no código, 20/10) — Banner no perfil.
- **N4** (no código, 20/10) — Status (online, ausente, não perturbe, invisível) com bolinha colorida em cada pessoa.
- **N5** (no código, 20/10) — Painel de sons: o botão "Tocar" vira "Parar" enquanto o som toca; atalho de teclado para cada som e um atalho para parar o próprio som (`N5-N6-sons-e-transmissao.md`).
- **N6** (no código, 20/10) — Transmissão: mostrar quem está assistindo, para quem transmite e para quem assiste.
- **N7** (no código, 20/10) — Configurações em páginas e análise da interface (`N7-taverna-visual.md`).
- **N8** ✅ — Visual "Carvão": paleta quente sem roxo, canal selecionado neutro, Cinzel só na marca, textos da taverna, sem frases de enfeite (`N8-visual-carvao.md`, 29/10/2026). Etapa 2 pendente: nome do grupo, tópico e sala editáveis (exige reiniciar o servidor).
- **N9** 🔍 — Notificações de mensagem e número de não lidas (canais, salas, DMs), web/desktop/Android (`N9-notificacoes.md`, 29/10/2026). Servidor reiniciado em 27/11 (lido sincronizado ativo, ver `docs/ESTADO.md`); falta o teste no celular e no Windows reais.
