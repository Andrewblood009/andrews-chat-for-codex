$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
    $voice.SelectVoice('Microsoft Hedda Desktop')
    $voice.SetOutputToWaveFile((Join-Path $PWD '.tmp\voice-test.wav'))
    $voice.Speak('Bitte oeffne das Projekt und ueberpruefe den Code auf Fehler.')
} finally {
    $voice.Dispose()
}
