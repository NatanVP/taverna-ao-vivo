# Chamadas do Roda 0.2.0

Chamadas de voz, vídeo e transmissão de tela, com qualidade ajustável e sem
assinatura. Ainda há recursos pendentes, listados abaixo.

## Disponível na implementação

| Recurso | Como acessar / limite |
| --- | --- |
| Voz em grupo e em DM | Salas para até seis participantes; uma conexão por par |
| Câmera e tela simultâneas | Botões separados, com seleção explícita da captura |
| Qualidade de tela | 720p, 1080p, 1440p, 2160p ou resolução original; 15/30/60 fps |
| Qualidade da câmera | 720p até 2160p, 15/30/60 fps, limitada pelo dispositivo |
| Bitrate configurável | Áudio 64–384 kbps; câmera 2–32 Mbps; tela 2–50 Mbps por destino |
| Mudanças durante chamada | Resolução, FPS, bitrate, câmera, microfone e saída de áudio |
| Trocar tela/janela | Escolha outra fonte mantendo a chamada |
| Voz por atividade | Sensibilidade ajustável e indicador de quem está falando |
| Pressionar para falar | Espaço, V, B ou F8, enquanto o Roda está em foco |
| Processamento de voz | Supressão de ruído do navegador, cancelamento de eco, ganho automático e volume de entrada |
| Áudio recebido | Volume geral, volume de voz e tela por participante, silenciar individualmente |
| Desativar áudio | Silencia também o microfone e restaura seu estado anterior ao reativar |
| Prévia | Prévia da câmera e medidor do microfone sem entrar numa chamada |
| Fundo de câmera | Desfoque, cor ou imagem própria; segmentação local, até 30 fps |
| Visualização | Grade, foco em vídeo, tela cheia, Picture-in-Picture onde suportado, espelhar/ocultar a prévia e ocultar vídeo de outra pessoa |
| Painel de sons | Biblioteca do grupo com trechos de até 60 segundos, tocados em cada aparelho da sala (não dependem do microfone); volume e silenciamento por pessoa |
| Gravação | Até dois minutos da própria tela/câmera, salva em WebM, com indicador na chamada |
| Voz em gravação | Amigos precisam habilitar a permissão para inclusão de sua voz pelo gravador do Roda |
| Diagnóstico | Codec negociado, resolução/FPS quando reportados, RTT, bytes e perda de pacotes |

Resolução e FPS são solicitações; não garantias de entrega. Os limites reais
dependem do hardware, captura, navegador e conexão. Com seis participantes,
cada pessoa pode enviar cinco cópias de sua mídia. O bitrate configurado é um
teto **por destino**, não um teto global de upload.

## Áudio da tela

No Windows desktop, a captura de uma tela pode incluir o áudio do sistema pelo
loopback do Electron. No navegador, depende da fonte e das opções oferecidas
pelo navegador.

No Linux desktop, foi implementado um caminho via `parec`, disponível no pacote
`pulseaudio-utils`, compatível com um servidor PulseAudio ou com sua interface
no PipeWire. Ele solicita confirmação e captura o monitor da saída padrão.
É áudio de toda a saída: inclui outras aplicações e pode incluir as vozes
reproduzidas pelo Roda. Para evitar retorno, a chamada e o som compartilhado
devem usar saídas separadas. Ainda falta seleção isolada de áudio por aplicativo.
Esse caminho precisa de validação com dispositivos reais no computador do usuário.

Ao trocar de fonte, capturas de áudio têm identificadores separados para que
o encerramento da captura antiga não interrompa a nova. Navegação, fechamento
da janela e saída da chamada encerram a captura. A comunicação do processo
`parec` com a janela passa por IPC restrito à origem e ao frame autorizado.

## Gravação e fundos

A gravação começa quando acionada; ainda não é o buffer retroativo de clipes.
Grava a tela própria, ou a câmera quando não há tela. Pode incluir o microfone,
áudio da fonte e vozes de participantes que habilitaram a opção de gravação.
O áudio do sistema pode conter vozes já misturadas: não é possível separá-las
por participante nesse fluxo. O vídeo é salvo localmente, sem upload automático.

Fundos usam MediaPipe Tasks Vision 1.1.0 e o modelo Selfie Segmenter. Código,
WASM e modelo são servidos pelo próprio anfitrião; frames não são enviados a
um serviço de IA. A segmentação roda em worker e a imagem é composta localmente.
O hash e a origem do modelo estão em `public/vendor/mediapipe/SOURCE.json`.
Os efeitos têm limite de 30 fps; câmera sem efeito pode solicitar 60 fps.

## Ainda pendente

- Overlay dentro de jogos, atalhos globais e detecção automática de jogos.
- Captura de áudio isolado por aplicativo e comportamento consistente entre
  Windows, X11, Wayland e hardware real.
- Biblioteca compartilhada/persistente de soundboard e sons de entrada.
- Filtros de voz e equivalência ao processamento proprietário Krisp.
- Clips retroativos, edição dos clips e compartilhamento integrado.
- Controles administrativos de chamada, prioridade de fala, convites/toque de
  chamada e assinaturas seletivas de transmissões.
- Escolha de codecs/encoders.
- Infraestrutura SFU, conectividade real de seis PCs e configuração Tailscale.

Esses itens não estão marcados como concluídos. Uma opção visível de qualidade não substitui sua validação em mídia.

## Referências oficiais consultadas

- [Segmentação local MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter/web_js)
- [Parâmetros de transmissão WebRTC](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpSender/setParameters)
- [Captura no Electron](https://www.electronjs.org/docs/latest/api/session#sessetdisplaymediarequesthandlerhandler-opts)
