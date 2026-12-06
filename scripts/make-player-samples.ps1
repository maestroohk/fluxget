param(
    [string]$Source = (Get-ChildItem "$env:USERPROFILE\Downloads\FluxGet" -Filter 'Big Buck Bunny*720p*.mp4' -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName),
    [string]$Out = "$env:TEMP\fluxget-player-samples",
    [switch]$Big
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ff = Join-Path $root 'tools/bin/ffmpeg.exe'
if (-not (Test-Path $ff)) { throw 'Run scripts/fetch-tools.ps1 first.' }
if (-not $Source -or -not (Test-Path -LiteralPath $Source)) { throw 'Pass -Source with a 10-minute Big Buck Bunny 720p MP4 (any long H.264/AAC video works).' }
New-Item -ItemType Directory -Force $Out | Out-Null
function F { & $ff -hide_banner -loglevel error -y @args; if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed: $args" } }

F -i $Source -t 600 -c copy -movflags +faststart "$Out\bbb-720p-long.mp4"
Set-Content "$Out\bbb.srt" "1`r`n00:00:01,000 --> 00:00:06,000`r`nFluxGet subtitle test - SRT line one`r`n`r`n2`r`n00:00:07,000 --> 00:00:12,000`r`nSRT line two`r`n" -Encoding utf8
Set-Content "$Out\bbb.vtt" "WEBVTT`r`n`r`n00:00:01.000 --> 00:00:06.000`r`nFluxGet subtitle test - VTT line`r`n" -Encoding utf8
Set-Content "$Out\bbb.ass" "[Script Info]`r`nScriptType: v4.00+`r`n`r`n[V4+ Styles]`r`nFormat: Name, Fontname, Fontsize, PrimaryColour, Bold, Italic, Alignment, MarginV`r`nStyle: Default,Arial,28,&H00FFFFFF,0,0,2,20`r`n`r`n[Events]`r`nFormat: Layer, Start, End, Style, Text`r`nDialogue: 0,0:00:01.00,0:00:06.00,Default,FluxGet subtitle test - ASS line`r`n" -Encoding utf8
F -i $Source -i $Source -i "$Out\bbb.srt" -t 30 -map 0:v -map 0:a -map 1:a -map 2 '-c:v' copy '-c:a' aac '-c:s' srt `
  '-metadata:s:a:0' language=eng '-metadata:s:a:0' title=Original '-metadata:s:a:1' language=fre '-metadata:s:a:1' "title=Stereo commentary" '-metadata:s:s:0' language=eng "$Out\bbb-multitrack.mkv"
F -i $Source -t 30 -vf scale=-2:480 '-c:v' libvpx-vp9 '-b:v' 800k -deadline realtime -cpu-used 8 '-c:a' libopus "$Out\bbb-480p.webm"
F -i $Source -t 60 -vn '-c:a' libmp3lame '-b:a' 192k "$Out\bbb.mp3"
F -i $Source -t 60 -vn '-c:a' flac "$Out\bbb.flac"
F -f lavfi -i "testsrc2=size=1920x1080:rate=60" -f lavfi -i "sine=frequency=440:sample_rate=48000" -t 20 '-c:v' h264_qsv '-b:v' 8M '-c:a' aac -shortest "$Out\test-1080p60.mp4"
F -i "$Out\test-1080p60.mp4" -c copy -movflags +faststart "$Out\test-1080p60-faststart.mp4"
F -f lavfi -i "testsrc2=size=3840x2160:rate=30" -f lavfi -i "sine=frequency=440:sample_rate=48000" -t 20 '-c:v' h264_qsv '-b:v' 20M '-c:a' aac -shortest "$Out\test-2160p30.mp4"
F -i $Source -t 240 -vf "scale=1920:1080,format=p010le" '-c:v' hevc_qsv '-profile:v' main10 -g 250 '-b:v' 5M '-c:a' aac '-b:a' 128k "$Out\hevc10-1080p.mkv"

Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SetOutputToWaveFile("$Out\speech.wav")
$voice.Speak('Welcome to FluxGet. This short clip tests offline subtitles. The quick brown fox jumps over the lazy dog. Downloads continue while you watch videos in the built-in player. Thank you for watching.')
$voice.Dispose()
F -f lavfi -i "testsrc2=size=1280x720:rate=30" -i "$Out\speech.wav" '-c:v' h264_qsv '-b:v' 2M '-c:a' aac -shortest "$Out\speech-test.mp4"
Push-Location $Out
try {
  (1..12 | ForEach-Object { "file 'speech.wav'" }) | Set-Content list.txt -Encoding ascii
  F -f concat -safe 0 -i list.txt -ac 1 -ar 16000 speech-3min.wav
  Remove-Item list.txt
} finally { Pop-Location }

$bytes = [IO.File]::ReadAllBytes("$Out\bbb-720p-long.mp4")
[IO.File]::WriteAllBytes("$Out\damaged-truncated.mp4", $bytes[0..([Math]::Min($bytes.Length, 400000) - 1)])
$random = New-Object byte[] 2000000
(New-Object Random 7).NextBytes($random)
[IO.File]::WriteAllBytes("$Out\not-really-video.mp4", $random)

if ($Big) { F -stream_loop 30 -i "$Out\hevc10-1080p.mkv" -c copy -t 7200 "$Out\big-hevc.mkv" }
Get-ChildItem $Out | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
