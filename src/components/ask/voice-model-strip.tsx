import type { VoicePhase } from "./home-voice";

export function VoiceModelStrip({ phase, label, engine }: { phase: VoicePhase; label: string; engine: string }) {
  const steps = [
    { phase: "writing", name: "Sarvam Saaras" },
    { phase: "understanding", name: "DeepSeek on Sarvam" },
    { phase: "calculating", name: engine },
    { phase: "speaking", name: "Sarvam Bulbul" },
  ];
  return (
    <ol className="home-voice-models" role="list" aria-label={label}>
      {steps.map((step, index) => (
        <li key={step.phase} aria-current={phase === step.phase ? "step" : undefined}>
          {index > 0 && <span aria-hidden="true">→</span>}
          <span>{step.name}</span>
        </li>
      ))}
    </ol>
  );
}
