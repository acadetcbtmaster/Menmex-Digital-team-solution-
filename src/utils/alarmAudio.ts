// Loud Web Audio API repeating two-tone alarm siren (no external MP3 needed)

let audioCtx: AudioContext | null = null;
let alarmInterval: number | null = null;
let isRinging = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  return audioCtx;
}

function playSingleSirenBurst(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const tones = [
    { freq: 980, start: 0, dur: 0.22 },
    { freq: 1320, start: 0.24, dur: 0.22 },
    { freq: 980, start: 0.48, dur: 0.22 },
    { freq: 1320, start: 0.72, dur: 0.28 }
  ];

  for (const tone of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(tone.freq, now + tone.start);

    gain.gain.setValueAtTime(0.001, now + tone.start);
    gain.gain.exponentialRampToValueAtTime(0.32, now + tone.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + tone.start + tone.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + tone.start);
    osc.stop(now + tone.start + tone.dur + 0.02);
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([500, 150, 500, 150, 700]);
    } catch {
      // vibration may be blocked until gesture
    }
  }
}

export function unlockAlarmAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function startAlarmSiren(): void {
  if (isRinging) return;
  isRinging = true;
  playSingleSirenBurst();
  alarmInterval = window.setInterval(() => {
    if (isRinging) {
      playSingleSirenBurst();
    }
  }, 1500);
}

export function stopAlarmSiren(): void {
  isRinging = false;
  if (alarmInterval !== null) {
    window.clearInterval(alarmInterval);
    alarmInterval = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}

export function isAlarmSirenActive(): boolean {
  return isRinging;
}
