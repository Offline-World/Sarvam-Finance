// Makes one sound file for each line of src/script.json, and writes how long each one is to src/voice.json.
// The whole film is timed from those lengths, so a new voice re-times everything.
//   node scripts/voice.mjs guide
//   node --env-file="../Sarvam Finance/.env" scripts/voice.mjs sarvam [speaker]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const [kind = "guide", speaker = "shubh_en_narration"] = process.argv.slice(2);
const lines = JSON.parse(readFileSync("src/script.json", "utf8"));
mkdirSync("public/voice", { recursive: true });
mkdirSync("tmp/voice", { recursive: true });

async function sarvam(text, file) {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) throw new Error("SARVAM_API_KEY is missing");
  const reply = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST", headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ text, language_code: "en-IN", model: "bulbul:v4-flash", speaker, speech_sample_rate: 48000, output_audio_codec: "wav" }),
  });
  if (!reply.ok) throw new Error(`Sarvam answered ${reply.status}: ${(await reply.text()).slice(0, 300)}`);
  writeFileSync(file, Buffer.from((await reply.json()).audios[0], "base64"));
}
if (kind === "guide") {
  const list = lines.map((l) => ({ id: l.id, text: l.say ?? l.text }));
  writeFileSync("tmp/voice/lines.json", "\ufeff" + JSON.stringify(list));
  execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft Zira Desktop'); $s.Rate = 0; foreach ($l in (Get-Content -Raw -Encoding UTF8 tmp/voice/lines.json | ConvertFrom-Json)) { $s.SetOutputToWaveFile((Join-Path (Get-Location) ('tmp/voice/' + $l.id + '.wav'))); $s.Speak($l.text) }; $s.Dispose()`], { stdio: "inherit" });
} else {
  console.log(lines.reduce((n, l) => n + (l.say ?? l.text).length, 0), "characters to say");
  for (const l of lines) await sarvam(l.say ?? l.text, `tmp/voice/${l.id}.wav`);
}
const seconds = {};
for (const { id } of lines) {
  // Silence at both ends is cut, so a line starts exactly when the film says it does.
  const trim = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-17:TP=-2,aresample=48000";
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `tmp/voice/${id}.wav`, "-af", trim, "-ac", "1", `public/voice/${id}.wav`]);
  seconds[id] = Number(Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `public/voice/${id}.wav`]).toString()).toFixed(3));
}
rmSync("tmp/voice", { recursive: true });
writeFileSync("src/voice.json", JSON.stringify({ kind, speaker: kind === "guide" ? "guide" : speaker, seconds }, null, 1));
const spoken = Object.values(seconds).reduce((a, b) => a + b, 0), gaps = lines.reduce((a, l) => a + l.after, 0);
console.log(`${lines.length} lines, ${spoken.toFixed(1)} s spoken + ${gaps.toFixed(1)} s between = ${(spoken + gaps + 1.2).toFixed(1)} s`);
