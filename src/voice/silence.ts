/** Below this, even the loudest moment is quieter than a whisper. Kept low so soft speakers aren't refused. */
const QUIET = 0.005;
const WINDOW_SECONDS = 0.05;

/** True when no moment is loud enough to be speech. Sarvam invents words for silent recordings. */
export function isSilent(samples: Float32Array, sampleRate: number): boolean {
  const size = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS));
  for (let start = 0; start < samples.length; start += size) {
    const part = samples.subarray(start, start + size);
    const power = part.reduce((sum, value) => sum + value * value, 0) / part.length;
    if (Math.sqrt(power) >= QUIET) return false;
  }
  return true;
}
