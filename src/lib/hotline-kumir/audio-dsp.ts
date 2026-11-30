import { midiToHz } from './audio-tracks.ts';

export type SfxCue =
  | 'step'
  | 'paint'
  | 'key'
  | 'terminal_ok'
  | 'door_breach'
  | 'strike'
  | 'dash'
  | 'alarm'
  | 'victory'
  | 'error'
  | 'cassette';

const MASTER_UNMUTED_GAIN = 0.38;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function safeFreq(hz: number): number {
  return clamp(Number.isFinite(hz) ? hz : 440, 20, 18000);
}

function safeVol(v: number): number {
  return clamp(Number.isFinite(v) ? v : 0.0001, 0.0001, 1.5);
}

export class HotlineAudioDsp {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private moodFilter: BiquadFilterNode | null = null;
  private sidechainGain: GainNode | null = null;
  private tapeSaturator: WaveShaperNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private reverbSend: GainNode | null = null;
  private gatedReverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private delayFeedbackL: GainNode | null = null;
  private delayFeedbackR: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private driveCurve: Float32Array<ArrayBuffer> | null = null;

  init(ctx: AudioContext, muted: boolean): void {
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = muted ? 0 : MASTER_UNMUTED_GAIN;
    this.masterGain.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.78;

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.85;
    this.sfxGain.connect(this.masterGain);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxBus.connect(this.sfxGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 1;

    this.moodFilter = ctx.createBiquadFilter();
    this.moodFilter.type = 'lowpass';
    this.moodFilter.frequency.value = 18000;
    this.moodFilter.Q.value = 0.9;

    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1;

    this.tapeSaturator = ctx.createWaveShaper();
    this.tapeSaturator.curve = this.createSoftClipCurve(1.8);
    this.tapeSaturator.oversample = '2x';

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3.5;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.18;

    this.musicBus.connect(this.moodFilter);
    this.moodFilter.connect(this.sidechainGain);
    this.sidechainGain.connect(this.tapeSaturator);
    this.tapeSaturator.connect(this.compressor);
    this.compressor.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);

    this.noiseBuffer = this.createNoiseBuffer(ctx);
    this.driveCurve = this.createSoftClipCurve(4.2);

    this.setupFxSends(ctx);
  }

  private setupFxSends(ctx: AudioContext): void {
    if (!this.moodFilter) return;

    // 1. Stereo Hall/Plate Reverb (1.8s warm damped IR)
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1;
    const hallConv = ctx.createConvolver();
    hallConv.buffer = this.createHallImpulse(ctx, 1.8);
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.32;
    this.reverbSend.connect(hallConv);
    hallConv.connect(reverbReturn);
    reverbReturn.connect(this.moodFilter);

    // 2. 80s Gated Snare Reverb (0.34s dense burst + steep tail gate)
    this.gatedReverbSend = ctx.createGain();
    this.gatedReverbSend.gain.value = 1;
    const gatedConv = ctx.createConvolver();
    gatedConv.buffer = this.createGatedImpulse(ctx, 0.34);
    const gatedReturn = ctx.createGain();
    gatedReturn.gain.value = 0.42;
    this.gatedReverbSend.connect(gatedConv);
    gatedConv.connect(gatedReturn);
    gatedReturn.connect(this.moodFilter);

    // 3. Stereo Ping-Pong Delay (highpass 320Hz + lowpass 2600Hz in feedback)
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 1;
    this.delayLeft = ctx.createDelay(1.2);
    this.delayRight = ctx.createDelay(1.2);
    this.delayLeft.delayTime.value = 0.36;
    this.delayRight.delayTime.value = 0.36;

    this.delayFeedbackL = ctx.createGain();
    this.delayFeedbackR = ctx.createGain();
    this.delayFeedbackL.gain.value = 0.3;
    this.delayFeedbackR.gain.value = 0.3;

    const fbHighpass = ctx.createBiquadFilter();
    fbHighpass.type = 'highpass';
    fbHighpass.frequency.value = 320;
    const fbLowpass = ctx.createBiquadFilter();
    fbLowpass.type = 'lowpass';
    fbLowpass.frequency.value = 2600;

    const delayReturn = ctx.createGain();
    delayReturn.gain.value = 0.26;

    this.delaySend.connect(this.delayLeft);
    this.delayLeft.connect(this.delayFeedbackL);
    this.delayFeedbackL.connect(this.delayRight);
    this.delayRight.connect(this.delayFeedbackR);
    this.delayFeedbackR.connect(fbHighpass);
    fbHighpass.connect(fbLowpass);
    fbLowpass.connect(this.delayLeft);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      panL.pan.value = -0.6;
      panR.pan.value = 0.6;
      this.delayLeft.connect(panL);
      this.delayRight.connect(panR);
      panL.connect(delayReturn);
      panR.connect(delayReturn);
    } else {
      this.delayLeft.connect(delayReturn);
      this.delayRight.connect(delayReturn);
    }
    delayReturn.connect(this.moodFilter);
  }

  dispose(): void {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.moodFilter = null;
    this.sidechainGain = null;
    this.tapeSaturator = null;
    this.compressor = null;
    this.reverbSend = null;
    this.gatedReverbSend = null;
    this.delaySend = null;
    this.delayLeft = null;
    this.delayRight = null;
    this.delayFeedbackL = null;
    this.delayFeedbackR = null;
    this.noiseBuffer = null;
  }

  setMasterMuted(muted: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_UNMUTED_GAIN, this.ctx.currentTime, 0.04);
  }

  setFilterTarget(cutoffHz: number, q: number, timeConstantSec = 0.08): void {
    if (!this.ctx || !this.moodFilter) return;
    const now = this.ctx.currentTime;
    this.moodFilter.frequency.setTargetAtTime(safeFreq(cutoffHz), now, timeConstantSec);
    this.moodFilter.Q.setTargetAtTime(clamp(q, 0.5, 6), now, timeConstantSec);
  }

  syncDelayTempo(bpm: number): void {
    if (!this.ctx || !this.delayLeft || !this.delayRight) return;
    const dottedEighth = clamp((60 / Math.max(60, bpm)) * 0.75, 0.22, 0.55);
    const now = this.ctx.currentTime;
    this.delayLeft.delayTime.setTargetAtTime(dottedEighth, now, 0.08);
    this.delayRight.delayTime.setTargetAtTime(dottedEighth, now, 0.08);
  }

  setDelayFeedback(amount: number): void {
    if (!this.ctx || !this.delayFeedbackL || !this.delayFeedbackR) return;
    const fb = clamp(amount, 0.05, 0.55);
    const now = this.ctx.currentTime;
    this.delayFeedbackL.gain.setTargetAtTime(fb, now, 0.08);
    this.delayFeedbackR.gain.setTargetAtTime(fb, now, 0.08);
  }

  triggerTapeStop(): void {
    if (!this.ctx || !this.moodFilter) return;
    const now = this.ctx.currentTime;
    this.moodFilter.frequency.cancelScheduledValues(now);
    this.moodFilter.frequency.setValueAtTime(safeFreq(this.moodFilter.frequency.value), now);
    this.moodFilter.frequency.exponentialRampToValueAtTime(140, now + 0.34);
  }

  private connectPanned(node: AudioNode, pan: number, dest: AudioNode): void {
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner);
      panner.connect(dest);
    } else {
      node.connect(dest);
    }
  }

  triggerPad(
    midis: number[],
    durationSec: number,
    when: number,
    volume: number,
    cutoffHz: number,
    detuneCents: number
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const dur = Math.max(0.4, durationSec);
    const voiceVol = safeVol(volume / Math.max(1, midis.length * 1.6));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.1;
    const baseCut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(baseCut * 0.7), when);
    filter.frequency.linearRampToValueAtTime(safeFreq(baseCut * 1.25), when + Math.min(0.45, dur * 0.45));
    filter.frequency.exponentialRampToValueAtTime(safeFreq(baseCut * 0.8), when + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(voiceVol, when + 0.18);
    env.gain.setValueAtTime(voiceVol, Math.max(when + 0.2, when + dur - 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.05);

    filter.connect(env);
    env.connect(this.musicBus);
    if (this.reverbSend) {
      const revSend = this.ctx.createGain();
      revSend.gain.value = 0.42;
      env.connect(revSend);
      revSend.connect(this.reverbSend);
    }

    const total = midis.length;
    for (let i = 0; i < total; i++) {
      const hz = safeFreq(midiToHz(midis[i]));
      const spread = total > 1 ? ((i / (total - 1)) * 2 - 1) * 0.45 : 0;

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = i === 0 ? 'triangle' : 'sawtooth';
      oscA.frequency.setValueAtTime(hz, when);
      oscB.frequency.setValueAtTime(hz, when);
      oscA.detune.setValueAtTime(-detuneCents, when);
      oscB.detune.setValueAtTime(detuneCents, when);

      this.connectPanned(oscA, spread - 0.15, filter);
      this.connectPanned(oscB, spread + 0.15, filter);

      oscA.start(when);
      oscB.start(when);
      oscA.stop(when + dur + 0.08);
      oscB.stop(when + dur + 0.08);
    }
  }

  triggerBass(
    midi: number,
    durationSec: number,
    when: number,
    volume: number,
    cutoffHz: number,
    resonance: number,
    drive: number
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const dur = Math.max(0.08, durationSec);
    const hz = safeFreq(midiToHz(midi));
    const vol = safeVol(volume);

    const oscMain = this.ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(hz, when);

    const oscSub = this.ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(safeFreq(hz * 0.5), when);
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.55;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = clamp(resonance, 0.7, 10);
    const cut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(cut * 2.4), when);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(cut * 0.55), when + Math.min(0.09, dur * 0.8));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    oscMain.connect(filter);
    oscSub.connect(subGain);
    subGain.connect(filter);

    if (drive > 0.3 && this.driveCurve) {
      const oscDet = this.ctx.createOscillator();
      oscDet.type = 'sawtooth';
      oscDet.frequency.setValueAtTime(hz, when);
      oscDet.detune.setValueAtTime(6, when);
      const detGain = this.ctx.createGain();
      detGain.gain.value = 0.45;
      oscDet.connect(detGain);
      detGain.connect(filter);
      oscDet.start(when);
      oscDet.stop(when + dur + 0.03);

      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this.driveCurve;
      filter.connect(shaper);
      shaper.connect(env);
    } else {
      filter.connect(env);
    }

    env.connect(this.musicBus);
    oscMain.start(when);
    oscSub.start(when);
    oscMain.stop(when + dur + 0.03);
    oscSub.stop(when + dur + 0.03);
  }

  triggerArp(
    midi: number,
    durationSec: number,
    when: number,
    volume: number,
    fmRatio: number,
    fmIndex: number,
    cutoffHz: number,
    pan: number
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const dur = Math.max(0.06, durationSec);
    const hz = safeFreq(midiToHz(midi));
    const vol = safeVol(volume);

    const carrier = this.ctx.createOscillator();
    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(hz, when);

    const mod = this.ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(safeFreq(hz * fmRatio), when);

    const modGain = this.ctx.createGain();
    const indexHz = Math.max(10, hz * fmIndex);
    modGain.gain.setValueAtTime(indexHz, when);
    modGain.gain.exponentialRampToValueAtTime(0.01, when + Math.min(0.06, dur * 0.75));
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(safeFreq(cutoffHz), when);
    filter.Q.value = 1.6;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    carrier.connect(filter);
    filter.connect(env);

    this.connectPanned(env, pan, this.musicBus);
    if (this.delaySend) {
      const delTap = this.ctx.createGain();
      delTap.gain.value = 0.28;
      env.connect(delTap);
      delTap.connect(this.delaySend);
    }
    if (this.reverbSend) {
      const revTap = this.ctx.createGain();
      revTap.gain.value = 0.16;
      env.connect(revTap);
      revTap.connect(this.reverbSend);
    }

    mod.start(when);
    carrier.start(when);
    mod.stop(when + dur + 0.03);
    carrier.stop(when + dur + 0.03);
  }

  triggerLead(
    midi: number,
    durationSec: number,
    when: number,
    volume: number,
    wave: OscillatorType,
    cutoffHz: number,
    detuneCents: number,
    pan: number
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const dur = Math.max(0.1, durationSec);
    const hz = safeFreq(midiToHz(midi));
    const vol = safeVol(volume);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = wave;
    osc2.type = wave === 'square' ? 'sawtooth' : wave;
    osc1.frequency.setValueAtTime(hz, when);
    osc2.frequency.setValueAtTime(hz, when);
    osc1.detune.setValueAtTime(-detuneCents, when);
    osc2.detune.setValueAtTime(detuneCents, when);

    // Subtle analog pitch vibrato
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.4, when);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(0.0001, when);
    lfoGain.gain.linearRampToValueAtTime(6, when + Math.min(0.14, dur * 0.4));
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.detune);
    lfoGain.connect(osc2.detune);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.4;
    const cut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(cut * 1.45), when);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(cut * 0.72), when + Math.min(0.18, dur));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.018);
    env.gain.setValueAtTime(vol * 0.85, Math.max(when + 0.025, when + dur - 0.06));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.04);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);

    this.connectPanned(env, pan, this.musicBus);
    if (this.delaySend) {
      const delTap = this.ctx.createGain();
      delTap.gain.value = 0.35;
      env.connect(delTap);
      delTap.connect(this.delaySend);
    }
    if (this.reverbSend) {
      const revTap = this.ctx.createGain();
      revTap.gain.value = 0.28;
      env.connect(revTap);
      revTap.connect(this.reverbSend);
    }

    lfo.start(when);
    osc1.start(when);
    osc2.start(when);
    lfo.stop(when + dur + 0.06);
    osc1.stop(when + dur + 0.06);
    osc2.stop(when + dur + 0.06);
  }

  triggerKick(when: number, volume: number, sidechainDepth: number): void {
    if (!this.ctx || !this.tapeSaturator) return;
    const vol = safeVol(volume);

    // Sub punch routed directly into tapeSaturator so kick bypasses sidechain ducking
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, when);
    osc.frequency.exponentialRampToValueAtTime(46, when + 0.065);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.19);

    osc.connect(env);
    env.connect(this.tapeSaturator);
    osc.start(when);
    osc.stop(when + 0.21);

    // Crisp click transient
    if (this.noiseBuffer) {
      const click = this.ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, when);
      bp.Q.value = 1.8;
      const clickGain = this.ctx.createGain();
      clickGain.gain.setValueAtTime(safeVol(vol * 0.28), when);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.015);
      click.connect(bp);
      bp.connect(clickGain);
      clickGain.connect(this.tapeSaturator);
      click.start(when);
      click.stop(when + 0.025);
    }

    // Real sidechain pump on music bus
    if (this.sidechainGain && sidechainDepth > 0.02) {
      const minGain = clamp(1 - sidechainDepth, 0.25, 0.98);
      const sc = this.sidechainGain.gain;
      sc.cancelScheduledValues(when);
      sc.setValueAtTime(1, when);
      sc.linearRampToValueAtTime(minGain, when + 0.015);
      sc.exponentialRampToValueAtTime(1, when + 0.155);
    }
  }

  triggerSnare(when: number, volume: number, gatedAmt: number): void {
    if (!this.ctx || !this.musicBus) return;
    const vol = safeVol(volume);

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, when);
    body.frequency.exponentialRampToValueAtTime(125, when + 0.09);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(safeVol(vol * 0.55), when);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);

    body.connect(bodyGain);
    bodyGain.connect(this.musicBus);
    body.start(when);
    body.stop(when + 0.13);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1400, when);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(safeVol(vol * 0.72), when);
      nGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.musicBus);

      if (this.gatedReverbSend && gatedAmt > 0.01) {
        const gTap = this.ctx.createGain();
        gTap.gain.value = clamp(gatedAmt, 0.05, 1.0);
        nGain.connect(gTap);
        gTap.connect(this.gatedReverbSend);
      }

      noise.start(when);
      noise.stop(when + 0.16);
    }
  }

  triggerHat(when: number, volume: number, open: boolean): void {
    if (!this.ctx || !this.musicBus) return;
    const vol = safeVol(volume);
    const dur = open ? 0.18 : 0.045;

    const sum = this.ctx.createGain();
    sum.gain.setValueAtTime(vol, when);
    sum.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7500, when);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      n.connect(hp);
      n.start(when);
      n.stop(when + dur + 0.02);
    }

    // Metallic 808-style partials
    const partials = [330, 517, 741, 1088];
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(9500, when);
    bp.Q.value = 1.4;
    const metalGain = this.ctx.createGain();
    metalGain.gain.value = 0.28;
    for (const freq of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, when);
      osc.connect(metalGain);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    }
    metalGain.connect(bp);
    bp.connect(sum);
    hp.connect(sum);

    this.connectPanned(sum, 0.18, this.musicBus);
  }

  triggerTom(when: number, pitchIndex: 0 | 1 | 2, volume: number): void {
    if (!this.ctx || !this.musicBus) return;
    const starts = [250, 185, 138];
    const ends = [125, 92, 66];
    const pans = [-0.45, 0, 0.45];
    const vol = safeVol(volume);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(starts[pitchIndex], when);
    osc.frequency.exponentialRampToValueAtTime(ends[pitchIndex], when + 0.14);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.17);

    osc.connect(env);
    this.connectPanned(env, pans[pitchIndex], this.musicBus);
    if (this.gatedReverbSend) {
      const gTap = this.ctx.createGain();
      gTap.gain.value = 0.5;
      env.connect(gTap);
      gTap.connect(this.gatedReverbSend);
    }

    osc.start(when);
    osc.stop(when + 0.19);
  }

  triggerCrash(when: number, volume: number): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const vol = safeVol(volume);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4200, when);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(vol, when);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.95);

    src.connect(hp);
    hp.connect(env);
    this.connectPanned(env, -0.15, this.musicBus);
    if (this.reverbSend) {
      const revTap = this.ctx.createGain();
      revTap.gain.value = 0.45;
      env.connect(revTap);
      revTap.connect(this.reverbSend);
    }

    src.start(when);
    src.stop(when + 0.98);
  }

  playSfx(cue: SfxCue): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    switch (cue) {
      case 'step':
        this.sfxTone(115, 62, 0.055, 'sine', 0.16, now);
        this.sfxNoise(0.025, 'lowpass', 720, 0.08, now);
        break;
      case 'paint':
        this.sfxTone(360, 920, 0.14, 'triangle', 0.2, now);
        this.sfxTone(1046.5, 1318.5, 0.12, 'sine', 0.12, now + 0.04);
        break;
      case 'key':
        this.sfxTone(1100, 680, 0.032, 'triangle', 0.09, now);
        this.sfxNoise(0.018, 'highpass', 3200, 0.06, now);
        break;
      case 'terminal_ok':
        this.sfxTone(440, 440, 0.08, 'triangle', 0.17, now);
        this.sfxTone(554.37, 554.37, 0.09, 'triangle', 0.18, now + 0.06);
        this.sfxTone(659.25, 659.25, 0.16, 'sine', 0.2, now + 0.12);
        break;
      case 'door_breach':
        this.sfxTone(110, 34, 0.24, 'sawtooth', 0.38, now);
        this.sfxNoise(0.22, 'bandpass', 680, 0.44, now);
        break;
      case 'strike':
        this.sfxTone(185, 52, 0.15, 'sawtooth', 0.34, now);
        this.sfxNoise(0.12, 'bandpass', 1350, 0.34, now);
        break;
      case 'dash':
        this.sfxNoise(0.12, 'bandpass', 1800, 0.22, now);
        this.sfxTone(380, 840, 0.11, 'sine', 0.18, now);
        break;
      case 'alarm':
        // Syndicate low-brass warning double-pulse
        this.sfxTone(310, 220, 0.18, 'sawtooth', 0.22, now);
        this.sfxTone(260, 195, 0.2, 'sawtooth', 0.24, now + 0.19);
        break;
      case 'victory': {
        const notes = [261.63, 329.63, 392.0, 493.88, 587.33];
        notes.forEach((hz, idx) => {
          this.sfxTone(hz, hz, idx === notes.length - 1 ? 0.42 : 0.16, 'triangle', 0.22, now + idx * 0.085);
        });
        break;
      }
      case 'error':
        this.sfxTone(180, 88, 0.2, 'sawtooth', 0.24, now);
        this.sfxTone(184, 91, 0.19, 'sawtooth', 0.14, now);
        break;
      case 'cassette':
        this.sfxTone(420, 180, 0.055, 'triangle', 0.2, now);
        this.sfxNoise(0.025, 'highpass', 2400, 0.18, now + 0.015);
        break;
    }
  }

  private sfxTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    when: number
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(safeFreq(freqStart), when);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(safeFreq(freqEnd), when + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(safeVol(volume), when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(when);
    osc.stop(when + durationSec + 0.02);
  }

  private sfxNoise(
    durationSec: number,
    filterType: BiquadFilterType,
    centerHz: number,
    volume: number,
    when: number
  ): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(safeFreq(centerHz), when);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(safeVol(volume), when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(when);
    src.stop(when + durationSec + 0.02);
  }

  private createSoftClipCurve(k: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buf = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buf);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    return curve;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x51a7f311;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    return buffer;
  }

  private createHallImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let seed = ch === 0 ? 0x243f6a88 : 0x85a308d3;
      let lp = 0;
      for (let i = 0; i < length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        const t = i / length;
        const env = Math.pow(1 - t, 2.6) * (i < ctx.sampleRate * 0.02 ? i / (ctx.sampleRate * 0.02) : 1);
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env;
      }
    }
    return buffer;
  }

  private createGatedImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const gateStart = Math.floor(length * 0.88);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let seed = ch === 0 ? 0x13198a2e : 0x03707344;
      let lp = 0;
      for (let i = 0; i < length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 0xffffffff) * 2 - 1;
        const gateEnv = i >= gateStart ? Math.max(0, 1 - (i - gateStart) / Math.max(1, length - gateStart)) : 1;
        lp = lp * 0.45 + white * 0.55;
        data[i] = lp * gateEnv * 0.9;
      }
    }
    return buffer;
  }
}
