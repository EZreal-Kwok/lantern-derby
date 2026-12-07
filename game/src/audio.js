// Lantern Derby — synthesised sounds (Web Audio, no audio files).
// Everything is an oscillator or filtered noise, composed at run time.
// The context is created on the first user gesture; before that every
// call is a silent no-op, so headless renders stay quiet.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone({ freq, freqEnd, type = 'sine', dur, vol, when = 0 }) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise({ dur, vol, filterFreq, when = 0, sweepTo }) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  return {
    unlock,
    // A kicked ball: low thump, harder when struck harder.
    kick(power = 0.5) {
      tone({ freq: 160, freqEnd: 55, type: 'sine', dur: 0.12, vol: 0.25 + power * 0.4 });
      noise({ dur: 0.06, vol: 0.12 + power * 0.15, filterFreq: 900 });
    },
    // A soft bounce off the boards.
    bounce() {
      tone({ freq: 220, freqEnd: 140, type: 'triangle', dur: 0.06, vol: 0.1 });
    },
    // Referee whistle: one blast, or three for full time.
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i++) {
        tone({ freq: 2350, type: 'square', dur: 0.22, vol: 0.12, when: i * 0.3 });
        tone({ freq: 2480, type: 'square', dur: 0.22, vol: 0.08, when: i * 0.3 });
      }
    },
    // The crowd: a swell of noise that fades over a few seconds.
    cheer() {
      noise({ dur: 2.4, vol: 0.5, filterFreq: 700, sweepTo: 1400 });
      noise({ dur: 1.8, vol: 0.3, filterFreq: 1100, when: 0.15 });
    },
    // A short goal horn over the cheer.
    horn() {
      tone({ freq: 220, type: 'sawtooth', dur: 0.7, vol: 0.16 });
      tone({ freq: 277, type: 'sawtooth', dur: 0.7, vol: 0.12 });
      tone({ freq: 330, type: 'sawtooth', dur: 0.7, vol: 0.1 });
    },
    // A low crowd bed that follows the excitement level (0..1).
    setCrowd(level) {
      if (!ensure()) return;
      if (!crowdNodes) {
        const len = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 500;
        filter.Q.value = 0.5;
        crowdGain = ctx.createGain();
        crowdGain.gain.value = 0;
        src.connect(filter).connect(crowdGain).connect(master);
        src.start();
        crowdNodes = { src };
      }
      crowdGain.gain.setTargetAtTime(0.02 + level * 0.08, ctx.currentTime, 0.4);
    },
  };
}
