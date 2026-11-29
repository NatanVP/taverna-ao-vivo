# Aplicativos privados Roda 0.3.0

O servidor continua no Linux do Natan. O acesso no PC anfitrião é pelo navegador em https://natan.tailcdc9d1.ts.net. O PC precisa estar ligado, com servidor, Tailscale e Serve ativos.

## Windows 10/11 de 64 bits

Arquivo: `dist/Roda-0.3.0-Windows-Instalador.exe`.

1. Instale o Roda. O instalador oferece o Tailscale oficial, baixado por HTTPS e conferido por SHA-256 e assinatura Authenticode. Ele pede permissão de administrador somente para instalar esse componente. O download precisa de internet.
2. Abra o Roda e clique em **Conectar rede privada** no primeiro uso. Entre com sua própria conta autorizada na rede do grupo. Se a conta estiver em outra rede, selecione a rede correta no Tailscale.
3. Quando a rede estiver conectada, o Roda abre o servidor automaticamente. Entre com sua conta do Roda.

Nos próximos usos, a sessão da rede fica salva. Uma rede parada é retomada ao abrir o Roda. O aplicativo não troca contas, redefine preferências nem desconecta o serviço compartilhado ao sair. O Tailscale continua sendo um componente instalado separadamente e pode ser atualizado pelo cliente oficial.

O instalador Roda não possui certificado comercial de assinatura de código; o Windows pode mostrar um aviso de editor desconhecido. A assinatura oficial do componente Tailscale é verificada pelo instalador.

## Android 8 ou superior

Arquivo atual: `dist/Roda-0.4.4-Android.apk`, com tela inicial de conexão/atualizações, VPN restrita ao Roda e chat sem barras nativas no topo. Veja [atualizações pelo app](ATUALIZACOES.md). O APK contém a implementação nativa da VPN; não exige outro app Tailscale. Pode coexistir instalado com o Tailscale oficial, mas o Android permite apenas uma VPN ativa por perfil.

1. Instale o APK, permitindo a instalação por essa origem quando o Android solicitar.
2. Abra o Roda e toque em **Conectar rede**. Aceite a autorização de VPN do Android.
3. Toque em **Rede** e faça o login no Tailscale com sua conta autorizada. Ative a conexão na tela de rede se necessário. Use Voltar para retornar ao Roda.
4. Entre com sua conta local do Roda. Autorize microfone/câmera somente quando ativar essas funções.

O login e a chave do aparelho são gerados no primeiro uso e persistem no armazenamento privado do Android. Nos próximos usos, a conexão autorizada é retomada ao abrir o Roda. O seletor de arquivos permite escolher foto e anexos.

O app não inclui autorização automática para a rede: cada amigo precisa ser membro autorizado da mesma rede. Como as chamadas usam conexões diretas entre participantes, as regras da rede também precisam permitir a comunicação entre os aparelhos; compartilhar somente o servidor não garante esse caminho de mídia. Não use a conta pessoal do Natan nos aparelhos dos amigos.

### Limites da versão Android

- O compartilhamento da própria tela ainda exige integração nativa de MediaProjection com WebRTC. O aplicativo informa essa limitação; a interface pode receber vídeo e tela enviados pelos outros participantes.
- A versão 0.4.4 inclui serviço de mídia para segundo plano; continuidade no aparelho com tela bloqueada ainda precisa de validação (detalhes abaixo).
- Gravação/download e seleção de saída Bluetooth ainda precisam de validação/adaptação específicas para Android.
- Os testes de compilação não equivalem a testar câmera, microfone, VPN e mídia em celulares reais.

## Compilação

Windows: Node 24, dependências npm e NSIS; `scripts/build-windows.sh`. `MAKENSIS` e `NSISDIR` podem apontar para uma instalação local. Instalador MSI Tailscale fixado em 1.104.1, com checksum em `tools/windows/install-network.ps1`.

Android: JDK 21, Go 1.27.2, SDK platform 36/build-tools 36.0.0, NDK 23.1.7779620; configure JAVA_HOME, ANDROID_HOME e TOOLCHAINDIR e execute `scripts/build-android.sh`. O script usa a fonte/patch fixados em `android/UPSTREAM.md` e `android/roda.patch`. A biblioteca nativa inclui ARM 32/64 bits e x86/x86_64.

A chave de assinatura própria persiste em `data/android-signing/` com permissão restrita. Guarde backup privado: atualizações do APK precisam da mesma chave. Não a distribua. O banco, .env, contas, senhas, chaves e diretório Android de compilação são excluídos dos pacotes desktop.

Fontes: [MSI oficial](https://tailscale.com/docs/install/windows/msi), [cliente Android aberto](https://github.com/tailscale/tailscale-android), [VPN no Android](https://developer.android.com/develop/connectivity/vpn).

## Internet dos outros aplicativos — Android 0.4.2

A VPN integrada agora inclui apenas br.roda.app. Chrome, WhatsApp e outros aplicativos não recebem as rotas nem o DNS dessa VPN. O Roda e seu atualizador continuam acessando o servidor privado. O navegador externo deixa de ser uma alternativa para acessar esse servidor usando a VPN integrada; para uso pelo Chrome seria necessário o Tailscale oficial configurado separadamente. O Android só permite uma VPN ativa por perfil.

Mantenha “Bloquear conexões sem VPN” desligado nas configurações Android para permitir a internet dos aplicativos fora da VPN. A implementação não altera essa opção do sistema. Atualize pelo botão Atualizações e instale sobre a versão existente, sem desinstalar.

## Tela inicial — Android 0.4.3

Rede e atualizações aparecem na tela inicial nativa, com cartões escuros e botões verdes. Aguarde a conexão e toque em Entrar no Roda. No chat, as duas barras antigas não aparecem; a WebView ocupa toda a área disponível entre as barras do Android. Use Voltar para retornar ao início e consultar atualizações ou gerenciar a rede. Esse retorno mantém a mesma WebView e não recarrega a conversa. A segunda ação Voltar, na tela inicial, fecha a Activity.

Falhas de carregamento e perda da VPN retornam à tela inicial para recuperação. O botão de entrada só é liberado após o carregamento do documento HTTPS. A consulta manual de atualizações mostra “Verificando atualizações…” imediatamente.

## Chamada em segundo plano — Android 0.4.4

O app passa a iniciar um serviço de mídia em primeiro plano para a chamada, com notificação para voltar ao Roda ou Encerrar chamada. Conceda a permissão de notificações quando solicitada. Trocar de aplicativo/Home não chama WebView.onPause enquanto há chamada ou ingresso em andamento. Voltar leva à tela inicial; outro Voltar minimiza durante a chamada em vez de destruir a Activity.

O serviço usa os tipos mediaPlayback/microphone/camera conforme os recursos autorizados da chamada, mantém um wake lock parcial limitado a 12 horas e o libera ao encerrar. Não reinicia chamadas após morte do processo. Remover o app dos recentes, forçar parada, destruir a Activity ou perder a rede ainda pode encerrar a chamada. A sessão continua baseada no WebRTC do WebView; não é um motor nativo independente da Activity.

A troca de aplicativo, áudio bidirecional com tela bloqueada e comportamento do fabricante precisam de teste no Android real. Testar: duas pessoas na chamada, trocar para Chrome, conversar nos dois sentidos, bloquear a tela e repetir, voltar pela notificação, encerrar pela notificação e conferir liberação do microfone. Não prometer continuidade sob encerramento forçado, suspensão de rede ou economia agressiva de bateria.
