# Atualizações do Roda no Android

A partir do APK 0.4.0, o Roda consulta as atualizações pelo próprio aplicativo. O Windows ainda utiliza o instalador anterior; este mecanismo atende ao Android.

## Primeira instalação do atualizador

Nas versões até 0.4.1, com a VPN do Roda ligada, abra no Chrome do celular (ou use o Tailscale oficial):

https://natan.tailcdc9d1.ts.net/api/updates/android/download

Esse endereço privado sempre entrega a última versão publicada (atualmente 0.4.4). Instale como atualização sobre o Roda atual. O APK usa a mesma identidade e a mesma chave das versões 0.3.0/0.3.1, preservando os dados.

Na 0.4.2, a VPN integrada atende somente ao Roda. Use o atualizador nativo; o Chrome não acessa o endereço privado por essa VPN. O link continua disponível no PC ou com o Tailscale oficial. Se a versão antiga não conseguir baixar, instale o APK pelo PC uma vez, sem desinstalar o app.

## Nas próximas versões

O app verifica o catálogo quando a conexão privada fica pronta e volta a consultar ao retornar ao aplicativo após 15 minutos. Também existe o botão **Atualizações**.

Quando houver versão nova, aparece **Baixar atualização**. O usuário confirma o download, vê o progresso e depois escolhe **Instalar**. A primeira vez pode exigir habilitar “Permitir desta fonte” para o Roda. A confirmação final pertence ao instalador do Android. Nada é instalado automaticamente durante uma chamada.

Se a versão 0.4.0 também falhar ao consultar atualizações por DNS, use esse mesmo endereço no Chrome para instalar a versão atual por cima do aplicativo existente. Desde a 0.4.1, o transporte do atualizador não depende do DNS do WebView.

O computador anfitrião precisa estar ligado, com o servidor Roda, Tailscale e Serve ativos. O catálogo e os APKs ficam acessíveis na tailnet antes do login do chat, para permitir corrigir problemas de login ou da interface. Não há nova hospedagem pública nem porta pública aberta.

## Publicar uma versão no PC

Depois de alterar o aplicativo, execute na pasta do projeto:

```bash
./scripts/atualizar-android.sh 0.4.1 "Descrição das melhorias"
```

O comando compila, assina, valida e publica o APK. Não é preciso reiniciar o servidor a cada publicação. A versão de instalação (`versionCode`) cresce com a compilação; não publique builds simultâneos dentro do mesmo minuto. O publicador recusa reutilizar um código para um APK diferente ou publicar um código inferior.

Para publicar um APK já compilado, configure JAVA_HOME, ANDROID_HOME e PATH como em scripts/atualizar-android.sh, e execute:

```bash
node --env-file-if-exists=.env scripts/publish-android.mjs dist/Roda-0.4.1-Android.apk "Descrição das melhorias"
```

O catálogo é `data/releases/android/latest.json`. Os APKs numerados são imutáveis; versões anteriores permanecem para não interromper downloads em andamento. Somente os endpoints de atualização servem esses arquivos, sem expor o restante de data/.

## Verificações

- Publicação: apksigner verifica a assinatura; o certificado deve corresponder a android/release-config.json; somente release de br.roda.app é aceito.
- Download: HTTPS no endereço fixo do Roda, sem redirecionamentos, com limites de tamanho, tamanho exato e SHA-256.
- Instalação: pacote e versão do APK devem corresponder ao catálogo, ser posteriores ao app instalado e usar o mesmo certificado. O Android também valida o APK durante a instalação.
- O arquivo fica no cache privado; FileProvider concede leitura apenas ao instalador. A página web não recebe uma ponte para disparar atualizações.
- A chave continua em data/android-signing/, fora das rotas de download. Ela deve ser preservada para futuras atualizações. Rotação de chave não é suportada por esta primeira implementação.

Compilação, testes do servidor e validação dos pacotes não substituem a confirmação do fluxo de instalação em um aparelho Android real.

Na versão 0.4.3, o botão Atualizações fica na tela inicial. Dentro do chat, use Voltar do Android para acessá-lo.
