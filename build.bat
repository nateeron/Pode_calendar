@echo off
setlocal
cd /d "%~dp0"

echo Building calendar...
if exist build rmdir /s /q build
mkdir build\assets
mkdir build\vendor
mkdir build\deploy

copy /y index.html build\ >nul
copy /y app.css build\ >nul
copy /y app.js build\ >nul
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMddHHmmss"') do set BUILD_VER=%%i
copy /y db.js build\db.%BUILD_VER%.js >nul
copy /y db.js build\ >nul
copy /y manifest.json build\ >nul
copy /y holidays-2027.json build\ >nul
copy /y serve.py build\ >nul
copy /y api.py build\ >nul
copy /y iconDumble.png build\assets\dumbbell.png >nul
copy /y vendor\sql-wasm.js build\vendor\ >nul
copy /y vendor\sql-wasm.wasm build\vendor\ >nul
copy /y deploy\nginx.conf build\deploy\ >nul
copy /y deploy\ubuntu.sh build\deploy\ >nul
copy /y deploy\cloudflare.sh build\deploy\ >nul
copy /y deploy\pode-api.service build\deploy\ >nul
copy /y deploy\verify.sh build\deploy\ >nul
copy /y deploy\unpack.sh build\deploy\ >nul
copy /y deploy\fix-api.sh build\deploy\ >nul
copy /y deploy\diagnose.sh build\deploy\ >nul
copy /y deploy\apply-nginx-113.sh build\deploy\ >nul
copy /y deploy\patch-cloudflare-api.sh build\deploy\ >nul
powershell -NoProfile -Command "Get-ChildItem 'build\deploy\*.sh' | ForEach-Object { $c = [IO.File]::ReadAllText($_.FullName).Replace(\"`r`n\", \"`n\").Replace('`r', ''); [IO.File]::WriteAllText($_.FullName, $c, [Text.UTF8Encoding]::new($false)) }"

powershell -NoProfile -Command ^
  "$v='%BUILD_VER%';" ^
  "$utf8 = [Text.UTF8Encoding]::new($false);" ^
  "$js = [IO.File]::ReadAllText('build\app.js', $utf8);" ^
  "$js = $js -replace 'const BUILD_ID = \"0\"', ('const BUILD_ID = \"' + $v + '\"');" ^
  "$js = $js -replace 'from \"./db.js\"', ('from \"./db.' + $v + '.js\"');" ^
  "[IO.File]::WriteAllText('build\app.js', $js, $utf8);" ^
  "$html = [IO.File]::ReadAllText('build\index.html', $utf8);" ^
  "$html = $html -replace 'assets/dumbbell.png', ('assets/dumbbell.png?v=' + $v);" ^
  "$html = $html -replace 'href=\"app.css\"', ('href=\"app.css?v=' + $v + '\"');" ^
  "$html = $html -replace 'import\(\"./app.js\"\)', ('import(\"./app.js?v=' + $v + '\")');" ^
  "[IO.File]::WriteAllText('build\index.html', $html, $utf8);" ^
  "$mf = [IO.File]::ReadAllText('build\manifest.json', $utf8);" ^
  "$mf = $mf -replace 'assets/dumbbell.png', ('assets/dumbbell.png?v=' + $v);" ^
  "[IO.File]::WriteAllText('build\manifest.json', $mf, $utf8);"

if exist pode-calendar.zip del /f /q pode-calendar.zip
powershell -NoProfile -Command "Compress-Archive -Path 'build\*' -DestinationPath 'pode-calendar.zip' -Force"
if errorlevel 1 (
  echo Build folder is ready, but the zip failed.
  exit /b 1
)

echo.
echo Ready: %cd%\build
echo Zip:   %cd%\pode-calendar.zip
endlocal
