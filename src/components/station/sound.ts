/** The board's clack and the station chime, made in the browser, so there are no sound files to license or download. */
export interface StationSound {
  /** Call from a tap. Browsers don't allow sound before one. */
  start(): Promise<void>;
  /** Several flaps landing together sound louder, not longer. */
  clack(flaps: number): void;
  chime(): void;
  stop(): void;
}

const MOST_CLACKS_PER_SECOND = 28;

export function createStationSound(): StationSound {
  let audio: AudioContext | null = null;
  let click: AudioBuffer | null = null;
  let quietUntil = 0;

  const start = async () => {
    audio ??= new AudioContext();
    if (!click) {
      // A very short burst of noise that dies away: a plastic leaf hitting its stop.
      click = audio.createBuffer(1, Math.round(audio.sampleRate * 0.028), audio.sampleRate);
      const wave = click.getChannelData(0);
      for (let i = 0; i < wave.length; i++) wave[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / wave.length);
    }
    await audio.resume();
  };

  return {
    start,
    clack(flaps) {
      if (!audio || !click || audio.state !== "running" || audio.currentTime < quietUntil) return;
      quietUntil = audio.currentTime + 1 / MOST_CLACKS_PER_SECOND;
      const source = new AudioBufferSourceNode(audio, { buffer: click, playbackRate: 0.85 + Math.random() * 0.4 });
      const tone = new BiquadFilterNode(audio, { type: "bandpass", frequency: 2_100, Q: 0.8 });
      const volume = new GainNode(audio, { gain: Math.min(0.22, 0.04 + flaps * 0.012) });
      source.connect(tone).connect(volume).connect(audio.destination);
      source.start();
    },
    chime() {
      if (!audio || audio.state !== "running") return;
      const begin = audio.currentTime + 0.02;
      [659.25, 523.25, 587.33, 392].forEach((frequency, i) => {
        const at = begin + i * 0.34;
        const note = new OscillatorNode(audio!, { type: "sine", frequency });
        const volume = new GainNode(audio!, { gain: 0 });
        volume.gain.setValueAtTime(0, at);
        volume.gain.linearRampToValueAtTime(0.13, at + 0.015);
        volume.gain.exponentialRampToValueAtTime(0.0006, at + 1.1);
        note.connect(volume).connect(audio!.destination);
        note.start(at);
        note.stop(at + 1.15);
      });
    },
    stop() {
      void audio?.close();
      audio = click = null;
    },
  };
}
