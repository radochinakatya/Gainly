#!/usr/bin/env bash
# Собирает автономный release-APK Gainly: JS зашит внутрь, подпись есть, arm64 на месте.
# Результат: apk/gainly-<версия>-release.apk
#
#   bash scripts/build-apk.sh
#   bash scripts/build-apk.sh --install     # ещё и ставит на подключённый телефон
#
# Переменные:
#   GAINLY_ABIS=arm64-v8a,armeabi-v7a   какие процессоры класть в APK (по умолчанию только arm64-v8a; x86_64 нужен лишь эмулятору)
#   GAINLY_MINIFY=0                     выключить R8 (по умолчанию включён: резко уменьшает dex; если release падает на старте, соберите с 0)
#   GAINLY_JAVA_HOME=/usr/lib/jvm/...   какой JDK использовать
#   ANDROID_HOME=...                    уже установленный Android SDK
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# Git Bash на Windows 11: те же шаги, что и powershell-скрипт (gradlew.bat, sdk.dir, короткие пути C++).
case "$(uname -s 2>/dev/null || true)" in
  MINGW*|MSYS*|CYGWIN*)
    exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$ROOT/scripts/build-apk.ps1" "$@"
    ;;
esac

INSTALL=0
if [[ "${1:-}" == "--install" ]]; then
  INSTALL=1
fi

log() { printf '\n== %s\n' "$*"; }

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "не найдена команда: $1" >&2
    exit 1
  fi
}

# --- Node -------------------------------------------------------------------
# Gradle вызывает именно команду `node` из PATH. Если её нет, export:embed
# молча получает пустой путь, и в APK не попадает бандл.
ensure_node() {
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    return
  fi
  local dest="$ROOT/.tools/node"
  local ver="24.11.1"
  if [[ ! -x "$dest/bin/node" ]]; then
    log "Node.js не в PATH, скачиваю $ver в .tools/node"
    need curl
    local tmp
    tmp="$(mktemp -d)"
    curl -fsSL -o "$tmp/node.tar.xz" "https://nodejs.org/dist/v${ver}/node-v${ver}-linux-x64.tar.xz"
    tar -xJf "$tmp/node.tar.xz" -C "$tmp"
    rm -rf "$dest"
    mkdir -p "$ROOT/.tools"
    mv "$tmp/node-v${ver}-linux-x64" "$dest"
    rm -rf "$tmp"
  fi
  export PATH="$dest/bin:$PATH"
}
ensure_node
log "node $(node -v), npm $(npm -v)"

# --- JDK --------------------------------------------------------------------
# На этой машине по умолчанию JDK 25. Шаблон Expo SDK 58 собирается Gradle 9 / AGP 9.
# Для сборки берём JDK 21, если он установлен: на нём AGP точно поддерживается.
pick_java() {
  if [[ -n "${GAINLY_JAVA_HOME:-}" ]]; then
    echo "$GAINLY_JAVA_HOME"
    return
  fi
  local c
  for c in /usr/lib/jvm/java-21-openjdk /usr/lib/jvm/java-21-openjdk-21 /usr/lib/jvm/java-21 /usr/lib/jvm/java-17-openjdk /usr/lib/jvm/java-17; do
    if [[ -x "$c/bin/java" ]]; then
      echo "$c"
      return
    fi
  done
  if [[ -n "${JAVA_HOME:-}" && -x "${JAVA_HOME}/bin/java" ]]; then
    echo "$JAVA_HOME"
    return
  fi
  echo ""
}
JAVA_HOME="$(pick_java)"
if [[ -z "$JAVA_HOME" ]]; then
  echo "нужен JDK 21 (или 17). На Fedora: sudo dnf install java-21-openjdk-devel" >&2
  exit 1
fi
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
log "java ($JAVA_HOME)"
java -version

# --- зависимости ------------------------------------------------------------
log "npm ci"
if [[ -f package-lock.json ]]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi

# --- версии SDK из React Native, чтобы не разойтись с шаблоном -------------
TOML="node_modules/react-native/gradle/libs.versions.toml"
COMPILE_SDK="$(sed -n 's/^compileSdk = "\(.*\)"/\1/p' "$TOML")"
BUILD_TOOLS="$(sed -n 's/^buildTools = "\(.*\)"/\1/p' "$TOML")"
NDK_VER="$(sed -n 's/^ndkVersion = "\(.*\)"/\1/p' "$TOML")"
COMPILE_SDK="${COMPILE_SDK:-37}"
BUILD_TOOLS="${BUILD_TOOLS:-37.0.0}"
NDK_VER="${NDK_VER:-27.1.12297006}"

# --- Android SDK ------------------------------------------------------------
export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/.gainly/android-sdk}}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
mkdir -p "$ANDROID_HOME"

if [[ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]]; then
  log "скачиваю Android command-line tools"
  need curl
  need unzip
  xml="$(curl -fsSL https://dl.google.com/android/repository/repository2-1.xml)"
  zip_name="$(printf '%s\n' "$xml" | sed -n 's/.*<sdk:url>\(commandlinetools-linux-[^<]*\.zip\)<\/sdk:url>.*/\1/p' | head -1)"
  if [[ -z "$zip_name" ]]; then
    echo "не удалось найти commandlinetools в репозитории Android SDK" >&2
    exit 1
  fi
  tmp="$(mktemp -d)"
  curl -fL --retry 3 -o "$tmp/cmd.zip" "https://dl.google.com/android/repository/${zip_name}"
  rm -rf "$ANDROID_HOME/cmdline-tools"
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  unzip -q "$tmp/cmd.zip" -d "$ANDROID_HOME/cmdline-tools"
  # архив распаковывается в cmdline-tools/, а sdkmanager ищет cmdline-tools/latest/
  if [[ -d "$ANDROID_HOME/cmdline-tools/cmdline-tools" ]]; then
    mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  fi
  rm -rf "$tmp"
fi
SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
yes | "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --licenses >/dev/null || true
log "пакеты Android SDK: platform $COMPILE_SDK, build-tools $BUILD_TOOLS, ndk $NDK_VER"
"$SDKMANAGER" --sdk_root="$ANDROID_HOME" --install \
  "platform-tools" \
  "platforms;android-${COMPILE_SDK}" \
  "build-tools;${BUILD_TOOLS}" \
  "ndk;${NDK_VER}"

# --- нативный проект --------------------------------------------------------
log "чищу чужие промежуточные файлы модуля шагов"
rm -rf modules/gainly-steps/android/build modules/gainly-steps/android/.cxx

log "expo prebuild"
export EXPO_NO_TELEMETRY=1
export CI=1
npx expo prebuild --platform android --clean --no-install

printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties

ABIS="${GAINLY_ABIS:-arm64-v8a}"
MINIFY="${GAINLY_MINIFY:-true}"
if [[ "$MINIFY" == "0" || "$MINIFY" == "false" ]]; then
  MINIFY=false
else
  MINIFY=true
fi

log "Gradle assembleRelease (ABI: $ABIS, minify: $MINIFY)"
(
  cd android
  # node обязан быть виден демону Gradle: иначе бандл в APK не попадёт.
  ./gradlew --no-daemon :app:assembleRelease \
    -PreactNativeArchitectures="$ABIS" \
    -Pandroid.enableMinifyInReleaseBuilds="$MINIFY"
)

BUILT="$(find android/app/build/outputs/apk/release -name '*.apk' -type f -print -quit)"
if [[ -z "$BUILT" ]]; then
  echo "Gradle закончился без APK" >&2
  exit 1
fi

log "проверка APK"
node "$ROOT/scripts/verify-apk.mjs" "$BUILT"

VERSION="$(node -p "require('./app.json').expo.version")"
mkdir -p "$ROOT/apk"
OUT="$ROOT/apk/gainly-${VERSION}-release.apk"
cp -f "$BUILT" "$OUT"
log "готово: $OUT"
echo "Поставить на телефон: adb install -r \"$OUT\" && adb shell am start -n com.gainly.app/.MainActivity"

if [[ "$INSTALL" == "1" ]]; then
  ADB="$ANDROID_HOME/platform-tools/adb"
  if [[ ! -x "$ADB" ]]; then
    ADB="$(command -v adb || true)"
  fi
  if [[ -z "$ADB" ]]; then
    echo "adb не найден, APK собран, но не установлен" >&2
    exit 1
  fi
  "$ADB" install -r "$OUT"
  "$ADB" shell am start -n com.gainly.app/.MainActivity
fi
