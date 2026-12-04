// Starfall Survey — synthesized sound: every effect is a WebAudio oscillator,
// no audio files, nothing fetched. Starts only after a user gesture.

export function createAudio() {
  let ctx = null;
  let thrustNodes = null;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ac = ensure();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    click() {
      tone(660, 0.07, 'square', 0.05);
    },
    scanBlip(progress) {
      tone(880 + progress * 700, 0.06, 'sine', 0.06);
    },
    scanDone() {
      tone(523, 0.12, 'sine', 0.09);
      setTimeout(() => tone(784, 0.16, 'sine', 0.09), 90);
      setTimeout(() => tone(1047, 0.22, 'sine', 0.09), 190);
    },
    artifact() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.1), i * 110));
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.12, 60);
    },
    alarm() {
      tone(440, 0.18, 'square', 0.06, 620);
      setTimeout(() => tone(440, 0.18, 'square', 0.06, 620), 220);
    },
    refuel() {
      tone(392, 0.1, 'sine', 0.07, 587);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.1), i * 130));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sawtooth', 0.08), i * 160));
    },
    // A soft filtered-noise hum while the engines burn.
    setThrust(on) {
      const ac = ensure();
      if (!ac) return;
      if (on && !thrustNodes) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 52;
        gain.gain.value = 0.02;
        osc.connect(gain).connect(ac.destination);
        osc.start();
        thrustNodes = { osc, gain };
      } else if (!on && thrustNodes) {
        try {
          thrustNodes.gain.gain.setTargetAtTime(0, ac.currentTime, 0.05);
          thrustNodes.osc.stop(ac.currentTime + 0.3);
        } catch { /* already stopped */ }
        thrustNodes = null;
      }
    },
  };
}
