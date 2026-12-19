/**
 * Dźwięk końca sesji/przerwy (Ruling 26): dwa tony 660/880 Hz po 0,18 s, `gain` 0,15,
 * syntezowane `OscillatorNode` — bez pliku audio. `AudioContext` powstaje i jest wznawiany
 * dopiero w geście (`unlock`); `play` przed `unlock` nic nie robi.
 */
import type { Chime } from './FocusRuntime';

const TONES_HZ = [660, 880] as const;
const TONE_S = 0.18;
const GAIN = 0.15;

export function createChime(AudioCtx: typeof AudioContext | undefined): Chime {
  let ctx: AudioContext | null = null;

  function schedule(c: AudioContext): void {
    const start = c.currentTime;
    TONES_HZ.forEach((hz, i) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.frequency.value = hz;
      gain.gain.value = GAIN;
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(start + i * TONE_S);
      osc.stop(start + (i + 1) * TONE_S);
    });
  }

  return {
    unlock() {
      if (AudioCtx === undefined) return;
      try {
        ctx ??= new AudioCtx();
        void ctx.resume().catch(() => undefined);
        // sztuczka iOS: pusty bufor 1 próbki odblokowuje wyjście w geście
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, 22_050);
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // dźwięk jest dodatkiem
      }
    },
    play() {
      const c = ctx;
      if (c === null) return;
      try {
        // iOS po tle: 'suspended' / 'interrupted' — najpierw wznów, potem graj
        if (c.state !== 'running') {
          void c
            .resume()
            .then(() => {
              schedule(c);
            })
            .catch(() => undefined);
          return;
        }
        schedule(c);
      } catch {
        // cisza zamiast błędu
      }
    },
  };
}

export function browserChime(): Chime {
  return createChime(typeof AudioContext === 'undefined' ? undefined : AudioContext);
}
