let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

export function unlockNotificationAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function playNotificationSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const scheduleChime = () => {
      const now = ctx.currentTime;
      const tones = [
        { frequency: 880, startOffset: 0, duration: 0.14 },
        { frequency: 1174.66, startOffset: 0.11, duration: 0.24 },
      ];

      for (const tone of tones) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(tone.frequency, now + tone.startOffset);

        gain.gain.setValueAtTime(0.0001, now + tone.startOffset);
        gain.gain.linearRampToValueAtTime(0.06, now + tone.startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + tone.startOffset + tone.duration,
        );

        oscillator.connect(gain);
        gain.connect(ctx.destination);

        oscillator.start(now + tone.startOffset);
        oscillator.stop(now + tone.startOffset + tone.duration + 0.02);
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(scheduleChime).catch(() => {});
    } else {
      scheduleChime();
    }
  } catch {
    // Ignore Web Audio errors in unsupported or restricted environments
  }
}
