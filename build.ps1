# Builds TodoCalendar.apk without Gradle: tests -> aapt2 -> javac -> d8 -> native libs -> zipalign -> apksigner
# Usage:  powershell -ExecutionPolicy Bypass -File build.ps1
# Needs (see README): JDK 17 and the Android SDK (platform 34, build-tools 34.0.0) under $env:ANDROID_TOOLS,
# default %USERPROFILE%\android-tools. The phone AI engine is built separately by native\build-native.ps1.
$ErrorActionPreference = 'Stop'
$root  = $PSScriptRoot
$tools = if ($env:ANDROID_TOOLS) { $env:ANDROID_TOOLS } else { Join-Path $env:USERPROFILE 'android-tools' }
$env:JAVA_HOME = "$tools\jdk17"
$env:PATH = "$tools\jdk17\bin;$env:PATH"
$bt  = "$tools\sdk\build-tools\34.0.0"
$jar = "$tools\sdk\platforms\android-34\android.jar"
$b   = "$root\build"

function Invoke-Step($what, [scriptblock]$cmd) {
    Write-Host "== $what"
    $ErrorActionPreference = 'Continue'   # tools print notes on stderr; judge by exit code
    & $cmd 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -notmatch '^Note:|deprecat|recompile with' }
    if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)" }
}

if (Get-Command node -ErrorAction SilentlyContinue) {
    $tests = @(Get-ChildItem "$root\tests" -Filter *.test.js | ForEach-Object FullName)      # a folder name does not work on Node 22 and later
    Invoke-Step 'Tests' { & node --test $tests | Select-String -Pattern '(pass|fail) \d+$|not ok|^. .*failed' }
}

if (Test-Path $b) { Remove-Item -Recurse -Force $b }
New-Item -ItemType Directory -Force "$b\gen", "$b\classes", "$b\dex", "$b\lib\arm64-v8a" | Out-Null

Invoke-Step 'Compile resources' { & "$bt\aapt2.exe" compile --dir "$root\res" -o "$b\res.zip" }
Invoke-Step 'Link resources' {
    & "$bt\aapt2.exe" link -o "$b\base.apk" -I $jar --manifest "$root\AndroidManifest.xml" `
        --java "$b\gen" --min-sdk-version 26 --target-sdk-version 34 "$b\res.zip"
}

$srcs = @(Get-ChildItem -Recurse "$root\src", "$b\gen" -Filter *.java | ForEach-Object FullName)
Invoke-Step 'Compile Java' { & javac -encoding UTF-8 --release 11 -classpath $jar -d "$b\classes" -nowarn $srcs }

$classes = @(Get-ChildItem -Recurse "$b\classes" -Filter *.class | ForEach-Object FullName)
Invoke-Step 'Dex' { & "$bt\d8.bat" --release --min-api 26 --lib $jar --output "$b\dex" $classes }

Push-Location "$b\dex"
try { Invoke-Step 'Add classes.dex' { & "$bt\aapt.exe" add "$b\base.apk" classes.dex | Out-Null } } finally { Pop-Location }

# Page files are added here, not with aapt2 -A: on Windows aapt2 stores sub-folders with a backslash
# (assets/js\app.js), which Android cannot find, so the app would open with no working scripts.
Push-Location $root
try {
    $assets = @(Get-ChildItem -Recurse -File "assets" | ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') })
    Invoke-Step 'Add page files' { & "$bt\aapt.exe" add "$b\base.apk" $assets | Out-Null }
} finally { Pop-Location }

$native = "$root\native\out\arm64-v8a"
if (Test-Path "$native\libtodoai.so") {
    Copy-Item "$native\*.so" "$b\lib\arm64-v8a\"
    Push-Location $b
    try {
        $libs = @(Get-ChildItem "lib\arm64-v8a" -Filter *.so | ForEach-Object { "lib/arm64-v8a/" + $_.Name })
        Invoke-Step 'Add AI engine' { & "$bt\aapt.exe" add "$b\base.apk" $libs | Out-Null }
    } finally { Pop-Location }
} else { Write-Host "== No native\out: building without the phone AI engine (PC AI still works)" }

# Native libs are stored compressed and unpacked at install (extractNativeLibs), so -p is enough;
# the .so files themselves are linked with 16 KB page alignment for Android 15+ phones.
Invoke-Step 'Align' { & "$bt\zipalign.exe" -f -p 4 "$b\base.apk" "$b\aligned.apk" }

# Same key every build, so new versions install over old ones. Keep the keystore and signing.local.ps1 safe and private.
$ks = "$root\todo-release.keystore"
$cfg = "$root\signing.local.ps1"
if (Test-Path $cfg) { . $cfg }
if (-not $env:TODO_KS_PASS) {
    if (Test-Path $ks) { throw "Set TODO_KS_PASS or create signing.local.ps1 with: `$env:TODO_KS_PASS = '...'" }
    $env:TODO_KS_PASS = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 20 | ForEach-Object { [char]$_ })
    "`$env:TODO_KS_PASS = '$($env:TODO_KS_PASS)'" | Set-Content -Encoding ascii $cfg
}
if (-not (Test-Path $ks)) {
    Invoke-Step 'Create signing key' {
        & keytool -genkeypair -keystore $ks -alias todo -keyalg RSA -keysize 2048 -validity 10000 `
            -storepass:env TODO_KS_PASS -keypass:env TODO_KS_PASS -dname 'CN=To-do Calendar' 2>&1 | Out-Null
    }
}
Invoke-Step 'Sign' {
    & "$bt\apksigner.bat" sign --ks $ks --ks-key-alias todo --ks-pass env:TODO_KS_PASS --key-pass env:TODO_KS_PASS `
        --out "$root\TodoCalendar.apk" "$b\aligned.apk"
}
Invoke-Step 'Verify' { & "$bt\apksigner.bat" verify "$root\TodoCalendar.apk" }
# Guard: every entry must use forward slashes, and every page file must be inside.
$check = & python -c "import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); n=[i.orig_filename for i in z.infolist()]; bad=[x for x in n if chr(92) in x]; miss=[a for a in sys.argv[2:] if a not in n]; print('bad names:',bad) if bad else None; print('missing:',miss) if miss else None; sys.exit(1 if bad or miss else 0)" "$root\TodoCalendar.apk" $assets 2>&1
if ($LASTEXITCODE -ne 0) { throw "APK check failed: $check" }
Write-Host "== APK check: $($assets.Count) page files present, no bad names"

$size = [math]::Round((Get-Item "$root\TodoCalendar.apk").Length / 1MB, 1)
Write-Host "Built $root\TodoCalendar.apk ($size MB)"
