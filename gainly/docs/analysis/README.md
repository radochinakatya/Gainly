# Разбор Gainly

Ветка: `develop` (`135ffb2`, «ver 1.0»). Это рабочая ветка приложения, не заготовка из `main`.

Разбор сделан по коду этой ветки, `npx tsc --noEmit`, `npx expo export --platform android` и `npx expo prebuild --platform android`. На этой машине нет Node.js в `PATH`, нет Android SDK, JDK по умолчанию — 25. Телефона в сессии не было, поэтому сам APK здесь не ставился. Скрипт сборки как раз закрывает этот разрыв: он ставит SDK, собирает release и проверяет, что пакет вообще способен стартовать.

| Файл | О чём |
| --- | --- |
| [zavisimosti.md](zavisimosti.md) | Что скрипт скачивает сам и что нужно поставить руками (JDK и, на Windows, длинные пути) |
| [apk-ne-zapuskaetsya.md](apk-ne-zapuskaetsya.md) | Почему собранный APK не открывается и что изменено в коде |
| [sborka.md](sborka.md) | Как собирать APK на Linux и на Windows 11 |
| [problemy.md](problemy.md) | Остальные проблемы репозитория и что с ними делать |
| [uluchsheniya.md](uluchsheniya.md) | Потенциальные баги в логике и что улучшать дальше |

Руками обязателен только JDK 21. Node.js, npm-зависимости и Android SDK скрипт докачивает сам. На Fedora: `sudo dnf install java-21-openjdk-devel`. На Windows 11: [Temurin 21](https://adoptium.net/temurin/releases/?os=windows&version=21) или `winget install EclipseAdoptium.Temurin.21.JDK`. Подробности, необязательные ключи и случай, когда на Windows ещё включают длинные пути, — в [zavisimosti.md](zavisimosti.md).

Коротко: команда из README (`eas build -p android --profile preview`) не может собрать APK, файла `eas.json` не было. Единственная android-команда, `npm run android`, делает debug-сборку, которая без Metro на телефоне не живёт. Даже настоящий release по шаблону Expo SDK 58 включает R8, а в проекте для него почти нет правил. Плюс на старте синхронно разбирался каталог из 17 179 продуктов, а сбой шрифта оставлял приложение на сплэше навсегда.
