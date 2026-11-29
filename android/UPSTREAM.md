# Base Android do Roda

O APK integra a implementação Android de VPN do Tailscale, sob BSD-3-Clause.
Fonte: https://github.com/tailscale/tailscale-android
Commit fixado: 264102cc702fbd844e900227ee02e5cbb4d7f801
Biblioteca de rede: tailscale.com v1.105.0-pre.0.20261001110716-689a0c155f57

As modificações do Roda ficam em roda.patch; vendor é uma cópia de trabalho excluída dos pacotes desktop. A licença original e os avisos devem acompanhar qualquer redistribuição. O Roda não é um cliente oficial da Tailscale.

Namespace JNI preservado: com.tailscale.ipn. Identidade de instalação separada: br.roda.app. O launcher é RodaActivity; MainActivity mantém o fluxo original de autenticação/configuração da rede.

A WebView usa o TUN real, inclusive para WebRTC. Não contém auth key nem credenciais do grupo. Desde 0.4.4 há apenas uma ponte de estado de chamada, restrita à origem e frame principal, descrita abaixo. Origem de câmera e microfone limitada ao servidor HTTPS do Roda; certificados inválidos são recusados.

Limites desta versão: compartilhamento da própria tela Android ainda exige MediaProjection/WebRTC nativo; o serviço de chamadas em segundo plano foi incluído na 0.4.4, mas ainda depende de validação no aparelho com a tela bloqueada. Downloads de gravações precisam de integração específica no aplicativo. O login local e o seletor de arquivos estão disponíveis. As telas de configuração da VPN conservam elementos da interface original.


## Android 0.3.1: abertura pela VPN

Após relato de ERR_NAME_NOT_RESOLVED somente no WebView (Chrome do mesmo aparelho acessa o servidor), RodaActivity passou a observar as redes VPN e suas LinkProperties. O navegador interno só é criado depois da disponibilidade de DNS da VPN e de bindProcessToNetwork bem-sucedido. A associação é removida quando a rede cai ou a Activity é destruída. Os sockets de transporte Go permanecem protegidos da VPN e associados à rede física pelo código original de netns/App.bindSocketToNetwork.

Erros de carregamento aparecem com a descrição e o código; certificados inválidos continuam sendo recusados. A mudança trata a seleção de rede e a inicialização precoce do WebView; sua eficácia no aparelho precisa ser confirmada após instalar o APK atualizado.


## Android 0.4.0: atualizador nativo

RodaUpdater consulta o catálogo fixo do servidor pela Network VPN, verifica versão/identidade/tamanho/SHA-256/certificado e usa FileProvider restrito ao cache de atualizações para chamar o instalador Android. REQUEST_INSTALL_PACKAGES exige autorização do usuário; nenhum método de instalação foi exposto à WebView. Guia de publicação: ../docs/ATUALIZACOES.md. A versão pode ser escolhida com RODA_VERSION; o mesmo certificado é obrigatório.


## Android 0.4.1: conexão sem DNS no navegador interno

O usuário informou que a tentativa anterior não resolveu ERR_NAME_NOT_RESOLVED. O navegador passa a usar ProxyController (AndroidX WebKit) com um túnel CONNECT em 127.0.0.1 e porta efêmera. O túnel aceita apenas o servidor fixo na porta 443; obtém seu IPv4 do mapa autenticado de peers do Tailscale e associa o socket à Network VPN. Não fixa o IP do PC no APK, não consulta DNS para este destino e não termina TLS: SNI, nome HTTPS e validação do certificado permanecem no cliente. WebSockets passam pelo mesmo túnel; WebRTC continua usando a VPN diretamente.

O atualizador nativo também usa esse transporte. Há limite de conexões/cabeçalho e fechamento dos sockets ao perder/trocar a rede ou destruir a Activity. O carregamento espera a confirmação assíncrona do ProxyController. Caso o WebView não suporte a API, o app orienta atualizar o componente ou usar o botão Navegador.

Teste de transporte independente: `bash scripts/test-android-tunnel.sh`. A compilação e testes locais não substituem a confirmação no celular; não havia aparelho conectado por ADB durante a correção.

APIs de referência: [ProxyController](https://developer.android.com/reference/androidx/webkit/ProxyController) e [Network.bindSocket](https://developer.android.com/reference/android/net/Network#bindSocket(java.net.Socket)). O override só é usado após checar PROXY_OVERRIDE; a navegação aguarda seu callback.


## Android 0.4.2: VPN limitada ao aplicativo

Após relato de perda de internet também no Chrome ao ligar a rede dentro do Roda, o usuário confirmou que o bloqueio Android de conexões sem VPN já estava desativado. IPNService.newBuilder passa a incluir explicitamente apenas o pacote do Roda com addAllowedApplication. A lista não pode ficar vazia, pois isso incluiria todos os aplicativos. O painel de configurações informa o escopo fixo em vez de oferecer a seleção de aplicativos herdada do cliente original.

Removido bindProcessToNetwork: o motor Go da VPN compartilha o processo com a Activity, então a associação global também mudava sua rede/DNS. Apenas os sockets do túnel HTTPS continuam explicitamente associados à Network VPN; a mídia usa as rotas por aplicativo. Os sockets de transporte da VPN conservam protect/bind na rede física.

O botão de navegador externo foi retirado porque Chrome agora fica fora da VPN integrada. O atualizador continua funcionando dentro do Roda. Não houve alteração na configuração global da tailnet ou no DNS do PC. Referência: https://tailscale.com/docs/features/client/android-app-split-tunneling


## Android 0.4.3: tela inicial nativa

RodaHomeView agrupa conexão, gerenciamento de rede, versão/atualizador e entrada no aplicativo. Usa layout rolável, limite de largura em tablets, dimensões em dp/sp, estados de botão e cores do Roda. RodaActivity mantém a WebView atrás da tela inicial, oculta apenas o painel ao entrar e o revela no Voltar sem reload/pause. Conteúdo web atrás do painel fica fora da árvore de acessibilidade. Erros principais e perda da VPN retornam ao painel; entrada fica desabilitada até onPageFinished bem-sucedido.

Removidas as duas linhas nativas persistentes do chat. Sem mudança no transporte da VPN, permissões de mídia, assinatura ou validação do atualizador.


## Android 0.4.4: serviço de chamada

Adicionada ponte nativa estreita via WebViewCompat.addWebMessageListener: nome rodaCall, origem HTTPS exata do Roda, apenas frame principal e página atual confiável, mensagem JSON limitada a 1 KB, três booleanos de estado e título limitado a 80 caracteres. Não expõe instalação, arquivos, contas, configuração da VPN ou comandos arbitrários. Atualiza RodaCallService não exportado, com notificação persistente, ação de desligar e tipos de serviço mediaPlayback/microphone/camera condicionados às permissões Android. O início/upgrade ocorre somente com Activity visível; falha é reportada à página.

WebView deixa de ser pausada pela Activity durante chamada. Voltar na tela inicial minimiza se há chamada. Finalização da Activity/remoção da tarefa para o serviço; START_NOT_STICKY não inventa uma chamada após restart. Wake lock parcial, com limite defensivo de 12 h, liberado ao parar. É suporte ao segundo plano da sessão atual, não migração do WebRTC para um motor independente do WebView. Android real não conectado para validar captura em segundo plano/Doze/fabricante.

Referências: https://developer.android.com/develop/background-work/services/fgs/service-types e https://developer.android.com/reference/androidx/webkit/WebViewCompat.WebMessageListener

## Fone conectado (próximo APK)

A Activity observa as saídas de áudio (`AudioManager.getDevices(GET_DEVICES_OUTPUTS)` e `registerAudioDeviceCallback`) e avisa a página confiável, no mesmo padrão dos outros eventos nativos: `roda-native-audio-devices` com `{headset: boolean, kind: 'wired'|'usb'|'bluetooth'|'none'}`, enviado ao terminar de carregar e quando o tipo muda. Só envia com a página carregada na origem do Roda; o texto é montado de nomes fixos (`RodaAudioDevices`, testado em JVM) e a página valida o formato. Não há permissão nova. Uma caixa de som Bluetooth por A2DP também conta como fone. APKs anteriores não enviam o evento.
