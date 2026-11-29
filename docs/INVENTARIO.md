# Inventário do Roda — 10/10/2026

Este inventário lista os recursos do Roda e o que ainda falta. A mídia usa uma
implementação própria com Electron/WebRTC.

## Recursos disponíveis

| Área | Recursos |
| --- | --- |
| Conta | Cadastro sem convite nesta instalação (convites opcionais por configuração), login, logout, senha mínima de oito caracteres, troca de senha com revogação das outras sessões |
| Perfil | Nome, biografia, foto própria com prévia e remoção, avatar alternativo em emoji, status online/ocupado/ausente e presença |
| Perfil de teste | Botão na entrada e na barra lateral; conta local sem senha, sem poderes administrativos, com mensagens persistentes no mesmo grupo |
| Administração | Convites de uso único com expiração, criação de canais de texto/voz e desativação de membros com revogação de sessões |
| Conversas | Canais de texto, mensagens diretas entre duas pessoas, histórico persistente, paginação e busca |
| Mensagens | Enviar, editar, excluir, fixar pelo administrador, reagir com emoji, indicador de digitação e anexos de até 20 MB; cota total de 1 GB |
| Chamadas | Voz em salas e DMs, até seis participantes, câmera e tela simultâneas, silenciar microfone e desativar áudio recebido |
| Qualidade | Câmera/tela com ajustes separados de 720p a 2160p e 15/30/60 fps; tela também com resolução original; bitrate de áudio 64–384 kbps, câmera 2–32 Mbps e tela 2–50 Mbps por destinatário |
| Dispositivos | Seleção/troca de câmera, microfone, saída e fonte de tela durante a chamada, conforme suporte do ambiente |
| Voz | Ativação por voz com sensibilidade ajustável, indicador de fala, pressionar para falar com Espaço/V/B/F8 enquanto o Roda está em foco |
| Processamento | Supressão de ruído do navegador, cancelamento de eco, ganho automático e volume de entrada ajustável |
| Reprodução | Volume geral, volume de voz/tela por pessoa e silenciamento local por participante |
| Prévia | Medidor de microfone e prévia de câmera sem entrar na chamada |
| Fundo | Desfoque, cor ou imagem própria, com processamento local e limite de 30 fps |
| Visualização | Grade, foco, tela cheia, Picture-in-Picture onde suportado, espelhar/ocultar a própria prévia e ocultar vídeos de participantes |
| Sons | Biblioteca do grupo com trechos de até 60 segundos, tocados em cada aparelho da chamada sem passar pelo microfone; parar o próprio som e atalhos |
| Gravação | Até dois minutos da própria câmera ou tela, download WebM, indicador na chamada e opção de permitir inclusão da voz recebida de cada participante |
| Diagnóstico | Codec negociado, resolução/FPS quando reportados, latência RTT, bytes e perda de pacotes |
| Clientes | Navegador com layout adaptável e pacotes desktop Linux/Windows; servidor hospedável no PC |

## Implementado, mas dependente de configuração ou validação

- **Áudio compartilhado:** caminho Electron no Windows e monitor da saída
  padrão via `parec` no Linux. Validação com áudio e dispositivos físicos ainda
  pendente; no Linux pode haver retorno da própria chamada. Não isola uma aplicação.
- **Qualidade 4K/60:** são parâmetros solicitados, sujeitos ao dispositivo,
  navegador e conexão. Fundos com efeitos ficam limitados a 30 fps.
- **Acesso dos amigos:** Tailscale foi escolhido, mas ainda falta configurar
  a rede privada, HTTPS e validar a conectividade de mídia entre computadores.
- **Windows e celular:** pacote Windows gerado, sem execução em Windows real;
  layout móvel verificado, sem validação de todas as funções num aparelho físico.

## Ainda não implementado

- Overlay em jogos, atalhos globais e detecção de jogos.
- Áudio isolado por aplicativo e equivalência ao Krisp/filtros de voz.
- Biblioteca de soundboard compartilhada/persistente e sons de entrada.
- Clips retroativos, edição e compartilhamento integrado. A gravação atual
  começa quando acionada e salva um arquivo local.
- Moderação de chamada, prioridade de fala, toque/convites de chamada e
  seleção de quais transmissões receber.
- Escolha de codecs/encoders.
- Chat e perfil: threads, biblioteca de emojis personalizados e demais recursos
  avançados ainda não foram entregues.

## Evidência e uso

Servidor local conferido em `http://127.0.0.1:4317`, versão 0.2.0, com perfil
de teste habilitado. Atualize a janela com **Ctrl+R** e use **Entrar com perfil
de teste**, ou **Usar perfil de teste** se já estiver conectado.

As verificações anteriores cobriram servidor, troca de áudio/câmera/tela entre
clientes, controles de chamada, gravação, fundos e seis clientes simulados.
O perfil de teste teve validação de acesso local, bloqueio remoto, permissões,
revogação e entrada pela interface. Mídia sintética e clientes na mesma máquina
não substituem a validação com seis PCs e dispositivos físicos.

Detalhes: [Chamadas](CHAMADAS.md) e [rede privada](REDE-PRIVADA.md).
