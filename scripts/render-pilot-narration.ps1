param(
    [Parameter(Mandatory)][string]$FFmpeg,
    [Parameter(Mandatory)][string]$FFprobe
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$storyboard = Join-Path $root 'docs/planning/tasks/ph02/storyboard/plan.md'
$output = Join-Path $root '.local-render/database-index'
$ffmpegPath = (Resolve-Path -LiteralPath $FFmpeg).Path
$ffprobePath = (Resolve-Path -LiteralPath $FFprobe).Path
$scenes = [regex]::Matches(
    (Get-Content -LiteralPath $storyboard -Encoding UTF8 -Raw),
    '(?m)^\| (?<id>0[1-6]) [^|]+\| (?<start>\d+)\u2013(?<end>\d+) s \| (?<line>[^|]+) \|'
)
if ($scenes.Count -ne 6) { throw 'Expected six narration rows in the storyboard.' }

$speaker = New-Object -ComObject SAPI.SpVoice
$voice = $speaker.GetVoices() | Where-Object { $_.GetDescription() -like 'Microsoft Zira Desktop*' } | Select-Object -First 1
if (!$voice) { throw 'Microsoft Zira Desktop is unavailable for the scratch read.' }
$speaker.Voice = $voice
$speaker.Rate = -1
$speaker.Volume = 100
$null = New-Item -ItemType Directory -Path $output -Force

function Get-Duration([string]$Path) {
    $duration = & $ffprobePath -v error -show_entries format=duration -of 'default=nw=1:nk=1' $Path
    if ($LASTEXITCODE -ne 0) { throw "FFprobe failed for $Path" }
    return [double]::Parse($duration, [Globalization.CultureInfo]::InvariantCulture)
}

$end = 0
$concat = foreach ($scene in $scenes) {
    $id = $scene.Groups['id'].Value
    $start = [int]$scene.Groups['start'].Value
    $nextEnd = [int]$scene.Groups['end'].Value
    if ($start -ne $end -or $nextEnd -le $start) { throw "Invalid scene window for $id" }
    $end = $nextEnd
    $window = $end - $start
    $raw = Join-Path $output "scratch-$id.wav"
    $stream = New-Object -ComObject SAPI.SpFileStream
    $stream.Open($raw, 3, $false)
    try {
        $speaker.AudioOutputStream = $stream
        $null = $speaker.Speak($scene.Groups['line'].Value.Trim(), 16)
    } finally {
        $stream.Close()
    }

    $duration = Get-Duration $raw
    if ($duration -le 0 -or $duration -gt $window) {
        throw "Scene $id raw audio duration ${duration}s does not fit its ${window}s window."
    }
    $paddedName = "scene-$id.wav"
    & $ffmpegPath -v error -y -i $raw -af "apad=whole_dur=$window" -ac 1 -ar 48000 -c:a pcm_s16le (Join-Path $output $paddedName)
    if ($LASTEXITCODE -ne 0) { throw "FFmpeg padding failed for scene $id" }
    [pscustomobject]@{
        scene = $id
        startSeconds = $start
        endSeconds = $end
        scratchSeconds = [Math]::Round($duration, 3)
        paddingSeconds = [Math]::Round($window - $duration, 3)
        paddedFile = $paddedName
    }
}

if ($end -ne 90) { throw 'The narration timeline must end at 90 seconds.' }
$concatFile = Join-Path $output 'concat.txt'
$concat | ForEach-Object { "file '$($_.paddedFile)'" } | Set-Content -LiteralPath $concatFile -Encoding ASCII
$scratch = Join-Path $output 'narration-scratch.wav'
& $ffmpegPath -v error -y -f concat -safe 1 -i $concatFile -c:a copy $scratch
if ($LASTEXITCODE -ne 0 -or (Get-Duration $scratch) -ne 90) { throw 'Scratch track assembly failed.' }
$concat | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $output 'narration-timing.json') -Encoding ASCII
$concat | Format-Table scene, startSeconds, endSeconds, scratchSeconds, paddingSeconds
