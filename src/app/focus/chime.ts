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
  return {
    unlock() {
      if (AudioCtx === undefined) return;
      try {
        ctx ??= new AudioCtx();
        void ctx.resume().catch(() => undefined);
      } catch {
        ctx = null;
      }
    },
    play() {
      if (ctx === null) return;
      try {
        const start = ctx.currentTime;
        TONES_HZ.forEach((hz, i) => {
          if (ctx === null) return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = hz;
          gain.gain.value = GAIN;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start + i * TONE_S);
          osc.stop(start + (i + 1) * TONE_S);
        });
      } catch {
        // dźwięk jest dodatkiem — cisza zamiast błędu
      }
    },
  };
}

export function browserChime(): Chime {
  return createChime(typeof AudioContext === 'undefined' ? undefined : AudioContext);
}
