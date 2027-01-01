import { useCallback, useRef } from 'react';

type SoundCue = 'complete' | 'levelUp' | 'reverse';

export function useSoundEffects(enabled: boolean) {
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playCue = useCallback(
    (cue: SoundCue) => {
      if (!enabled || typeof window === 'undefined') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }

        const now = ctx.currentTime;
        const playTone = (
          freq: number,
          startOffset: number,
          duration: number,
          gainPeak: number,
          type: OscillatorType = 'sine'
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now + startOffset);
          gain.gain.setValueAtTime(0.0001, now + startOffset);
          gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + startOffset);
          osc.stop(now + startOffset + duration + 0.02);
        };

        if (cue === 'complete') {
          playTone(523.25, 0, 0.12, 0.05, 'triangle');
          playTone(659.25, 0.07, 0.16, 0.05, 'triangle');
        } else if (cue === 'levelUp') {
          playTone(523.25, 0, 0.12, 0.06, 'triangle');
          playTone(659.25, 0.09, 0.14, 0.06, 'triangle');
          playTone(783.99, 0.18, 0.18, 0.06, 'triangle');
          playTone(1046.5, 0.28, 0.28, 0.07, 'sine');
        } else if (cue === 'reverse') {
          playTone(392.0, 0, 0.12, 0.04, 'sine');
          playTone(311.13, 0.08, 0.15, 0.04, 'sine');
        }
      } catch {
        // Sound cues are optional enhancement only; ignore audio sandbox blocks
      }
    },
    [enabled]
  );

  return { playCue };
}
