// Sound made on the spot with Web Audio, no sample files: a flat-four engine (two detuned
// sawtooths and a firing-rate pulse through a low-pass filter, its pitch following the RPM),
// wind hiss that rises with airspeed, a stall horn and a thump on touchdown. It starts on the
// pilot's first key or click, as browsers require.

export function createAudio() {
  let ctx = null;
  let nodes = null;

  function start() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineFilter.connect(engineGain).connect(master);
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const pulse = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    pulse.type = 'square';
    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 0.35;
    oscA.connect(engineFilter);
    oscB.connect(engineFilter);
    pulse.connect(pulseGain).connect(engineFilter);
    oscA.start();
    oscB.start();
    pulse.start();

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const hiss = ctx.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    hiss.connect(windFilter).connect(windGain).connect(master);
    hiss.start();

    const horn = ctx.createOscillator();
    horn.type = 'square';
    horn.frequency.value = 430;
    const hornGain = ctx.createGain();
    hornGain.gain.value = 0;
    horn.connect(hornGain).connect(master);
    horn.start();
    nodes = { oscA, oscB, pulse, engineFilter, engineGain, windFilter, windGain, hornGain, master, noise };
  }

  /** Follow the aircraft: `rpm`, airspeed in m/s, stalling or not, `running` engine. */
  function update(rpm, airspeed, stalled, running, muted) {
    if (!nodes) return;
    const t = ctx.currentTime;
    const firing = (rpm / 60) * 2;
    nodes.oscA.frequency.setTargetAtTime(firing, t, 0.08);
    nodes.oscB.frequency.setTargetAtTime(firing * 1.007 + 0.6, t, 0.08);
    nodes.pulse.frequency.setTargetAtTime(firing * 0.5, t, 0.08);
    nodes.engineFilter.frequency.setTargetAtTime(260 + rpm * 0.28, t, 0.1);
    nodes.engineGain.gain.setTargetAtTime(muted || !running ? 0 : 0.12 + (rpm / 2600) * 0.16, t, 0.15);
    nodes.windGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.32, (airspeed / 80) ** 2 * 0.3), t, 0.2);
    nodes.windFilter.frequency.setTargetAtTime(500 + airspeed * 14, t, 0.2);
    nodes.hornGain.gain.setTargetAtTime(stalled && !muted ? 0.05 : 0, t, 0.03);
  }

  /** A low thud, louder for a harder landing; `crash` adds a long noise burst. */
  function thump(strength, crash) {
    if (!nodes) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.9, 0.2 + strength), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(g).connect(nodes.master);
    osc.start(t);
    osc.stop(t + 0.4);
    if (crash) {
      const src = ctx.createBufferSource();
      src.buffer = nodes.noise;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.7, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      src.connect(cg).connect(nodes.master);
      src.start(t);
      src.stop(t + 1.7);
    }
  }

  return { start, update, thump };
}
