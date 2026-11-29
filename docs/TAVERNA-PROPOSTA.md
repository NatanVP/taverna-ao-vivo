# Taverna — proposta de identidade e evolução

Data: 2026-10-16. Proposta baseada na interface e no código atuais. Não representa
uma lista de funcionalidades já implementadas.

## Direção

Taverna: uma comunidade privada com atmosfera de high fantasy, encontro entre
amigos e ferramentas opcionais de RPG de mesa. Chat e chamada continuam sendo a
atividade principal. Recursos de campanha ficam numa área própria.

Paleta proposta:
- Fundo principal: #141217, carvão com violeta.
- Painéis: #211C25, madeira/sombra estilizada sem textura fotográfica.
- Painel elevado: #2C2531.
- Destaques e seleção: #D7B56D, ouro envelhecido.
- Detalhes arcanos: #B49BE8, violeta claro.
- Texto: #F2EBDD, pergaminho claro sobre fundo escuro.
- Sucesso/conexão: #8FC5A4. Erro/desligar: #E58383.

Dourado em destaques pequenos. Botão dourado com texto escuro. Texto corrido em
Inter ou fonte de sistema; Cinzel em marca e títulos curtos. Ícones de linha
consistentes: dado d20, lanterna, escudo, livro. Reações e conteúdo dos usuários
podem continuar usando emoji. Movimento sutil, desativável; sem animação contínua
no chat ou textura atrás das mensagens. Validar contraste e foco na implementação.

## Perfil — primeira prioridade funcional

Editor com prévia ao vivo. Avatar/GIF e bio existentes; adicionar banner próprio,
paleta pessoal, títulos opcionais e molduras originais (runa, folhas, escudo,
constelação). Nome estilizado com fontes pré-selecionadas, cor, degradê e brilho
leve. O nome real permanece texto normal para busca e acessibilidade; o estilo é
de apresentação. Aplicar o mesmo estilo no chat, lista de membros, perfil e call.
Não aceitar CSS arbitrário, HTML ou dependência de caracteres Unicode decorativos.

Presets: Arcano (violeta), Guardião (dourado), Bosque (verde), Brasa (cobre).
Opção de desativar estilos animados de outras pessoas. Posteriormente, permitir
presets de personagem por campanha sem substituir a identidade principal.

## Comunicação — lacunas prioritárias

O código atual já contém reações, edição/exclusão, fixação administrativa, DMs,
busca, anexos e presença. Não apresentar esses recursos como novidades.

Priorizar resposta citando mensagem e navegação para a original; menções com
notificação; estados de lida/não lida por usuário e canal; notificações por canal;
figurinhas/emojis do grupo; cargos e permissões configuráveis. Threads depois,
se o volume de conversa justificar para um grupo de seis pessoas.

## Usabilidade

No celular: canais e membros como gavetas, chat ocupando a largura disponível,
barra de chamada compacta com ações principais e menu secundário, área segura
para botões/teclado. Organização em abas nas configurações: Dispositivos, Voz,
Câmera, Transmissão e Aparência. Evitar um formulário único muito longo.
Na chamada: vídeo focado, miniaturas opcionais e acesso consistente a volume,
câmera frontal/traseira e áudio. Estado ligado/desligado expresso por ícone e texto,
além de cor. Preferências de movimento e legibilidade para todos os temas.

## Características de RPG opcionais

1. Rolagem de dados no chat, ex. /r 1d20+5, com autoria e histórico.
2. Área de campanha com resumo, personagens e notas compartilhadas.
3. Agenda de sessão com confirmação de presença.
4. Ordem de iniciativa, pontos de vida e condições em um painel de sessão.
5. Trilhas/ambientes a partir de arquivos próprios ou fontes autorizadas, com
   volume separado da voz; preservar as limitações existentes de incorporação.

Nomes sugeridos: Taverna (marca), Salão principal (canal de conversa sugerido),
Mesa de aventuras (sala de voz sugerida), Campanhas (área de RPG).
Nomes de canais existentes continuam editáveis; não renomear conteúdo dos usuários
como efeito colateral de trocar a marca.

## Ordem de implementação recomendada

1. Estabilizar volume, áudio e câmera em aparelhos físicos; estabelecer comparação
   de voz com o mesmo microfone/amostras antes de novas mudanças de ganho.
2. Identidade Taverna e navegação móvel, seguida do editor de perfil e estilo de nome.
3. Respostas, menções e não lidas.
4. Dados, campanhas e agenda.
5. Painel de sessão, personalização avançada e efeitos.

Ao renomear clientes nativos, preservar IDs de aplicativo, assinaturas, dados,
sessões e caminho do atualizador. Rebranding visível e migração de identidade são
trabalhos distintos; não criar uma instalação separada sem necessidade.
