$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$output = Join-Path $root '.local-render/database-index'
$storyboard = Get-Content -LiteralPath (Join-Path $root 'docs/planning/tasks/ph02/storyboard/plan.md') -Encoding UTF8 -Raw
$lines = [regex]::Matches($storyboard, '(?m)^\| (?<id>0[1-6]) [^|]+\| \d+\u2013\d+ s \| (?<line>[^|]+) \|')
if ($lines.Count -ne 6) { throw 'Expected six narration lines.' }

Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies ([System.Speech.Synthesis.SpeechSynthesizer].Assembly.Location) -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Speech.AudioFormat;
using System.Speech.Synthesis;

public class PilotWord {
    public int Offset { get; set; }
    public double Seconds { get; set; }
}

public static class PilotSpeech {
    public static PilotWord[] Measure(string text, string path) {
        var words = new List<PilotWord>();
        using (var voice = new SpeechSynthesizer()) {
            voice.SelectVoice("Microsoft Zira Desktop");
            voice.Rate = -1;
            voice.Volume = 100;
            voice.SpeakProgress += (sender, word) => {
                words.Add(new PilotWord { Offset = word.CharacterPosition, Seconds = word.AudioPosition.TotalSeconds });
            };
            var format = new SpeechAudioFormatInfo(22050, AudioBitsPerSample.Sixteen, AudioChannel.Mono);
            voice.SetOutputToWaveFile(path, format);
            voice.Speak(text);
            voice.SetOutputToNull();
        }
        return words.ToArray();
    }
}
'@

$report = foreach ($line in $lines) {
    $id = $line.Groups['id'].Value
    $text = $line.Groups['line'].Value.Trim()
    $wave = Join-Path $output "timed-$id.wav"
    $words = @([PilotSpeech]::Measure($text, $wave))
    if (!$words.Count) { throw "Missing speech progress data for scene $id" }
    [pscustomobject]@{ scene = $id; text = $text; words = $words }
}
$report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $output 'narration-words.json') -Encoding UTF8
