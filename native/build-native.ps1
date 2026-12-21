# Builds the on-phone AI engine (llama.cpp + JNI wrapper) for arm64 phones.
# Output: native\out\arm64-v8a\*.so  (build.ps1 packs them into the APK)
$ErrorActionPreference = 'Continue'
$tools = Join-Path $env:USERPROFILE 'android-tools'
$sdk   = "$tools\sdk"
$ndk   = Get-ChildItem "$sdk\ndk" -Directory | Sort-Object Name | Select-Object -Last 1
$cm    = Get-ChildItem "$sdk\cmake" -Directory | Sort-Object Name | Select-Object -Last 1
$src   = "$tools\llama.cpp"
$here  = $PSScriptRoot
$bdir  = "$here\build-arm64"
$out   = "$here\out\arm64-v8a"

& "$($cm.FullName)\bin\cmake.exe" -S $here -B $bdir -G Ninja `
  "-DCMAKE_MAKE_PROGRAM=$($cm.FullName)\bin\ninja.exe" `
  "-DCMAKE_TOOLCHAIN_FILE=$($ndk.FullName)\build\cmake\android.toolchain.cmake" `
  -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-26 -DCMAKE_BUILD_TYPE=Release `
  -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON "-DCMAKE_SHARED_LINKER_FLAGS=-Wl,-z,max-page-size=16384" `
  "-DLLAMA_SRC=$src" -DBUILD_SHARED_LIBS=ON `
  -DGGML_NATIVE=OFF -DGGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON -DGGML_LLAMAFILE=OFF `
  -DGGML_OPENMP=OFF -DGGML_CPU_KLEIDIAI=OFF `
  -DLLAMA_BUILD_COMMON=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_TOOLS=OFF -DLLAMA_BUILD_EXAMPLES=OFF `
  -DLLAMA_BUILD_SERVER=OFF -DLLAMA_BUILD_APP=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_BUILD_HTML=OFF
if ($LASTEXITCODE -ne 0) { throw 'cmake configure failed' }

& "$($cm.FullName)\bin\cmake.exe" --build $bdir --config Release -j 8
if ($LASTEXITCODE -ne 0) { throw 'native build failed' }

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force $out | Out-Null
$strip = Get-ChildItem "$($ndk.FullName)\toolchains\llvm\prebuilt\*\bin\llvm-strip.exe" | Select-Object -First 1
Get-ChildItem $bdir -Recurse -Filter '*.so' | ForEach-Object {
  Copy-Item $_.FullName "$out\$($_.Name)"
  & $strip.FullName --strip-unneeded "$out\$($_.Name)"
}
Get-ChildItem $out | ForEach-Object { '{0,-40} {1,8} KB' -f $_.Name, [math]::Round($_.Length / 1KB) }
