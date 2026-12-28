# Paciência

Paciência Klondike para navegador e Android, com suporte a toque, arraste e teclado. O jogo funciona offline e salva a partida no dispositivo.

## Jogar no navegador

Abra [index.html](index.html) no navegador e mantenha a pasta `sounds` ao lado do arquivo para ouvir os efeitos.

Em **Novo jogo**, escolha **Fácil** para virar uma carta por vez ou **Difícil** para virar três. Em **Temas**, combine o estilo das cartas com a cor da mesa e o modo escuro. A opção **Padrão** restaura a cor original do tema.

O menu **Novo jogo** mostra o melhor tempo e o menor número de jogadas de cada dificuldade. A primeira vitória estabelece os dois recordes. Ao vencer, o jogo avisa quais você superou. O tempo é comparado em segundos e os recordes ficam salvos no dispositivo.

O jogo requer um navegador ou Android System WebView com suporte a diálogos, eventos de ponteiro, animações e unidades CSS `cqw` e `dvh`. Em navegadores baseados no Chromium, use a versão 108 ou superior.

## Testar o jogo

Com Node.js 22 ou superior, execute na raiz do repositório

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/game.test.cjs
```

Para usar um Chrome já instalado, defina `CHROME_BIN` com o caminho do executável e pule a instalação do Chromium.

## Gerar o APK de teste

Use o JDK 17 ou superior e o Android SDK com a plataforma 36 e as ferramentas de compilação 35.0.0. Configure `ANDROID_HOME` com o caminho do SDK.

Na raiz do repositório, execute

```sh
./android/gradlew -p android :app:assembleDebug
```

O APK assinado para testes fica em `android/app/build/outputs/apk/debug/app-debug.apk` e requer Android 8.0 ou superior. A compilação inclui o HTML e os sons do repositório. O aplicativo usa Kotlin e WebView para abrir o jogo localmente.

## Licença

[MIT](LICENSE)
