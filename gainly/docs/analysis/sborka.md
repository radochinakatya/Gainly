# Сборка APK

Автономный пакет, который ставится на телефон и не ищет Metro.

Linux и macOS:

```bash
cd gainly
bash scripts/build-apk.sh
```

Windows 11 (PowerShell, Git Bash тоже переключается на этот скрипт):

```powershell
cd gainly
powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
```

`npm run build:apk` сам выбирает shell: на Windows запускает `build-apk.ps1`, на Linux и macOS — `build-apk.sh`. Проверка пакета общая: `node scripts/verify-apk.mjs`.

До первого запуска руками нужен только JDK 21. Скрипт его не скачивает. На Fedora: `sudo dnf install java-21-openjdk-devel`. На Windows 11: Temurin 21 или JDK из Android Studio. Node, npm-пакеты и Android SDK ставятся скриптом. Полный список, включая необязательные ключи FatSecret, Samsung Health и подпись, — в [zavisimosti.md](zavisimosti.md).

Скрипт сам:

1. Находит `node` и `npm` или скачивает Node.js 24.11.1 в `gainly/.tools/node` (каталог в `.gitignore`): на Linux архив linux-x64, на Windows — zip win-x64. Gradle дальше видит эту же команду `node`.
2. Берёт JDK 21, иначе 17. На Linux это `/usr/lib/jvm/java-21-openjdk` (системный `java` здесь — JDK 25, его скрипт не берёт, пока стоит 21). На Windows ищет Temurin, Java, Microsoft OpenJDK и JBR Android Studio. Свой JDK: `GAINLY_JAVA_HOME`.
3. Делает `npm ci`. После обновления lock-файла чистая установка проходит. Раньше `npm ci` падал.
4. Читает `compileSdk`, `build-tools` и NDK из `node_modules/react-native/gradle/libs.versions.toml` (сейчас 37, 37.0.0 и 27.1.12297006).
5. Ставит Android SDK, если `ANDROID_HOME` не задан. На Linux это `$HOME/.gainly/android-sdk`, на Windows — уже стоящий `%LOCALAPPDATA%\Android\Sdk`, иначе `%USERPROFILE%\.gainly\android-sdk`. Качает command-line tools под свою ОС, platform, build-tools, NDK и platform-tools. Лицензии принимаются через `sdkmanager --licenses`.
6. Удаляет `modules/gainly-steps/android/build`. Эти промежуточные файлы были закоммичены и могут подмешаться в инкрементальную сборку.
7. Запускает `CI=1 npx expo prebuild --platform android --clean --no-install` и пишет `android/local.properties`.
8. Собирает `:app:assembleRelease` без демона Gradle. По умолчанию ABI только `arm64-v8a` и R8 включён.
9. Прогоняет `node scripts/verify-apk.mjs` и копирует результат в `apk/gainly-<версия>-release.apk`. Каталог `apk/` в git не входит. На Windows перед этим создаёт короткий каталог для CMake и вызывает `gradlew.bat`.

Поставить на подключённый телефон и открыть:

```bash
bash scripts/build-apk.sh --install
```

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 --install
```

Эквивалент вручную:

```bash
adb install -r apk/gainly-1.0.0-release.apk
adb shell am start -n com.gainly.app/.MainActivity
```

Проверить уже собранный файл, не собирая заново:

```bash
bash scripts/verify-apk.sh путь/к/файлу.apk
```

Команды npm: `npm run build:apk` и `npm run verify:apk`.

## Что считается «правильным» APK

- пакет `com.gainly.app`, `versionCode` из `app.json`;
- внутри байткод Hermes, а не исходный JS и не пустой файл;
- есть `lib/arm64-v8a`, включая Hermes;
- подпись есть (без своего ключа release подписывается debug-ключом из шаблона Expo, такой пакет ставится на телефон);
- `.so` выровнены на 16 КБ, если в SDK есть `zipalign`.

Свой ключ для обновлений и для Play: файл `gainly/keystore/keystore.properties` (каталог в `.gitignore`). Плагин `plugins/withReleaseSigning.js` подхватывает его, если файл есть:

```
storeFile=keystore/release.jks
storePassword=...
keyAlias=...
keyPassword=...
```

`storeFile` задаётся относительно каталога `gainly/`, не `android/`. Пока файла нет, скрипт не ломается и подписывает debug-ключом. Для магазина нужен один и тот же ключ на все обновления: debug-ключ с каждой машины свой, обновление поверх такой установки не встанет.

Облачная сборка, та команда, что уже написана в README:

```bash
eas build -p android --profile preview
```

Профиль `preview` в новом `eas.json` просит именно APK (`buildType: apk`), не AAB.

## Переменные

| Переменная | По умолчанию | Зачем |
| --- | --- | --- |
| `GAINLY_ABIS` | `arm64-v8a` | Процессоры внутри APK. Для старых 32-битных телефонов добавьте `armeabi-v7a`, для эмулятора `x86_64` |
| `GAINLY_MINIFY` | включён | `0` выключает R8, если release падает на старте |
| `GAINLY_JAVA_HOME` | JDK 21, иначе 17 | Какой `java` видит Gradle |
| `ANDROID_HOME` | Linux: `$HOME/.gainly/android-sdk`. Windows: `%LOCALAPPDATA%\Android\Sdk`, если Android Studio его уже поставила, иначе `%USERPROFILE%\.gainly\android-sdk` | Куда ставить или откуда брать SDK |
| `GAINLY_CXX_ROOT` | `C:/gcxx`, если папку создать нельзя — `C:/Users/Public/gcxx` | Только Windows: короткий каталог для CMake/ninja. Плагин `plugins/withShortCxxPath.js` подставляет его в `build.gradle` |

## Windows 11

Скрипт `scripts/build-apk.ps1` делает то же, что bash-версия, плюс то, из-за чего сборка на Windows обычно падает:

- ищет JDK 21 в Temurin, Oracle Java, Microsoft OpenJDK и в JBR Android Studio;
- скачивает Node.js **win-x64** в `gainly\.tools\node`, если `node` нет в PATH, и кладёт этот каталог в PATH до Gradle (иначе `export:embed` не найдёт `node` и APK останется без бандла);
- пишет `sdk.dir` в `local.properties` со слэшами `C:/...`: обратные слэши Gradle читает как escape;
- вызывает `gradlew.bat`, не `./gradlew`;
- до `prebuild` создаёт короткий каталог `C:\gcxx` и передаёт его в `GAINLY_CXX_ROOT`. Ninja на Windows не создаёт объекты по пути длиннее 260 символов (`No such file or directory`). Плагин срабатывает только когда prebuild запущен на Windows;
- если в системе выключены длинные пути, печатает команду для администратора: `LongPathsEnabled = 1`. Без этого нативные модули (Reanimated, worklets) всё ещё могут не собраться, даже с коротким кэшем CMake;
- если путь к репозиторию длиннее 80 символов, просит перенести проект, например в `C:\src\gainly`.

Нужен установленный JDK 21. Скрипт его не скачивает: [Temurin 21 для Windows](https://adoptium.net/temurin/releases/?os=windows&version=21) или `winget install EclipseAdoptium.Temurin.21.JDK`. Android Studio не обязательна: SDK command-line tools скрипт ставит сам. Команды и то, что будет, если JDK нет, собраны в [zavisimosti.md](zavisimosti.md).

## Чего скрипт не делает

Не публикует пакет в Play и не заводит аккаунт Expo. Не кладёт Samsung Health Data SDK: без `modules/gainly-steps/android/libs/samsung-health-data-api.aar` шаги идут с датчика телефона, это ожидаемо и на запуск не влияет. Не обходит отсутствие JDK: на Linux нужен `java-21-openjdk-devel`, на Windows — Temurin 21 или JDK из Android Studio.
