# Логика Makefile.win: ключ подписи, версия, сборка APK, файлы релиза и публикация на GitHub.
# Запускается через make -f Makefile.win <цель>, но работает и напрямую:
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\release-win.ps1 help
#
# Устроено по образцу PasaMusicPlayer: проверки, версия, сборка, коммит, тег, push, gh release create.

param(
  [Parameter(Position = 0)][string]$Command = 'help',
  [string]$Version = '',
  [string]$Code = '',
  [string]$Branch = 'main',
  [string]$Notes = '',
  [string]$Confirm = '',
  [string]$SkipCheck = ''
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$AppName = 'Gainly'
$ApkPrefix = 'gainly'
$KeyDir = Join-Path $Root 'keystore'
$KeyProps = Join-Path $KeyDir 'keystore.properties'
$KeyFile = Join-Path $KeyDir 'gainly-release.jks'
$KeyAlias = 'gainly'
$ApkDir = Join-Path $Root 'apk'

# ---------- общие помощники ----------

function Fail([string]$Message) {
  Write-Host $Message -ForegroundColor Red
  exit 1
}

function Write-Log([string]$Message) {
  Write-Host ''
  Write-Host "== $Message"
}

function Invoke-Git { & git -C $Root @args }

function Test-Git {
  $null = & git -C $Root @args 2>$null
  return ($LASTEXITCODE -eq 0)
}

function Invoke-GitStrict {
  & git -C $Root @args
  if ($LASTEXITCODE -ne 0) { Fail "git $($args -join ' ') завершился с кодом $LASTEXITCODE" }
}

function Assert-Tool([string]$Name, [string]$Hint) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) { Fail "Не найден $Name. $Hint" }
}

function Get-AppVersion {
  $path = Join-Path $Root 'app.json'
  $app = [System.IO.File]::ReadAllText($path, $Utf8) | ConvertFrom-Json
  $name = $app.expo.version
  $code = $app.expo.android.versionCode
  if (-not $name -or -not $code) { Fail 'Не удалось прочитать expo.version и expo.android.versionCode из app.json' }
  return [pscustomobject]@{ Name = [string]$name; Code = [int]$code; Tag = "v$name" }
}

function Update-TextFile([string]$Path, [string]$Pattern, [string]$Replacement, [bool]$Required) {
  $text = [System.IO.File]::ReadAllText($Path, $Utf8)
  $re = New-Object System.Text.RegularExpressions.Regex($Pattern)
  if (-not $re.IsMatch($text)) {
    if ($Required) { Fail "В $Path не найдено поле по шаблону $Pattern" }
    return
  }
  [System.IO.File]::WriteAllText($Path, $re.Replace($text, $Replacement, 1), $Utf8)
}

function Set-AppVersion([string]$NewName, [int]$NewCode) {
  $appJson = Join-Path $Root 'app.json'
  Update-TextFile $appJson '("version"\s*:\s*")[^"]+(")' ('${1}' + $NewName + '${2}') $true
  Update-TextFile $appJson '("versionCode"\s*:\s*)\d+' ('${1}' + $NewCode) $true
  $pkgJson = Join-Path $Root 'package.json'
  Update-TextFile $pkgJson '(?m)^(  "version"\s*:\s*")[^"]+(")' ('${1}' + $NewName + '${2}') $false
}

function Test-SemVer([string]$Text) { return ($Text -match '^\d+\.\d+\.\d+$') }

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

function Get-AndroidHome {
  if ($env:ANDROID_HOME) { return $env:ANDROID_HOME }
  if ($env:ANDROID_SDK_ROOT) { return $env:ANDROID_SDK_ROOT }
  $local = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  if (Test-Path (Join-Path $local 'platform-tools')) { return $local }
  return (Join-Path $env:USERPROFILE '.gainly\android-sdk')
}

# Самая свежая версия утилиты из build-tools (aapt.exe, apksigner.bat и т.п.).
function Find-BuildTool([string]$Name) {
  $root = Join-Path (Get-AndroidHome) 'build-tools'
  if (-not (Test-Path $root)) { return $null }
  $dirs = Get-ChildItem $root -Directory | Sort-Object { try { [version]$_.Name } catch { [version]'0.0' } } -Descending
  foreach ($dir in $dirs) {
    foreach ($file in @("$Name.exe", "$Name.bat")) {
      $candidate = Join-Path $dir.FullName $file
      if (Test-Path $candidate) { return $candidate }
    }
  }
  return $null
}

function Find-Adb {
  $candidate = Join-Path (Get-AndroidHome) 'platform-tools\adb.exe'
  if (Test-Path $candidate) { return $candidate }
  $cmd = Get-Command adb -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Get-ApkPath([string]$VersionName) {
  return (Join-Path $ApkDir "$ApkPrefix-$VersionName-release.apk")
}

function Assert-Key {
  if (-not (Test-Path $KeyProps)) {
    Fail 'Нет ключа подписи keystore\keystore.properties. Сначала выполните: make -f Makefile.win key'
  }
}

function Assert-Gh {
  Assert-Tool 'gh' 'Поставьте GitHub CLI: winget install --id GitHub.cli, затем: gh auth login'
  & gh auth status *> $null
  if ($LASTEXITCODE -ne 0) { Fail 'Нет входа в GitHub. Выполните: gh auth login' }
}

function Test-TreeClean { return (-not (Invoke-Git status --porcelain -- .)) }

# ---------- команды ----------

function Cmd-Help {
  $v = Get-AppVersion
  @"
${AppName}: сборка APK и релиз на GitHub (Windows)

Запуск из папки проекта: make -f Makefile.win <цель>

  key               создать ключ подписи release APK, если его ещё нет
  version           показать версию, versionCode и тег
  bump VERSION=1.0.1 [CODE=5]
                    поднять версию в app.json и package.json
  check             typecheck и тесты (jest)
  apk               собрать release APK (apk\$ApkPrefix-<версия>-release.apk)
  release           собрать подписанный APK и подготовить SHA-256 и заметки
  dist              подготовить SHA-256 и заметки для уже собранного APK
  verify            проверить подпись и содержимое APK
  install           поставить собранный APK на телефон по кабелю (adb)
  tag               создать локальный git-тег v<версия>, без push
  notes             показать черновик заметок к релизу
  github-status     проверить git, gh, вход и список релизов
  github-release VERSION=1.0.1
                    версия, проверки, сборка, коммит, тег, push и релиз на GitHub
  publish           проверить готовность уже собранного релиза
  publish CONFIRM=yes
                    отправить тег и создать релиз на GitHub
  clean             удалить apk\ и сгенерированную папку android\

Параметры: RELEASE_BRANCH=main, SKIP_CHECK=1 (не гонять тесты), NOTES=файл.md (свои заметки).

Текущая версия: $($v.Name) (versionCode $($v.Code)), тег $($v.Tag)
"@ | Write-Host
}

function Cmd-Version {
  $v = Get-AppVersion
  Write-Host "versionName=$($v.Name) versionCode=$($v.Code) tag=$($v.Tag)"
}

function Cmd-Key {
  if ((Test-Path $KeyProps) -or (Test-Path $KeyFile)) {
    Write-Host "Ключ уже есть в $KeyDir"
    Fail 'Повторно создавать его нельзя: обновления должны подписываться тем же ключом.'
  }
  $java = Find-Java
  if (-not $java) { Fail 'Не найден JDK с keytool. Поставьте Temurin 21: winget install EclipseAdoptium.Temurin.21.JDK' }
  $keytool = Join-Path $java 'bin\keytool.exe'
  if (-not (Test-Path $keytool)) { Fail "Нет keytool.exe в $java\bin" }

  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $password = ([Convert]::ToBase64String($bytes) -replace '[^A-Za-z0-9]', '').Substring(0, 32)

  New-Item -ItemType Directory -Path $KeyDir -Force | Out-Null
  & $keytool -genkeypair `
    -keystore $KeyFile `
    -storetype JKS `
    -alias $KeyAlias `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -storepass $password `
    -keypass $password `
    -dname "CN=$AppName, OU=Mobile, O=$AppName, C=RU" 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $KeyFile)) { Fail 'keytool не создал ключ' }

  $props = "storeFile=keystore/gainly-release.jks`nstorePassword=$password`nkeyAlias=$KeyAlias`nkeyPassword=$password`n"
  [System.IO.File]::WriteAllText($KeyProps, $props, $Utf8)

  Write-Host 'Создан ключ подписи:'
  Write-Host "  $KeyFile"
  Write-Host "  $KeyProps"
  Write-Host ''
  Write-Host 'Сделайте резервную копию папки keystore вне компьютера.'
  Write-Host 'Без этого ключа нельзя выпускать обновления поверх уже установленного приложения.'
}

function Cmd-Bump {
  if (-not $Version) { Fail 'Укажите версию: make -f Makefile.win bump VERSION=1.0.1' }
  if (-not (Test-SemVer $Version)) { Fail 'Версия должна быть в виде 1.0.1' }
  $cur = Get-AppVersion
  $newCode = if ($Code) { $Code } else { $cur.Code + 1 }
  if ($newCode -notmatch '^\d+$') { Fail 'versionCode должен быть целым числом' }
  $newCode = [int]$newCode
  if ($newCode -le $cur.Code) { Fail "Новый versionCode ($newCode) должен быть больше текущего ($($cur.Code))." }
  Set-AppVersion $Version $newCode
  Write-Host "Версия обновлена: $($cur.Name) ($($cur.Code)) -> $Version ($newCode)"
  Write-Host 'Дальше: make -f Makefile.win release'
  Write-Host 'Локальный git-тег без публикации: make -f Makefile.win tag (после коммита)'
}

function Cmd-Check {
  if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
    Write-Log 'npm ci'
    & npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Fail 'npm ci завершился с ошибкой' }
  }
  Write-Log 'typecheck'
  & npm run typecheck
  if ($LASTEXITCODE -ne 0) { Fail 'typecheck не прошёл' }
  Write-Log 'тесты'
  & npm test -- --ci
  if ($LASTEXITCODE -ne 0) { Fail 'тесты не прошли' }
}

function Cmd-Apk([string[]]$Extra = @()) {
  if (-not (Test-Path $KeyProps)) {
    Write-Host 'Внимание: нет keystore\keystore.properties, APK будет подписан debug-ключом. Для публикации сначала: make -f Makefile.win key' -ForegroundColor Yellow
  }
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root 'scripts\build-apk.ps1') @Extra
  if ($LASTEXITCODE -ne 0) { Fail "Сборка APK завершилась с кодом $LASTEXITCODE" }
}

function Cmd-Verify {
  $v = Get-AppVersion
  $apk = Get-ApkPath $v.Name
  if (-not (Test-Path $apk)) { Fail "Нет $apk. Сначала выполните: make -f Makefile.win apk" }
  & node (Join-Path $Root 'scripts\verify-apk.mjs') $apk
  if ($LASTEXITCODE -ne 0) { Fail 'Проверка APK не прошла' }
}

function New-ReleaseNotes([string]$VersionName, [string]$Sha) {
  $body = ''
  if ($Notes) {
    $notesPath = if ([System.IO.Path]::IsPathRooted($Notes)) { $Notes } else { Join-Path $Root $Notes }
    if (-not (Test-Path $notesPath)) { Fail "Нет файла заметок $notesPath" }
    $body = [System.IO.File]::ReadAllText($notesPath, $Utf8).TrimEnd()
  } else {
    $last = (Invoke-Git describe --tags --abbrev=0 2>$null)
    if ($LASTEXITCODE -ne 0) { $last = $null }
    $range = if ($last) { "$last..HEAD" } else { 'HEAD' }
    $lines = @(Invoke-Git log $range --no-merges -n 50 '--pretty=format:%s' -- . 2>$null) |
      Where-Object { $_ -and $_ -notmatch '^Release \d' } |
      ForEach-Object { "- $_" }
    $body = if ($lines) { "Изменения:`n`n" + ($lines -join "`n") } else { '' }
  }
  $apkName = "$ApkPrefix-$VersionName-release.apk"
  $text = @"
$AppName $VersionName

Файл: $apkName
SHA-256: $Sha

Установка:
1. Скачайте $apkName на телефон.
2. Разрешите установку неизвестных приложений для программы, которой открываете файл.
3. Откройте APK и установите его.

Обновление ставится поверх установленного приложения, если APK подписан тем же ключом.

$body
"@
  return ($text.TrimEnd() + "`n")
}

function Cmd-Dist {
  $v = Get-AppVersion
  $apk = Get-ApkPath $v.Name
  if (-not (Test-Path $apk)) { Fail "Нет $apk. Сначала выполните: make -f Makefile.win apk" }

  $apksigner = Find-BuildTool 'apksigner'
  if ($apksigner) {
    & cmd.exe /c "`"$apksigner`" verify `"$apk`"" *> $null
    if ($LASTEXITCODE -ne 0) { Fail 'apksigner не принял подпись APK' }
  }

  $hash = (Get-FileHash $apk -Algorithm SHA256).Hash.ToLower()
  $shaFile = "$apk.sha256"
  [System.IO.File]::WriteAllText($shaFile, "$hash  $(Split-Path -Leaf $apk)`n", $Utf8)
  $notesFile = Join-Path $ApkDir 'RELEASE_NOTES.md'
  [System.IO.File]::WriteAllText($notesFile, (New-ReleaseNotes $v.Name $hash), $Utf8)

  Write-Host 'Готово к выкладке, файлы лежат локально:'
  Write-Host "  $apk"
  Write-Host "  $shaFile"
  Write-Host "  $notesFile"
  Write-Host ''
  Write-Host "SHA-256: $hash"
}

function Cmd-Release {
  Assert-Key
  Cmd-Apk
  Cmd-Dist
}

function Cmd-Install {
  $v = Get-AppVersion
  $apk = Get-ApkPath $v.Name
  if (-not (Test-Path $apk)) { Fail "Нет $apk. Сначала выполните: make -f Makefile.win apk" }
  $adb = Find-Adb
  if (-not $adb) { Fail 'adb не найден. Поставьте platform-tools или задайте ANDROID_HOME.' }
  & $adb install -r $apk
  if ($LASTEXITCODE -ne 0) { Fail 'adb install не удался' }
  & $adb shell am start -n com.gainly.app/.MainActivity
}

function Cmd-Tag {
  $v = Get-AppVersion
  if (Test-Git rev-parse $v.Tag) { Fail "Тег $($v.Tag) уже существует." }
  if (-not (Test-TreeClean)) { Fail 'Есть незакоммиченные изменения. Сначала сохраните их в git, затем создайте тег.' }
  Invoke-GitStrict tag -a $v.Tag -m "$AppName $($v.Name)"
  Write-Host "Создан локальный тег $($v.Tag). На GitHub он ещё не отправлен."
  Write-Host 'Публикация: make -f Makefile.win publish CONFIRM=yes'
}

function Cmd-Notes {
  $v = Get-AppVersion
  $apk = Get-ApkPath $v.Name
  $sha = '<будет после сборки>'
  if (Test-Path $apk) { $sha = (Get-FileHash $apk -Algorithm SHA256).Hash.ToLower() }
  Write-Host (New-ReleaseNotes $v.Name $sha)
}

function Cmd-Status {
  $v = Get-AppVersion
  Write-Host "Версия: versionName=$($v.Name) versionCode=$($v.Code) tag=$($v.Tag)"
  Write-Host "Ветка: $(Invoke-Git branch --show-current)"
  $remote = (Invoke-Git remote get-url origin 2>$null)
  Write-Host "Remote: $(if ($remote) { $remote } else { 'нет origin' })"
  Write-Host ''
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Host 'GitHub CLI (gh) не установлен.'
    Write-Host 'Поставьте: winget install --id GitHub.cli, затем: gh auth login'
    exit 1
  }
  Write-Host "gh: $((& gh --version | Select-Object -First 1))"
  & gh auth status
  if ($LASTEXITCODE -ne 0) { Write-Host ''; Fail 'Нет входа в GitHub. Выполните: gh auth login' }
  Write-Host ''
  Write-Host 'Релизы на GitHub:'
  & gh release list --limit 10
  Write-Host ''
  if (Test-Git rev-parse $v.Tag) { Write-Host "Локальный тег $($v.Tag) есть." } else { Write-Host "Локального тега $($v.Tag) ещё нет." }
}

function Get-RepoUrl {
  $url = (& gh repo view --json url --jq .url 2>$null)
  if ($LASTEXITCODE -eq 0 -and $url) { return $url }
  return $null
}

function Cmd-Publish {
  Assert-Gh
  $v = Get-AppVersion
  $apk = Get-ApkPath $v.Name
  $shaFile = "$apk.sha256"
  $notesFile = Join-Path $ApkDir 'RELEASE_NOTES.md'

  if (-not (Test-TreeClean)) { Fail 'Есть незакоммиченные изменения. Сначала сохраните их в git.' }
  if (-not ((Test-Path $apk) -and (Test-Path $shaFile) -and (Test-Path $notesFile))) {
    Fail 'Нет файлов в apk\. Сначала выполните: make -f Makefile.win release'
  }

  $aapt = Find-BuildTool 'aapt'
  if ($aapt) {
    $badging = (& $aapt dump badging $apk 2>$null | Select-Object -First 1)
    if ($badging -match "versionName='([^']*)'" -and $Matches[1] -ne $v.Name) {
      Fail "APK имеет версию $($Matches[1]), а в проекте сейчас $($v.Name). Пересоберите: make -f Makefile.win release"
    }
  }

  if (-not (Test-Git rev-parse $v.Tag)) { Fail "Нет локального тега $($v.Tag). Сначала выполните: make -f Makefile.win tag" }
  $tagCommit = (Invoke-Git rev-parse "$($v.Tag)^{commit}")
  $headCommit = (Invoke-Git rev-parse HEAD)
  if ($tagCommit -ne $headCommit) { Fail "Тег $($v.Tag) указывает не на текущий коммит. Соберите релиз заново." }

  Invoke-GitStrict fetch origin --tags --quiet
  if (-not (Test-Git merge-base --is-ancestor $headCommit "origin/$Branch")) {
    Fail "Текущий коммит ещё не отправлен в origin/$Branch. Сначала выполните: git push origin HEAD"
  }
  & gh release view $v.Tag *> $null
  if ($LASTEXITCODE -eq 0) { Fail "Релиз $($v.Tag) уже есть на GitHub." }

  $repo = Get-RepoUrl
  Write-Host "Будет опубликован релиз $($v.Tag)"
  Write-Host "  APK: $apk"
  Write-Host "  SHA-256: $shaFile"
  Write-Host "  Заметки: $notesFile"
  if ($repo) { Write-Host "  Страница: $repo/releases/tag/$($v.Tag)" }
  Write-Host ''

  if ($Confirm -ne 'yes') {
    Write-Host 'Это только проверка. Для публикации выполните:'
    Write-Host '  make -f Makefile.win publish CONFIRM=yes'
    exit 1
  }

  if (-not (Invoke-Git ls-remote --tags origin "refs/tags/$($v.Tag)")) {
    Invoke-GitStrict push origin $v.Tag
  }
  Publish-GhRelease $v $apk $shaFile $notesFile $repo
}

function Publish-GhRelease($V, [string]$Apk, [string]$ShaFile, [string]$NotesFile, [string]$Repo) {
  & gh release create $V.Tag $Apk $ShaFile --title "$AppName $($V.Name)" --notes-file $NotesFile --verify-tag
  if ($LASTEXITCODE -ne 0) { Fail 'gh release create завершился с ошибкой' }
  Write-Host ''
  if ($Repo) { Write-Host "Релиз опубликован: $Repo/releases/tag/$($V.Tag)" } else { Write-Host "Релиз $($V.Tag) опубликован." }
}

function Cmd-GithubRelease {
  if (-not $Version) { Fail 'Нужен параметр VERSION. Пример: make -f Makefile.win github-release VERSION=1.0.1' }
  if (-not (Test-SemVer $Version)) { Fail 'VERSION должна быть в виде 1.0.1' }
  $tag = "v$Version"
  $cur = Get-AppVersion

  Assert-Tool 'git' 'Поставьте Git for Windows.'
  Assert-Tool 'node' 'Поставьте Node.js.'
  Assert-Gh
  Assert-Key

  $current = (Invoke-Git branch --show-current)
  if ($current -ne $Branch) { Fail "Релиз можно отправлять только с ветки $Branch. Сейчас: $current" }
  if (Test-Git rev-parse $tag) { Fail "Тег $tag уже существует локально." }

  Invoke-GitStrict fetch origin --tags --quiet
  if (Invoke-Git ls-remote --tags origin "refs/tags/$tag") { Fail "Тег $tag уже есть на GitHub." }
  & gh release view $tag *> $null
  if ($LASTEXITCODE -eq 0) { Fail "Релиз $tag уже есть на GitHub." }
  if (-not (Test-Git merge-base --is-ancestor "origin/$Branch" HEAD)) {
    Fail "Локальная ветка $Branch отстаёт от GitHub. Сначала заберите изменения: git pull"
  }
  if (-not (Test-TreeClean)) {
    Fail 'Есть незакоммиченные изменения. Сохраните их в git перед релизом: в релизный коммит попадёт только смена версии.'
  }
  if ([version]$Version -lt [version]$cur.Name) { Fail "VERSION $Version меньше текущей версии $($cur.Name)." }

  if ($Version -ne $cur.Name) {
    $newCode = $cur.Code + 1
    Set-AppVersion $Version $newCode
    Write-Host "Версия обновлена: $($cur.Name) ($($cur.Code)) -> $Version ($newCode)"
  } else {
    Write-Host "Версия уже $Version ($($cur.Code)), номер сборки не меняется."
  }

  if ($SkipCheck -in @('1', 'yes', 'true')) {
    Write-Host 'Проверки (typecheck и тесты) пропущены: SKIP_CHECK.'
  } else {
    Write-Log 'Запускаю typecheck и тесты'
    Cmd-Check
  }

  Write-Log 'Собираю подписанный release APK'
  Cmd-Apk
  Cmd-Dist

  $v = Get-AppVersion
  $apk = Get-ApkPath $v.Name
  $shaFile = "$apk.sha256"
  $notesFile = Join-Path $ApkDir 'RELEASE_NOTES.md'
  if (-not ((Test-Path $apk) -and (Test-Path $shaFile) -and (Test-Path $notesFile))) { Fail 'После сборки нет файлов в apk\.' }

  Write-Log 'Коммит, тег и push'
  Invoke-GitStrict add -A -- .
  if (-not (Test-Git diff --cached --quiet)) {
    Invoke-GitStrict commit -m "Release $Version."
  } else {
    Write-Host 'Новых изменений для коммита нет.'
  }
  if (-not (Test-TreeClean)) { Fail 'После коммита остались незакоммиченные изменения.' }

  Invoke-GitStrict tag -a $tag -m "$AppName $Version"
  Invoke-GitStrict push origin HEAD
  Invoke-GitStrict push origin $tag

  Write-Log 'Создаю релиз на GitHub'
  Publish-GhRelease $v $apk $shaFile $notesFile (Get-RepoUrl)
}

function Cmd-Clean {
  foreach ($dir in @('apk', 'android')) {
    $path = Join-Path $Root $dir
    if (Test-Path $path) {
      Remove-Item $path -Recurse -Force
      Write-Host "Удалено: $path"
    }
  }
}

switch ($Command) {
  'help' { Cmd-Help }
  'version' { Cmd-Version }
  'key' { Cmd-Key }
  'bump' { Cmd-Bump }
  'check' { Cmd-Check }
  'apk' { Cmd-Apk }
  'apk-install' { Cmd-Apk @('--install') }
  'verify' { Cmd-Verify }
  'dist' { Cmd-Dist }
  'release' { Cmd-Release }
  'install' { Cmd-Install }
  'tag' { Cmd-Tag }
  'notes' { Cmd-Notes }
  'status' { Cmd-Status }
  'publish' { Cmd-Publish }
  'github-release' { Cmd-GithubRelease }
  'clean' { Cmd-Clean }
  default { Fail "Неизвестная команда: $Command. Список: make -f Makefile.win help" }
}
