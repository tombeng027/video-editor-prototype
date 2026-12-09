$ErrorActionPreference = "Stop"

$mediaDirectory = Join-Path (Split-Path $PSScriptRoot -Parent) "demo-media"
$output = Join-Path $mediaDirectory "preview-av-reference.mp4"
if (Test-Path -LiteralPath $output) {
  throw "Refusing to overwrite the existing reference video: $output"
}
New-Item -ItemType Directory -Path $mediaDirectory -Force | Out-Null

$font = Join-Path $env:WINDIR "Fonts\arial.ttf"
if (-not (Test-Path -LiteralPath $font -PathType Leaf)) {
  throw "Arial font not found: $font"
}
$filterFont = $font.Replace("\", "/").Replace(":", "\:")
$video = "testsrc2=size=1280x720:rate=30:duration=20"
$overlay = "drawtext=fontfile='$filterFont':text='FRAME %{n}':fontsize=64:fontcolor=white:box=1:boxcolor=black@0.8:x=32:y=32," +
  "drawbox=x=32:y=125:w=180:h=70:color=white:t=fill:enable='lt(mod(n\,30)\,2)'"
$audio = "aevalsrc=if(lt(mod(t\,1)\,0.04)\,0.3*sin(2*PI*1000*t)\,0):s=48000:d=20"

& ffmpeg -hide_banner -loglevel error -n -f lavfi -i $video -f lavfi -i $audio `
  -vf $overlay -map 0:v:0 -map 1:a:0 -c:v libx264 -preset medium -crf 18 `
  -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart $output
if ($LASTEXITCODE -ne 0) {
  throw "FFmpeg failed to generate the reference video. Inspect any incomplete file at: $output"
}
Write-Host "Created $output"
