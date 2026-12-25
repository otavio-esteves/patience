# Paciência

Paciência Klondike para navegador e Android, com suporte a toque, arraste e teclado. O jogo funciona offline e salva a partida no dispositivo.

## Jogar no navegador

Abra [index.html](index.html) no navegador e mantenha a pasta `sounds` ao lado do arquivo para ouvir os efeitos.

Em **Novo jogo**, escolha **Fácil** para virar uma carta por vez ou **Difícil** para virar três. Em **Temas**, você pode trocar o visual e ativar o modo escuro durante a partida.

## Gerar o APK de teste

Use o JDK 17 ou superior e o Android SDK com a plataforma 36 e as ferramentas de compilação 35.0.0. Configure `ANDROID_HOME` com o caminho do SDK.

Na raiz do repositório, execute

```sh
./android/gradlew -p android :app:assembleDebug
```

O APK assinado para testes fica em `android/app/build/outputs/apk/debug/app-debug.apk` e requer Android 8.0 ou superior. A compilação inclui o HTML e os sons do repositório. O aplicativo usa Kotlin e WebView para abrir o jogo localmente.

## Licença

[MIT](LICENSE)
