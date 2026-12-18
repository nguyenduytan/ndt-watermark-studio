$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$prefix='dist\NDT-Watermark-Studio-1.0.2'
$desktop="$prefix-Windows-x64"
$web="$prefix-Web"
New-Item -ItemType Directory -Force $desktop,$web | Out-Null
node desktop/notices.cjs "$desktop/THIRD-PARTY-NOTICES.txt"
if ($LASTEXITCODE -ne 0){throw "Notices generation failed"}
Copy-Item desktop/target/release/ndt-watermark-studio.exe "$desktop/NDT Watermark Studio.exe"
Copy-Item desktop/target/release/ndt.exe,desktop/job.toml,desktop/README.md,LICENSE,vendor/QR-LICENSE.txt $desktop
Set-Content "$desktop/portable.flag" -Value 'Keep app data in this folder.'
$contents=@('NDT Watermark Studio.exe','ndt.exe','job.toml','README.md','LICENSE','QR-LICENSE.txt','portable.flag','THIRD-PARTY-NOTICES.txt')
$files=$contents | ForEach-Object { Join-Path $desktop $_ }
Compress-Archive -LiteralPath $files -DestinationPath "$desktop.zip" -Force
$resources=$contents | Where-Object {$_ -ne 'portable.flag'} | ForEach-Object { "/resource:$desktop\$_,$_" }
$setup="$prefix-Setup.exe"
& 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe' /nologo /target:winexe /platform:x64 /win32icon:desktop\icons\icon.ico "/out:$setup" @resources desktop\Setup.cs
if($LASTEXITCODE -ne 0){ throw 'Installer build failed' }
$verify=Start-Process -FilePath $setup -ArgumentList '--verify' -PassThru -Wait -WindowStyle Hidden
if ($verify.ExitCode -ne 0){throw 'Installer extraction failed'}
$assets=@('index.html','Start NDT.cmd','demo.html','config.js','studio.js','workspace.js','renderer.js','effects.js','library.js','output.js','pro.js','advanced.js','video-export.js','samples.js','studio.css','ndt.css','pro.css','vendor','LICENSE','llms.txt','privacy.html')
Copy-Item -LiteralPath $assets -Destination $web -Recurse -Force
$files=$assets | ForEach-Object { Join-Path $web $_ }
Compress-Archive -LiteralPath $files -DestinationPath "$web.zip" -Force
Get-Item "$desktop.zip","$web.zip",$setup | Select-Object Name,Length
