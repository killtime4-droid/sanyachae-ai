/**
 * Pure Web Audio API utility for offline emergency high-frequency whistle
 * (2800~3200Hz intermittent tone) and companion call chime.
 * Zero external audio files required; 100% offline capable.
 */

import { triggerHaptic } from './hapticFeedback.ts';

function createAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

export interface WhistleController {
  stop: () => void;
}

export type WhistleMode = 'continuous' | 'sos';

/**
 * Starts an offline emergency high-frequency rescue whistle:
 * - 'continuous': 2880~3150Hz intermittent warble (0.8s ON / 0.43s OFF)
 * - 'sos': 2950Hz international SOS Morse rhythm (··· --- ···)
 */
export function startEmergencyWhistle(mode: WhistleMode = 'continuous'): WhistleController | null {
  const ctx = createAudioContext();
  if (!ctx) return null;

  let stopped = false;
  let timerId: number | null = null;
  let activeOsc: OscillatorNode | null = null;
  let activeGain: GainNode | null = null;

  const stopTone = () => {
    if (activeOsc) {
      try {
        activeOsc.stop();
        activeOsc.disconnect();
      } catch {
        // ignore
      }
      activeOsc = null;
    }
    if (activeGain) {
      try {
        activeGain.disconnect();
      } catch {
        // ignore
      }
      activeGain = null;
    }
  };

  const playPulse = () => {
    if (stopped) return;
    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;

      osc.type = 'sine';
      // Alternating 2850Hz <-> 3150Hz rescue whistle warble
      osc.frequency.setValueAtTime(2880, now);
      osc.frequency.linearRampToValueAtTime(3150, now + 0.18);
      osc.frequency.linearRampToValueAtTime(2880, now + 0.36);
      osc.frequency.linearRampToValueAtTime(3150, now + 0.56);
      osc.frequency.linearRampToValueAtTime(2920, now + 0.78);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.85, now + 0.03);
      gain.gain.setValueAtTime(0.85, now + 0.74);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(gain);
      gain.connect(ctx.destination);

      activeOsc = osc;
      activeGain = gain;

      osc.start(now);
      osc.stop(now + 0.82);

      timerId = window.setTimeout(() => {
        stopTone();
        if (!stopped) {
          timerId = window.setTimeout(playPulse, 430);
        }
      }, 820);
    } catch {
      stopTone();
    }
  };

  let sosStepIdx = 0;

  const playSosStep = () => {
    if (stopped) return;
    const [lit, durationMs] = SOS_MORSE_STEPS[sosStepIdx];
    sosStepIdx = (sosStepIdx + 1) % SOS_MORSE_STEPS.length;

    stopTone();
    if (lit) {
      try {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        const durSec = durationMs / 1000;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(2950, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.85, now + 0.02);
        gain.gain.setValueAtTime(0.85, now + Math.max(0.03, durSec - 0.025));
        gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

        osc.connect(gain);
        gain.connect(ctx.destination);

        activeOsc = osc;
        activeGain = gain;

        osc.start(now);
        osc.stop(now + durSec + 0.01);
      } catch {
        stopTone();
      }
    }

    timerId = window.setTimeout(() => {
      stopTone();
      if (!stopped) playSosStep();
    }, durationMs);
  };

  if (mode === 'sos') {
    playSosStep();
  } else {
    playPulse();
  }

  return {
    stop: () => {
      stopped = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      stopTone();
      try {
        ctx.close().catch(() => {});
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Plays a short 2-tone companion call alert + optional gentle vibration.
 */
export function playCompanionPingTone(): void {
  triggerHaptic([120, 60, 120]);
  const ctx = createAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174.66, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.45, now + 0.02);
    gain.gain.setValueAtTime(0.45, now + 0.26);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.36);

    window.setTimeout(() => {
      try {
        ctx.close().catch(() => {});
      } catch {
        // ignore
      }
    }, 500);
  } catch {
    // ignore
  }
}

/**
 * SOS Morse pattern timing (··· --- ···) in milliseconds.
 * Each tuple is [isLit, durationMs].
 */
export const SOS_MORSE_STEPS: Array<[boolean, number]> = [
  // S (· · ·)
  [true, 180],
  [false, 160],
  [true, 180],
  [false, 160],
  [true, 180],
  [false, 420],
  // O (— — —)
  [true, 540],
  [false, 180],
  [true, 540],
  [false, 180],
  [true, 540],
  [false, 420],
  // S (· · ·)
  [true, 180],
  [false, 160],
  [true, 180],
  [false, 160],
  [true, 180],
  // Word pause
  [false, 1000],
];
