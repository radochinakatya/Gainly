# Почему APK не запускается

Симптом один и тот же снаружи: иконка на телефоне, и приложение сразу закрывается или навсегда остаётся на сплэше. Внутри это несколько разных поломок. Ниже они по тому, насколько часто именно они дают такой симптом.

## 1. В APK нет автономного JS-бандла

`package.json` собирает Android так:

```json
"android": "expo run:android"
```

Это debug-сборка. В шаблоне Expo debug-варианты **не** кладут JS внутрь APK (`debuggableVariants` по умолчанию — `debug`). Приложение при старте ищет Metro. Телефон без компьютера в той же сети показывает «Unable to load script» и закрывается. Со стороны это «APK не запускается».

Release кладёт бандл командой `bundleCommand = "export:embed"` в `android/app/build.gradle`, но только если Gradle вообще смог вызвать `node`. В сгенерированном `build.gradle` путь к проекту считается так:

```gradle
["node", "-e", "require('expo/scripts/resolveAppEntry')", ...].execute(...)
```

Groovy не проверяет код возврата. Если демона Gradle запустили из Android Studio или из окружения, где `node` нет в `PATH` (на этой машине `node` в `PATH` нет), `execute()` получает пустую строку. Дальше Hermes либо не собирает байткод, либо в пакет попадает не тот файл. При `hermesEnabled=true` обычный JS-текст вместо байткода Hermes роняет процесс на первой же инструкции.

Проверено отдельно: `npx expo export --platform android` с Node в `PATH` проходит. React Compiler включён, бандл — `entry-….hbc`, 14 МБ, магия Hermes на месте. Значит JS сам по себе компилируется. Ломается упаковка, когда `node` для Gradle не виден.

`node scripts/verify-apk.mjs` (обёртка `scripts/verify-apk.sh` вызывает тот же файл) из-за этого отвергает пакет, если:

- нет `assets/*.bundle` или он меньше 500 КБ;
- первые байты не `c6 1f bc 03` (это заголовок Hermes bytecode);
- нет `lib/arm64-v8a` и `libhermes*.so`.

## 2. README собирает не APK

В README указано:

```bash
eas build -p android --profile preview
```

Файла `eas.json` не было. Профиля `preview` у EAS по умолчанию нет, а профиль `production` собирает **AAB** (Android App Bundle), не APK. AAB на телефон напрямую не ставится. Если его переименовать в `.apk` или прогнать через случайный конвертер, установка либо не проходит, либо пакет не стартует.

Добавлен `eas.json`: `preview` — APK для установки в обход магазина, `production` — AAB для Play, `development` — dev client.

## 3. R8 в release включён, правил нет

`npx expo prebuild` для SDK 58 / React Native 0.88 пишет в `android/gradle.properties`:

```
android.enableMinifyInReleaseBuilds=true
```

Debug (`expo run:android`) R8 не запускает, поэтому с Metro приложение может открываться, а release — нет. Типичный вылет: `ClassNotFoundException` / `NoSuchMethodError` в `Application.onCreate`, процесс умирает до первого кадра.

Свои правила в шаблоне — только Reanimated и TurboModule. Модуль `expo.modules.gainlysteps` туда не входил.

В `app.json` для `expo-build-properties` теперь `enableMinifyInReleaseBuilds: false` и `extraProguardRules` на `gainlysteps`, Reanimated и Worklets. Скрипт сборки по умолчанию тоже передаёт `-Pandroid.enableMinifyInReleaseBuilds=false`. Вернуть урезание: `GAINLY_MINIFY=1 bash scripts/build-apk.sh` и проверка на телефоне. APK станет больше, зато старт не зависит от полноты ProGuard.

## 4. Старт блокировался каталогом и сплэшем

`src/features/nutrition/catalog/products.json` — 1 732 061 байт, **17 179** строк. Раньше `src/shared/db/seed/index.ts` импортировал уже собранный массив `CATALOG_PRODUCTS`. Массив строился в момент загрузки модуля: JSON плюс регулярные выражения `isLiquid` на каждое название. Этот модуль тянет корневой `src/app/_layout.tsx`, то есть работа шла на JS-потоке **до** первого кадра, пока на экране системный сплэш. На слабом телефоне это упирается в ANR, система убивает процесс. Снаружи снова «не запустилось». Комментарий у `ensureCatalog` обещал фоновую дозагрузку, но импорт был статический.

Теперь каталог подключается через `import()` уже внутри `ensureCatalog`, порциями по 400 карточек, с `setTimeout(0)` между порциями. Пока корневой экран монтируется, JSON не разбирается.

Второй замок — шрифт Manrope:

```tsx
const loaded = fontsLoaded && ready;
if (!loaded) return null;
```

`useFonts` при ошибке так и оставляет `fontsLoaded === false`. `SplashScreen.hideAsync` не вызывается. Сплэш висит бесконечно. Теперь экран открывается и при ошибке шрифта (системный шрифт вместо Manrope), а база, которая не ответила за 12 секунд, больше не держит сплэш. Ошибка отрисовки ловится `RootErrorBoundary`: в release красного экрана нет, без границы это пустое закрытие.

## 5. Набор ABI и страницы 16 КБ

Шаблон кладёт `armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64`. Если собрать только под эмулятор (`x86_64`), телефон ответит `INSTALL_FAILED_NO_MATCHING_ABIS`. Скрипт по умолчанию кладёт `arm64-v8a` и `armeabi-v7a`. Полный набор: `GAINLY_ABIS=armeabi-v7a,arm64-v8a,x86,x86_64`.

`expo.useLegacyPackaging=false`: `.so` лежат в APK несжатыми и должны быть выровнены на 16 КБ. Иначе Android 15+ убивает приложение на `dlopen`. NDK шаблона — `27.1.12297006`, у него выравнивание есть. `verify-apk.sh` гоняет `zipalign -c -P 16`, если build-tools уже скачаны.

`minSdkVersion` = 29 (Android 10). Более старый телефон пакет не установит. Опускать порог нельзя вслепую: разрешение датчика шагов и Samsung Health завязаны на Android 10.

## 6. Что проверено и чего нет

| Проверка | Результат |
| --- | --- |
| `tsc --noEmit` | без ошибок |
| `expo export --platform android` | бандл Hermes 14 МБ, `src/app` подхвачен как корень роутера |
| `expo prebuild --platform android` | `com.gainly.app`, `compileSdk` 37, `targetSdk` 36, `newArchEnabled=true`, `hermesEnabled=true` |
| `npm ci` на исходном lock-файле | падал: lock не совпадал с деревом (нет `@react-native/metro-config@0.88.1` и ещё ряда пакетов Metro). `npm install` обновил `package-lock.json` |
| Установка APK на телефон | не делалась: нет Android SDK и устройства |

`expo-router/js-tabs`, который используют вкладки, в `expo-router@58.0.28` есть. В `BottomTabBarProps` приходят и `insets`, и `navigateToTab`, пустой `insets` таббар не получает. Это не причина вылета.

Нативный модуль шагов при отсутствии `libs/samsung-health-data-api.aar` собирает заглушку и на старте не вызывается. К вылету до первого кадра он не относится. Ошибка Samsung Health показывается уже на экране настроек шагов.
