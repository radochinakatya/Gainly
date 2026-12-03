# Что ставится вручную

Скрипт сборки APK сам скачивает почти всё. Руками нужен только JDK. Ниже полный список: что скрипт берёт сам, что нужно поставить до первого запуска, и что нужно только для отдельных функций.

Проверено на машине разбора: в `PATH` не было Node.js, не было Android SDK, `java` по умолчанию — JDK 25. Телефона не было, готовый APK на устройство не ставился. `npx expo export --platform android` при этом прошёл: Hermes-бандл около 14 МБ, магия байткода на месте. Значит ломается упаковка в APK, а не сам JavaScript.

## Скрипт ставит сам

| Что | Куда | Когда |
| --- | --- | --- |
| Node.js 24.11.1 и npm | `gainly/.tools/node` | Если `node` нет в `PATH`. Linux — архив linux-x64, Windows — zip win-x64 |
| Зависимости проекта | `gainly/node_modules` | Всегда, командой `npm ci` |
| Android command-line tools, platform 37, build-tools 37.0.0, NDK 27.1.12297006, platform-tools (`adb`) | Linux: `$HOME/.gainly/android-sdk`. Windows: уже стоящий `%LOCALAPPDATA%\Android\Sdk`, иначе `%USERPROFILE%\.gainly\android-sdk` | Если `ANDROID_HOME` не задан или в SDK нет `sdkmanager` |
| Лицензии Android SDK | тем же `sdkmanager --licenses` | Перед установкой пакетов |
| Каталог `android/` | `expo prebuild` | Каждый запуск скрипта, с `--clean` |
| Короткий каталог CMake на Windows | `C:\gcxx`, если создать нельзя — `C:\Users\Public\gcxx` | До prebuild |

Первый запуск качает SDK и NDK, это несколько гигабайт и нужен интернет. Повторный запуск пакеты не качает, если они уже на месте.

Android Studio для локальной сборки не нужна. Если она уже стоит, скрипт на Windows берёт её SDK и её JBR (встроенный JDK) и ничего лишнего не ставит.

## Обязательно поставить руками: JDK

Gradle 9 и Android Gradle Plugin 9.2.1 из шаблона Expo SDK 58 запускаются на JDK. Скрипт JDK не скачивает. Нет `java` — сборка останавливается сразу, до `npm ci`.

Берётся JDK 21, если он есть, иначе 17. JDK 25 (он стоит по умолчанию на машине разбора) скрипт не выбирает, пока рядом есть 21. Свой каталог: переменная `GAINLY_JAVA_HOME`.

### Linux (Fedora)

```bash
sudo dnf install java-21-openjdk-devel
```

Пакет `java-21-openjdk` без `-devel` не содержит `javac`. Нужен именно `java-21-openjdk-devel`. Каталог, который увидит скрипт: `/usr/lib/jvm/java-21-openjdk`.

Если нет `curl` или `unzip` (ими качается SDK):

```bash
sudo dnf install curl unzip
```

На обычной Fedora они уже стоят.

### Windows 11

Скрипт ищет JDK в таком порядке:

1. `GAINLY_JAVA_HOME`
2. `C:\Program Files\Eclipse Adoptium\jdk-21*`
3. `C:\Program Files\Java\jdk-21*`
4. `C:\Program Files\Microsoft\jdk-21*`
5. те же каталоги для JDK 17
6. `C:\Program Files\Android\Android Studio\jbr`
7. уже заданный `JAVA_HOME`

Поставить Temurin 21: [страница загрузки для Windows](https://adoptium.net/temurin/releases/?os=windows&version=21). Либо из терминала, если есть winget:

```powershell
winget install EclipseAdoptium.Temurin.21.JDK
```

После установки откройте новое окно PowerShell: старое не видит свежий `PATH`. Отдельный `JAVA_HOME` задавать не нужно, скрипт находит каталог сам.

PowerShell 5.1 уже есть в Windows 11. Политику выполнения менять в системе не нужно: команда запуска передаёт `-ExecutionPolicy Bypass` только на этот файл.

## Windows: руками, если C++ не собирается

Это не нужно для старта скрипта. Нужно, если `gradlew.bat` падает с `No such file or directory` в ninja.

Длинные пути выключены по умолчанию на части установок. Включить от администратора:

```powershell
New-ItemProperty -Path HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem -Name LongPathsEnabled -Value 1 -PropertyType DWord -Force
```

Перезагрузить компьютер. Скрипт сам это не включает: запись в `HKLM` требует права администратора. Если ключ уже `1`, скрипт молчит.

Репозиторий лучше держать в коротком пути, например `C:\src\gainly`. Длинный путь вроде `C:\Users\Имя\Documents\...` снова упирается в 260 символов внутри `node_modules`, и короткий кэш `C:\gcxx` это не лечит. Скрипт предупреждает, если путь к проекту длиннее 80 символов.

Если `C:\gcxx` не создаётся (нет прав на корень диска), создайте папку сами:

```powershell
mkdir C:\gcxx
```

Либо задайте другой короткий путь до запуска:

```powershell
$env:GAINLY_CXX_ROOT = 'C:/gcxx'
```

## По желанию, на запуск APK не влияют

| Что | Зачем | Если не ставить |
| --- | --- | --- |
| Свой release-ключ, `gainly/keystore/keystore.properties` | Одинаковая подпись для обновлений и для Play | Скрипт подпишет debug-ключом шаблона Expo. Пакет ставится на телефон. Обновление поверх с другой машины не встанет, в Play такой ключ не годится |
| `modules/gainly-steps/android/libs/samsung-health-data-api.aar` | Чтение шагов из Samsung Health | Сборка идёт с заглушкой. Шаги берутся с датчика телефона. Экран настроек пишет, что SDK в сборку не положен |
| Ключи FatSecret в `gainly/.env.local` | Поиск продуктов через FatSecret | Поиск идёт по встроенному каталогу и Open Food Facts. `EXPO_PUBLIC_*` попадают в APK, секрет из такой сборки можно вытащить. Для раздачи APK другим этот файл лучше не заполнять |
| Аккаунт Expo и `eas-cli` | Облачная сборка `eas build -p android --profile preview` | Локальный `npm run build:apk` их не использует. Профиль `preview` в `eas.json` просит APK, не AAB |
| Кабель и отладка по USB | Флаг `--install` ставит пакет и открывает его | APK всё равно лежит в `apk/gainly-<версия>-release.apk`. Его можно перенести на телефон и открыть установщиком |

Ключ подписи, если он нужен:

```
storeFile=keystore/release.jks
storePassword=...
keyAlias=...
keyPassword=...
```

`storeFile` — путь от каталога `gainly/`, не от `android/`. Каталог `keystore/` в git не входит.

Файл `.env.local` тоже не коммитить. Пример переменных — в `.env.example`.

## Телефон

`minSdk` = 29, это Android 10 и новее. Более старый телефон пакет не установит. Для установки не из магазина на телефоне нужно разрешить установку из этого источника. Отладка по USB нужна только для `adb install` и `adb logcat`, не для самого файла APK.

Поставить уже собранный пакет:

```bash
adb install -r apk/gainly-1.0.0-release.apk
adb shell am start -n com.gainly.app/.MainActivity
```

`adb` появляется вместе с platform-tools, отдельно Android Studio не требуется. Если скрипт ещё не запускали, `adb` в системе может не быть.

## Что не ставить

Expo Go для этого APK не нужен: пакет автономный. Для разработки через `npm start` Expo Go подходит только как просмотр JS. Нативный модуль шагов в Expo Go всегда пустой.

Глобальный `npx expo` и отдельный Gradle ставить не нужно: Gradle Wrapper лежит в сгенерированном `android/`, Expo ставится из `package-lock.json`.
