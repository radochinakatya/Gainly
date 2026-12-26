# Собирает автономный release-APK Gainly на Windows 11.
# JS зашит внутрь, подпись есть, arm64 на месте.
# Результат: apk\gainly-<версия>-release.apk
#
#   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 --install
#   powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1 --clean
#
# По умолчанию сборка инкрементальная:
#   - npm ci запускается, только если изменились package.json или package-lock.json;
#   - expo prebuild --clean запускается, только если изменились app.json, plugins, assets, конфиги модулей
#     или зависимости (иначе android\ и android\app\build сохраняются, и Gradle не собирает C++ заново);
#   - Gradle работает через daemon с кешем сборки.
# --clean: переустановить node_modules, пересоздать android\ и собрать без daemon (как раньше).
#
# Переменные те же, что у scripts/build-apk.sh:
#   GAINLY_ABIS, GAINLY_MINIFY, GAINLY_JAVA_HOME, ANDROID_HOME
# По умолчанию: только arm64-v8a и R8 включён (маленький APK).
# Для эмулятора: $env:GAINLY_ABIS = 'arm64-v8a,x86_64'. Если release с R8 падает на старте: $env:GAINLY_MINIFY = '0'
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Install = $args -contains '--install'
$Clean = $args -contains '--clean'

# SHA-256 по списку файлов (путь + содержимое) и дополнительной строке.
function Get-InputsHash([string[]]$Files, [string]$Salt = '') {
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append($Salt).Append("`n")
  foreach ($f in ($Files | Sort-Object -Unique)) {
    if (Test-Path -LiteralPath $f -PathType Leaf) {
      $rel = $f.Substring($Root.Length)
      [void]$sb.Append($rel).Append(':').Append((Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash).Append("`n")
    }
  }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($sb.ToString())
  return ([BitConverter]::ToString($sha.ComputeHash($bytes)) -replace '-', '')
}

function Read-StampFile([string]$Path) {
  if (Test-Path -LiteralPath $Path) { return (Get-Content -LiteralPath $Path -Raw).Trim() }
  return ''
}

function Write-Log([string]$Message) {
  Write-Host ""
  Write-Host "== $Message"
}

function Exit-IfFailed([string]$What) {
  if ($LASTEXITCODE -ne 0) {
    Write-Host "$What завершился с кодом $LASTEXITCODE"
    exit $LASTEXITCODE
  }
}

# Gradle вызывает команду node из PATH. Без неё в APK не попадает бандл.
function Ensure-Node {
  if (Get-Command node -ErrorAction SilentlyContinue) { return }
  $ver = '24.11.1'
  $dest = Join-Path $Root '.tools\node'
  if (-not (Test-Path (Join-Path $dest 'node.exe'))) {
    Write-Log "Node.js не в PATH, скачиваю $ver в .tools\node"
    $tmp = Join-Path $env:TEMP ("gainly-node-" + [guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    $zip = Join-Path $tmp 'node.zip'
    Invoke-WebRequest -Uri "https://nodejs.org/dist/v$ver/node-v$ver-win-x64.zip" -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $unpacked = Join-Path $tmp "node-v$ver-win-x64"
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    Move-Item $unpacked $dest
    Remove-Item $tmp -Recurse -Force
  }
  $env:PATH = "$dest;$env:PATH"
}

function Test-JdkHome([string]$Dir) {
  return [bool]($Dir -and (Test-Path (Join-Path $Dir 'bin\java.exe')))
}

function Find-Java {
  if (Test-JdkHome $env:GAINLY_JAVA_HOME) { return $env:GAINLY_JAVA_HOME }
  $globs = @(
    'C:\Program Files\Eclipse Adoptium\jdk-21*',
    'C:\Program Files\Java\jdk-21*',
    'C:\Program Files\Microsoft\jdk-21*',
    'C:\Program Files\Eclipse Adoptium\jdk-17*',
    'C:\Program Files\Java\jdk-17*',
    'C:\Program Files\Microsoft\jdk-17*',
    'C:\Program Files\Android\Android Studio\jbr'
  )
  foreach ($pattern in $globs) {
    foreach ($item in @(Get-Item $pattern -ErrorAction SilentlyContinue)) {
      if (Test-JdkHome $item.FullName) { return $item.FullName }
    }
  }
  if (Test-JdkHome $env:JAVA_HOME) { return $env:JAVA_HOME }
  return $null
}

# ninja на Windows не создаёт папки длиннее 260 символов. Короткий каталог должен существовать до prebuild.
function Ensure-CxxDir {
  foreach ($candidate in @('C:\gcxx', 'C:\Users\Public\gcxx')) {
    try {
      if (-not (Test-Path $candidate)) {
        New-Item -ItemType Directory -Path $candidate -ErrorAction Stop | Out-Null
      }
      return ($candidate -replace '\\', '/')
    } catch {
      continue
    }
  }
  throw 'Не удалось создать C:\gcxx или C:\Users\Public\gcxx. Создайте одну из этих папок и повторите сборку.'
}

# ninja 1.10 из CMake SDK не открывает пути длиннее 260 символов даже при LongPathsEnabled, а объектные файлы
# codegen (gesture-handler и др.) туда не помещаются. Gradle получает копию того же CMake с ninja 1.12+.
$CmakeVer = '3.22.1'
$NinjaVer = '1.13.2'
function Ensure-LongPathCmake {
  $dest = Join-Path $Root ".tools\cmake-$CmakeVer-ninja-$NinjaVer"
  if (Test-Path (Join-Path $dest 'bin\ninja.exe')) { return $dest }
  $sdkCmake = Join-Path $AndroidHome "cmake\$CmakeVer"
  if (-not (Test-Path (Join-Path $sdkCmake 'bin\cmake.exe'))) {
    throw "В Android SDK нет cmake $CmakeVer ($sdkCmake). Поставьте пакет cmake;$CmakeVer через Android Studio или sdkmanager."
  }
  Write-Log "готовлю CMake $CmakeVer с ninja $NinjaVer в .tools"
  $tmp = Join-Path $env:TEMP ("gainly-ninja-" + [guid]::NewGuid().ToString('n'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = Join-Path $tmp 'ninja.zip'
  Invoke-WebRequest -Uri "https://github.com/ninja-build/ninja/releases/download/v$NinjaVer/ninja-win.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $staging = "$dest.part"
  if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
  Copy-Item $sdkCmake $staging -Recurse
  Copy-Item (Join-Path $tmp 'ninja.exe') (Join-Path $staging 'bin\ninja.exe') -Force
  Remove-Item $tmp -Recurse -Force
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  Move-Item $staging $dest
  return $dest
}

function Invoke-SdkManager([string[]]$SdkArgs) {
  $quoted = foreach ($a in $SdkArgs) {
    if ($a -match '[\s;]') { '"' + $a + '"' } else { $a }
  }
  & cmd.exe /c "`"$SdkManager`" $($quoted -join ' ')"
}

Ensure-Node
Write-Log "node $(node -v), npm $(npm -v)"

$JavaHome = Find-Java
if (-not $JavaHome) {
  Write-Error "Нужен JDK 21 (или 17). Поставьте Temurin 21: https://adoptium.net/temurin/releases/?os=windows&version=21"
  exit 1
}
$env:JAVA_HOME = $JavaHome
$env:PATH = "$(Join-Path $JavaHome 'bin');$env:PATH"
Write-Log "java ($JavaHome)"
& java -version
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$lockFile = Join-Path $Root 'package-lock.json'
$nodeStamp = Join-Path $Root 'node_modules\.gainly-deps.hash'
$depsHash = Get-InputsHash @((Join-Path $Root 'package.json'), $lockFile)
if (-not $Clean -and (Test-Path $lockFile) -and ((Read-StampFile $nodeStamp) -eq $depsHash)) {
  Write-Log 'npm ci пропущен: package.json и package-lock.json не менялись (для переустановки: --clean)'
} else {
  Write-Log "npm ci"
  if (Test-Path $lockFile) {
    npm ci --no-audit --no-fund
  } else {
    npm install --no-audit --no-fund
  }
  Exit-IfFailed 'npm'
  Set-Content -LiteralPath $nodeStamp -Value $depsHash -Encoding ascii
}

$tomlPath = Join-Path $Root 'node_modules\react-native\gradle\libs.versions.toml'
$toml = Get-Content $tomlPath -Raw
$CompileSdk = if ($toml -match '(?m)^compileSdk = "([^"]+)"') { $Matches[1] } else { '37' }
$BuildTools = if ($toml -match '(?m)^buildTools = "([^"]+)"') { $Matches[1] } else { '37.0.0' }
$NdkVer = if ($toml -match '(?m)^ndkVersion = "([^"]+)"') { $Matches[1] } else { '27.1.12297006' }

if ($env:ANDROID_HOME) {
  $AndroidHome = $env:ANDROID_HOME
} elseif ($env:ANDROID_SDK_ROOT) {
  $AndroidHome = $env:ANDROID_SDK_ROOT
} elseif (Test-Path (Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools')) {
  $AndroidHome = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
} else {
  $AndroidHome = Join-Path $env:USERPROFILE '.gainly\android-sdk'
}
$env:ANDROID_HOME = $AndroidHome
$env:ANDROID_SDK_ROOT = $AndroidHome
New-Item -ItemType Directory -Path $AndroidHome -Force | Out-Null

$SdkManager = Join-Path $AndroidHome 'cmdline-tools\latest\bin\sdkmanager.bat'
if (-not (Test-Path $SdkManager)) {
  Write-Log 'скачиваю Android command-line tools'
  $repo = Invoke-WebRequest -Uri 'https://dl.google.com/android/repository/repository2-1.xml' -UseBasicParsing
  $zipName = [regex]::Match($repo.Content, 'commandlinetools-win-[^<]+\.zip').Value
  if (-not $zipName) { throw 'не удалось найти commandlinetools-win в репозитории Android SDK' }
  $tmp = Join-Path $env:TEMP ("gainly-sdk-" + [guid]::NewGuid().ToString('n'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = Join-Path $tmp 'cmd.zip'
  Invoke-WebRequest -Uri "https://dl.google.com/android/repository/$zipName" -OutFile $zip -UseBasicParsing
  $toolsRoot = Join-Path $AndroidHome 'cmdline-tools'
  if (Test-Path $toolsRoot) { Remove-Item $toolsRoot -Recurse -Force }
  New-Item -ItemType Directory -Path $toolsRoot -Force | Out-Null
  Expand-Archive -Path $zip -DestinationPath $toolsRoot -Force
  $nested = Join-Path $toolsRoot 'cmdline-tools'
  if (Test-Path $nested) { Move-Item $nested (Join-Path $toolsRoot 'latest') }
  Remove-Item $tmp -Recurse -Force
  $SdkManager = Join-Path $AndroidHome 'cmdline-tools\latest\bin\sdkmanager.bat'
}

Write-Log "пакеты Android SDK: platform $CompileSdk, build-tools $BuildTools, ndk $NdkVer"
$yesFile = Join-Path $env:TEMP 'gainly-sdk-yes.txt'
Set-Content -Path $yesFile -Value (((1..200 | ForEach-Object { 'y' }) -join "`r`n") + "`r`n") -Encoding ascii
& cmd.exe /c "`"$SdkManager`" --sdk_root=`"$AndroidHome`" --licenses < `"$yesFile`""
Invoke-SdkManager @(
  "--sdk_root=$AndroidHome",
  '--install',
  'platform-tools',
  "platforms;android-$CompileSdk",
  "build-tools;$BuildTools",
  "ndk;$NdkVer",
  "cmake;$CmakeVer"
)
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$CmakeDir = Ensure-LongPathCmake
Write-Log "CMake для Gradle: $CmakeDir"

$longPaths = Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -ErrorAction SilentlyContinue
if (-not $longPaths -or $longPaths.LongPathsEnabled -ne 1) {
  Write-Host "В Windows выключены длинные пути. Если ninja напишет «No such file or directory», включите их от администратора:"
  Write-Host "  New-ItemProperty -Path HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem -Name LongPathsEnabled -Value 1 -PropertyType DWord -Force"
}
if ($Root.Length -gt 80) {
  Write-Host "Путь к проекту длинный ($($Root.Length) символов). На Windows 11 сборка C++ надёжнее из короткого каталога, например C:\src\gainly."
}

$cxx = Ensure-CxxDir
$env:GAINLY_CXX_ROOT = $cxx
Write-Log "кэш CMake: $cxx"

# Всё, от чего зависит содержимое android\ после prebuild. Исходники самих модулей (.kt, .ts) сюда не входят:
# Gradle подхватывает их напрямую и пересобирает только изменённое.
$prebuildFiles = @(
  (Join-Path $Root 'app.json'),
  (Join-Path $Root 'package.json'),
  $lockFile
)
foreach ($dir in @('plugins', 'assets')) {
  $p = Join-Path $Root $dir
  if (Test-Path $p) { $prebuildFiles += @(Get-ChildItem $p -Recurse -File | ForEach-Object { $_.FullName }) }
}
$modulesDir = Join-Path $Root 'modules'
if (Test-Path $modulesDir) {
  foreach ($m in @(Get-ChildItem $modulesDir -Directory)) {
    foreach ($rel in @('expo-module.config.json', 'package.json', 'android\build.gradle')) {
      $prebuildFiles += Join-Path $m.FullName $rel
    }
  }
}
$prebuildHash = Get-InputsHash $prebuildFiles "cxx=$cxx"
$prebuildStamp = Join-Path $Root 'android\.gainly-prebuild.hash'
$androidReady = Test-Path (Join-Path $Root 'android\gradlew.bat')

if (-not $Clean -and $androidReady -and ((Read-StampFile $prebuildStamp) -eq $prebuildHash)) {
  Write-Log 'expo prebuild пропущен: нативная конфигурация не менялась, android\ сохранён (для пересоздания: --clean)'
} else {
  Write-Log 'чищу промежуточные файлы модуля шагов'
  foreach ($dir in @('modules\gainly-steps\android\build', 'modules\gainly-steps\android\.cxx')) {
    $path = Join-Path $Root $dir
    if (Test-Path $path) { Remove-Item $path -Recurse -Force }
  }

  Write-Log 'expo prebuild'
  $env:EXPO_NO_TELEMETRY = '1'
  $env:CI = '1'
  & node (Join-Path $Root 'node_modules\expo\bin\cli') prebuild --platform android --clean --no-install
  Exit-IfFailed 'expo prebuild'
  Set-Content -LiteralPath $prebuildStamp -Value $prebuildHash -Encoding ascii
}

$gradleFile = Join-Path $Root 'android\app\build.gradle'
$gradleText = Get-Content $gradleFile -Raw
if ($gradleText -notmatch 'gainlyShortCxx') {
  throw "prebuild не вставил короткий путь C++ в android\app\build.gradle. Плагин plugins\withShortCxxPath.js должен отработать на Windows."
}
$rootGradleText = Get-Content (Join-Path $Root 'android\build.gradle') -Raw
if ($rootGradleText -notmatch 'gainlyShortCxxLibs') {
  throw "prebuild не вставил короткий путь C++ для библиотек в android\build.gradle. Плагин plugins\withShortCxxPath.js должен отработать на Windows."
}

$sdkForward = $AndroidHome -replace '\\', '/'
$cmakeForward = $CmakeDir -replace '\\', '/'
[System.IO.File]::WriteAllText((Join-Path $Root 'android\local.properties'), "sdk.dir=$sdkForward`ncmake.dir=$cmakeForward`n")

$Abis = if ($env:GAINLY_ABIS) { $env:GAINLY_ABIS } else { 'arm64-v8a' }
$Minify = if ($env:GAINLY_MINIFY -eq '0' -or $env:GAINLY_MINIFY -eq 'false') { 'false' } else { 'true' }

Write-Log "Gradle assembleRelease (ABI: $Abis, minify: $Minify, режим: $(if ($Clean) { 'чистая сборка, без daemon' } else { 'инкрементальная, daemon' }))"
$gradleArgs = @(':app:assembleRelease', "-PreactNativeArchitectures=$Abis", "-Pandroid.enableMinifyInReleaseBuilds=$Minify")
if ($Clean) { $gradleArgs = @('--no-daemon') + $gradleArgs }
Push-Location (Join-Path $Root 'android')
try {
  & .\gradlew.bat @gradleArgs
  Exit-IfFailed 'gradlew'
} finally {
  Pop-Location
}

$built = Get-ChildItem (Join-Path $Root 'android\app\build\outputs\apk\release') -Filter '*.apk' | Select-Object -First 1
if (-not $built) { throw 'Gradle закончился без APK' }

Write-Log 'проверка APK'
& node (Join-Path $Root 'scripts\verify-apk.mjs') $built.FullName
Exit-IfFailed 'проверка APK'

$version = node -p "require('./app.json').expo.version"
$apkDir = Join-Path $Root 'apk'
New-Item -ItemType Directory -Path $apkDir -Force | Out-Null
$out = Join-Path $apkDir "gainly-$version-release.apk"
Copy-Item $built.FullName $out -Force
Write-Log "готово: $out"
Write-Host "Поставить на телефон: adb install -r `"$out`" && adb shell am start -n com.gainly.app/.MainActivity"

if ($Install) {
  $adb = Join-Path $AndroidHome 'platform-tools\adb.exe'
  if (-not (Test-Path $adb)) {
    $cmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($cmd) { $adb = $cmd.Source }
  }
  if (-not $adb -or -not (Test-Path $adb)) {
    Write-Error 'adb не найден, APK собран, но не установлен'
    exit 1
  }
  & $adb install -r $out
  Exit-IfFailed 'adb install'
  & $adb shell am start -n com.gainly.app/.MainActivity
  Exit-IfFailed 'adb shell'
}
