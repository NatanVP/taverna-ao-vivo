// "Problemas com a voz?" in Settings > Voz e vídeo: what to try for each symptom, what every option does and
// the ready profiles. Loaded when the tab opens. Text only, never markup.
import { VOICE_DEFAULTS, profilePatch, profileNames } from './voice-profiles.js';

const node = (parent, tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; parent.append(n); return n; };
const symptoms = android => [
  ['Chiado ou estalo', [
    'Deixe o “Volume do microfone” em 100% e desligue o “Ajuste automático do ganho”.',
    'Em “Filtro de ruído”, use RNNoise (ou Padrão do navegador).',
    `Baixe o “Volume recebido” para 100%${android ? ' e a “Amplificação das vozes no celular” para 175% ou menos' : ''}.`,
    'Se o chiado vem de uma pessoa só, desligue “Nivelar volume das vozes recebidas”.',
  ]],
  ['Voz robótica ou picotando', [
    'Se o filtro for o DeepFilterNet, troque para RNNoise ou Padrão do navegador.',
    'Desligue “Ativar microfone por detecção de voz”: ela pode cortar o começo das palavras.',
    'Em “Qualidade de áudio”, escolha 64 kbps.',
    'Desligue a câmera e o fundo, ou baixe a resolução da transmissão.',
    'Confira a internet: chegue perto do Wi-Fi, troque para cabo ou dados móveis e pause downloads.',
  ]],
  ['Eco ou microfonia', [
    `Use fone de ouvido. Sem fone, ligue o “Cancelamento de eco”${android ? ' e, se continuar, desligue o viva-voz' : ''}.`,
    'O eco que você ouve costuma vir do aparelho de quem está te ouvindo: peça para essa pessoa fazer o mesmo.',
    'Baixe o volume do alto-falante.',
  ]],
  ['Volume que sobe e desce', [
    'Desligue o “Ajuste automático do ganho”.',
    'Desligue “Nivelar volume das vozes recebidas”.',
    'Se quem muda de volume é a música ou a transmissão, desligue “Abaixar outros sons enquanto alguém fala”.',
    'Desligue “Ativar microfone por detecção de voz”.',
  ]],
  ['Travando', [
    'Em Câmera, use 720p a 30 fps e deixe o fundo em “Nenhum”.',
    'Em Transmissão, use 720p a 30 fps.',
    'Não use o DeepFilterNet em aparelho mais fraco.',
    'Feche outros programas pesados. Se continuar, envie o “Diagnóstico da chamada”, no fim desta tela.',
  ]],
];
const options = android => [
  ['Microfone', 'Qual microfone o TAV usa.'],
  ['Saída de áudio', 'Onde você ouve as vozes.'],
  ['Volume do microfone', 'Deixa sua voz mais alta ou mais baixa. Deixe em 100%; aumente só se te ouvirem baixo.'],
  ['Volume recebido', 'Volume das outras pessoas. Acima de 100% pode estalar em falas fortes.'],
  ...(android ? [
    ['Viva-voz (alto-falante do celular)', 'Ligado para falar com o celular longe; desligado com fone.'],
    ['Amplificação das vozes no celular', 'Aumenta as vozes no celular. Com fone, 100%; no alto-falante, até 175%.'],
  ] : []),
  ['Testar microfone', 'Mostra no medidor se o microfone está captando, sem entrar numa chamada.'],
  ['Abaixar outros sons enquanto alguém fala', 'Diminui música, sons e transmissões quando alguém fala. Não mexe nas vozes.'],
  ['Redução dos outros sons', 'O quanto esses sons diminuem.'],
  ['Nivelar volume das vozes recebidas', 'Aumenta quem fala baixo. Desligue se um chiado aumentar junto.'],
  ['Filtro de ruído', 'Padrão é o mais leve; RNNoise limpa melhor com pouco esforço; DeepFilterNet limpa mais, mas pesa no aparelho.'],
  ['Tentar filtros novamente', 'Volta a testar os filtros que falharam neste aparelho.'],
  ['Supressão de ruído', 'Tira ruídos de fundo, como ventilador. Deixe ligada.'],
  ['Cancelamento de eco', 'Impede que o alto-falante volte pelo microfone. Ligue sem fone; com fone pode desligar.'],
  ['Ajuste automático do ganho', 'O navegador muda o volume do microfone sozinho. Pode fazer o volume subir e descer.'],
  ['Compressor (reduzir picos de voz e gritos)', 'Segura os gritos. Ligue se sua voz estoura quando você se empolga.'],
  ['Voz estável (sem ganho automático)', 'Desliga ajuste de ganho, supressão e detecção de voz de uma vez e liga o cancelamento de eco.'],
  ['Ativar microfone por detecção de voz', 'Só envia quando você fala. Pode cortar o começo das palavras.'],
  ['Sensibilidade de voz', 'Mais para a esquerda capta fala mais baixa; mais para a direita ignora mais ruído.'],
  ['Qualidade de áudio', '64 kbps basta para conversar e gasta menos internet; valores maiores pedem conexão boa.'],
  ['Permitir minha voz nas gravações dos amigos', 'Privacidade; não muda o som.'],
];

export function voiceHelpSection(box, { android, settings, apply, report }) {
  box.id = 'voice-help';
  const details = node(box, 'details'); node(details, 'summary', 'Problemas com a voz? Teste estas configurações');
  node(details, 'p', 'Mude uma coisa de cada vez, na ordem, e peça para alguém dizer se melhorou.');
  for (const [title, steps] of symptoms(android)) { node(details, 'h4', title); const list = node(details, 'ol'); for (const step of steps) node(list, 'li', step); }
  node(details, 'h4', 'O que cada opção faz'); const terms = node(details, 'dl');
  for (const [name, text] of options(android)) { node(terms, 'dt', name); node(terms, 'dd', text); }

  node(box, 'h3', 'Perfis prontos');
  node(box, 'p', `${profileNames.speaker}: liga o cancelamento de eco e o filtro RNNoise, para o som do alto-falante não voltar.`);
  node(box, 'p', `${profileNames.headset}: desliga o cancelamento de eco, para a voz sair mais natural, e mantém o filtro RNNoise.`);
  node(box, 'p', `Os dois deixam os volumes em 100% e desligam o ajuste automático do ganho, a detecção de voz e o compressor${android ? '; no celular também ajustam o viva-voz e a amplificação' : ''}.`);
  const action = (label, patch, done) => {
    const button = node(box, 'button', label); button.type = 'button';
    button.onclick = async () => { button.disabled = true; try { await apply(patch); report(done); } catch (error) { report(error.message); } finally { button.disabled = false; } };
  };
  for (const kind of ['speaker', 'headset']) action(`Aplicar recomendado para: ${kind === 'speaker' ? 'Sem fone' : 'Com fone'}`, profilePatch(kind, { android }), `Perfil “${profileNames[kind]}” aplicado.`);
  action('Voltar ao padrão', VOICE_DEFAULTS, 'Opções de voz de volta ao padrão.');
  if (!android) return;
  const label = node(box, 'label'); label.className = 'checkbox-label';
  const auto = node(label, 'input'); auto.type = 'checkbox'; auto.name = 'autoHeadset'; auto.checked = settings.autoHeadset !== false;
  label.append(document.createTextNode('Ajustar sozinho quando conectar ou tirar o fone'));
  auto.onchange = () => apply({ autoHeadset: auto.checked }).catch(error => report(error.message));
  node(box, 'p', 'Aplica o perfil certo e avisa o que mudou. O que você mudar à mão durante uma chamada fica como está. Precisa da versão nova do app.');
}
