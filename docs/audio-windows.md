# Áudio da transmissão no Windows

Roda 0.3.3 corrige a checagem de compatibilidade: Windows 10 versão 2004+ (build 19041+, atualizado), incluindo 22H2 19045, pode tentar captura isolada. Referência: https://obsproject.com/kb/application-audio-capture-guide . O requisito 20348 do exemplo Microsoft foi usado incorretamente como bloqueio nas versões 0.3.1/0.3.2.

O seletor solicita consentimento para áudio dos programas ao compartilhar tela ou janela. Electron recebe o dispositivo Chromium `loopbackWithoutChrome`, mantendo o áudio do Roda fora da captura. Não há fallback automático para loopback comum, que devolveria as vozes da chamada. Compartilhar janela inclui áudio dos outros programas, não apenas o programa da janela.

A versão personalizada Ghost Spectre 19045.6937 do usuário ainda exige confirmação prática. As verificações automatizadas cobrem a aceitação do build 19045, recusa de versões antigas, consentimento, preservação das trilhas com captura nativa isolada e publicação assinada. Elas não comprovam que os componentes de áudio de uma instalação modificada estejam funcionais.

Para testar com 0.3.2 instalada: Roda → Verificar atualizações, aguardar 0.3.3 pronta, sair e abrir novamente. Iniciar uma transmissão, escolher Incluir áudio, reproduzir som em outro programa e confirmar com um participante que recebe esse som e não a própria voz. O número atual aparece em Verificar atualizações.
