// Cinder Pass Rally — synthesised audio: engine hum, skid hiss, countdown
// bleeps. WebAudio only, no audio files; silent until the first user gesture.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, skidGain = null;
  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 700;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
      // Skid: looped noise through a bandpass.
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf; noise.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
      skidGain = ctx.createGain(); skidGain.gain.value = 0;
      noise.connect(bp); bp.connect(skidGain); skidGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch { return false; }
  }
  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    engine(speed, drifting, racing) {
      if (!ensure() || !ctx) return;
      const t = ctx.currentTime;
      const target = racing ? 0.035 + Math.min(0.05, speed / 6000) : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speed * 0.55, t, 0.08);
      if (skidGain) skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
    },
    beep(final) {
      if (!ensure() || !ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = final ? 880 : 440;
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.5 : 0.18));
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.55);
    },
  };
}
