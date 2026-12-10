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
  | 'cassette'
  | 'gunshot'
  | 'ricochet'
  | 'knife_slash'
  | 'reload'
  | 'boss_phase'
  | 'boss_fire'
  | 'boss_charge'
  | 'cutscene_drone'
  | 'cutscene_stomp'
  | 'cutscene_charge'
  | 'cutscene_title';

const MASTER_UNMUTED_GAIN = 0.4;
const MUSIC_BASE_GAIN = 0.72;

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
  private sfxSaturator: WaveShaperNode | null = null;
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
  private heavyDriveCurve: Float32Array<ArrayBuffer> | null = null;
  private kickCurve: Float32Array<ArrayBuffer> | null = null;

  init(ctx: AudioContext, muted: boolean): void {
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = muted ? 0 : MASTER_UNMUTED_GAIN;
    this.masterGain.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = MUSIC_BASE_GAIN;

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 1.38;
    this.sfxGain.connect(this.masterGain);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxSaturator = ctx.createWaveShaper();
    this.sfxSaturator.curve = this.createSoftClipCurve(2.4);
    this.sfxBus.connect(this.sfxSaturator);
    this.sfxSaturator.connect(this.sfxGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 1;

    this.moodFilter = ctx.createBiquadFilter();
    this.moodFilter.type = 'lowpass';
    this.moodFilter.frequency.value = 16000;
    this.moodFilter.Q.value = 1.0;

    this.sidechainGain = ctx.createGain();
    this.sidechainGain.gain.value = 1;

    this.tapeSaturator = ctx.createWaveShaper();
    this.tapeSaturator.curve = this.createSoftClipCurve(2.9);
    this.tapeSaturator.oversample = '2x';

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 4.5;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.14;

    this.musicBus.connect(this.moodFilter);
    this.moodFilter.connect(this.sidechainGain);
    this.sidechainGain.connect(this.tapeSaturator);
    this.tapeSaturator.connect(this.compressor);
    this.compressor.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);

    this.noiseBuffer = this.createNoiseBuffer(ctx);
    this.driveCurve = this.createSoftClipCurve(4.2);
    this.heavyDriveCurve = this.createSoftClipCurve(6.8);
    this.kickCurve = this.createSoftClipCurve(3.4);

    this.setupFxSends(ctx);
  }

  private setupFxSends(ctx: AudioContext): void {
    if (!this.moodFilter) return;

    // 1. Dark Cavernous Warehouse Reverb (2.1s heavily damped IR)
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1;
    const hallConv = ctx.createConvolver();
    hallConv.buffer = this.createHallImpulse(ctx, 2.1);
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.34;
    this.reverbSend.connect(hallConv);
    hallConv.connect(reverbReturn);
    reverbReturn.connect(this.moodFilter);

    // 2. Massive 80s Industrial Gated Snare Reverb (0.40s dense burst)
    this.gatedReverbSend = ctx.createGain();
    this.gatedReverbSend.gain.value = 1;
    const gatedConv = ctx.createConvolver();
    gatedConv.buffer = this.createGatedImpulse(ctx, 0.4);
    const gatedReturn = ctx.createGain();
    gatedReturn.gain.value = 0.48;
    this.gatedReverbSend.connect(gatedConv);
    gatedConv.connect(gatedReturn);
    gatedReturn.connect(this.moodFilter);

    // 3. Dark Stereo Ping-Pong Delay (highpass 320Hz + lowpass 2100Hz in feedback)
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 1;
    this.delayLeft = ctx.createDelay(1.2);
    this.delayRight = ctx.createDelay(1.2);
    this.delayLeft.delayTime.value = 0.36;
    this.delayRight.delayTime.value = 0.36;

    this.delayFeedbackL = ctx.createGain();
    this.delayFeedbackR = ctx.createGain();
    this.delayFeedbackL.gain.value = 0.32;
    this.delayFeedbackR.gain.value = 0.32;

    const fbHighpass = ctx.createBiquadFilter();
    fbHighpass.type = 'highpass';
    fbHighpass.frequency.value = 320;
    const fbLowpass = ctx.createBiquadFilter();
    fbLowpass.type = 'lowpass';
    fbLowpass.frequency.value = 2100;

    const delayReturn = ctx.createGain();
    delayReturn.gain.value = 0.28;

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
      panL.pan.value = -0.62;
      panR.pan.value = 0.62;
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
    this.sfxSaturator = null;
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
    this.driveCurve = null;
    this.heavyDriveCurve = null;
    this.kickCurve = null;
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
    this.moodFilter.frequency.exponentialRampToValueAtTime(120, now + 0.34);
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
    const voiceVol = safeVol(volume / Math.max(1, midis.length * 1.45));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.0;
    const baseCut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(baseCut * 0.55), when);
    filter.frequency.linearRampToValueAtTime(safeFreq(baseCut * 1.15), when + Math.min(0.42, dur * 0.45));
    filter.frequency.exponentialRampToValueAtTime(safeFreq(baseCut * 0.65), when + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(voiceVol, when + 0.16);
    env.gain.setValueAtTime(voiceVol, Math.max(when + 0.18, when + dur - 0.35));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.05);

    filter.connect(env);
    env.connect(this.musicBus);
    if (this.reverbSend) {
      const revSend = this.ctx.createGain();
      revSend.gain.value = 0.45;
      env.connect(revSend);
      revSend.connect(this.reverbSend);
    }

    // Sub-root dark Reese drone (-12 semitones below lowest chord tone)
    if (midis.length > 0) {
      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(safeFreq(midiToHz(midis[0] - 12)), when);
      subOsc.detune.setValueAtTime(-detuneCents * 0.5, when);
      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.45;
      subOsc.connect(subGain);
      subGain.connect(filter);
      subOsc.start(when);
      subOsc.stop(when + dur + 0.08);
    }

    const total = midis.length;
    for (let i = 0; i < total; i++) {
      const hz = safeFreq(midiToHz(midis[i]));
      const spread = total > 1 ? ((i / (total - 1)) * 2 - 1) * 0.5 : 0;

      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(hz, when);
      oscB.frequency.setValueAtTime(hz, when);
      oscA.detune.setValueAtTime(-detuneCents, when);
      oscB.detune.setValueAtTime(detuneCents, when);

      this.connectPanned(oscA, spread - 0.18, filter);
      this.connectPanned(oscB, spread + 0.18, filter);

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
    oscSub.type = 'square';
    oscSub.frequency.setValueAtTime(safeFreq(hz * 0.5), when);
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.6;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = clamp(resonance, 1.5, 10);
    const cut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(cut * 2.6), when);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(cut * 0.45), when + Math.min(0.095, dur * 0.85));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    // Pre-filter sum with detuned saw + square sub into overdrive waveshaper
    const preSum = this.ctx.createGain();
    preSum.gain.value = 1;
    oscMain.connect(preSum);
    oscSub.connect(subGain);
    subGain.connect(preSum);

    if (drive >= 0.25) {
      const oscDet = this.ctx.createOscillator();
      oscDet.type = 'sawtooth';
      oscDet.frequency.setValueAtTime(hz, when);
      oscDet.detune.setValueAtTime(7, when);
      const detGain = this.ctx.createGain();
      detGain.gain.value = 0.55;
      oscDet.connect(detGain);
      detGain.connect(preSum);
      oscDet.start(when);
      oscDet.stop(when + dur + 0.03);
    }

    const curve = drive >= 0.55 ? this.heavyDriveCurve : this.driveCurve;
    if (curve) {
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = curve;
      preSum.connect(shaper);
      shaper.connect(filter);
    } else {
      preSum.connect(filter);
    }

    filter.connect(env);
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
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(hz, when);

    const mod = this.ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(safeFreq(hz * fmRatio), when);

    const modGain = this.ctx.createGain();
    const indexHz = Math.max(12, hz * fmIndex);
    modGain.gain.setValueAtTime(indexHz, when);
    modGain.gain.exponentialRampToValueAtTime(0.01, when + Math.min(0.06, dur * 0.75));
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 4.2;
    const cut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(cut * 1.65), when);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(cut * 0.28), when + Math.min(0.11, dur * 0.85));

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    carrier.connect(filter);
    filter.connect(env);

    this.connectPanned(env, pan, this.musicBus);
    if (this.delaySend) {
      const delTap = this.ctx.createGain();
      delTap.gain.value = 0.26;
      env.connect(delTap);
      delTap.connect(this.delaySend);
    }
    if (this.reverbSend) {
      const revTap = this.ctx.createGain();
      revTap.gain.value = 0.18;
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
    pan: number,
    drive = 0.5
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const dur = Math.max(0.1, durationSec);
    const hz = safeFreq(midiToHz(midi));
    const vol = safeVol(volume);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const oscSub = this.ctx.createOscillator();
    osc1.type = wave;
    osc2.type = wave === 'square' ? 'sawtooth' : wave;
    oscSub.type = 'sawtooth';
    osc1.frequency.setValueAtTime(hz, when);
    osc2.frequency.setValueAtTime(hz, when);
    oscSub.frequency.setValueAtTime(safeFreq(hz * 0.5), when);
    osc1.detune.setValueAtTime(-detuneCents, when);
    osc2.detune.setValueAtTime(detuneCents, when);

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.38;

    // Subtle analog pitch vibrato
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.4, when);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(0.0001, when);
    lfoGain.gain.linearRampToValueAtTime(6.5, when + Math.min(0.14, dur * 0.4));
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.detune);
    lfoGain.connect(osc2.detune);

    const preSum = this.ctx.createGain();
    preSum.gain.value = 1;
    osc1.connect(preSum);
    osc2.connect(preSum);
    oscSub.connect(subGain);
    subGain.connect(preSum);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3.0;
    const cut = safeFreq(cutoffHz);
    filter.frequency.setValueAtTime(safeFreq(cut * 1.55), when);
    filter.frequency.exponentialRampToValueAtTime(safeFreq(cut * 0.62), when + Math.min(0.18, dur));

    const curve = drive > 0.65 ? this.heavyDriveCurve : this.driveCurve;
    if (curve) {
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = curve;
      preSum.connect(shaper);
      shaper.connect(filter);
    } else {
      preSum.connect(filter);
    }

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.015);
    env.gain.setValueAtTime(vol * 0.88, Math.max(when + 0.025, when + dur - 0.06));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.04);

    filter.connect(env);

    this.connectPanned(env, pan, this.musicBus);
    if (this.delaySend) {
      const delTap = this.ctx.createGain();
      delTap.gain.value = 0.34;
      env.connect(delTap);
      delTap.connect(this.delaySend);
    }
    if (this.reverbSend) {
      const revTap = this.ctx.createGain();
      revTap.gain.value = 0.3;
      env.connect(revTap);
      revTap.connect(this.reverbSend);
    }

    lfo.start(when);
    osc1.start(when);
    osc2.start(when);
    oscSub.start(when);
    lfo.stop(when + dur + 0.06);
    osc1.stop(when + dur + 0.06);
    osc2.stop(when + dur + 0.06);
    oscSub.stop(when + dur + 0.06);
  }

  triggerKick(when: number, volume: number, sidechainDepth: number): void {
    if (!this.ctx || !this.tapeSaturator) return;
    const vol = safeVol(volume);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, when);
    osc.frequency.exponentialRampToValueAtTime(38, when + 0.055);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);

    osc.connect(env);
    if (this.kickCurve) {
      const kSat = this.ctx.createWaveShaper();
      kSat.curve = this.kickCurve;
      env.connect(kSat);
      kSat.connect(this.tapeSaturator);
    } else {
      env.connect(this.tapeSaturator);
    }
    osc.start(when);
    osc.stop(when + 0.24);

    // Gritty mid-knock transient
    if (this.noiseBuffer) {
      const click = this.ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, when);
      bp.Q.value = 1.6;
      const clickGain = this.ctx.createGain();
      clickGain.gain.setValueAtTime(safeVol(vol * 0.34), when);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.016);
      click.connect(bp);
      bp.connect(clickGain);
      clickGain.connect(this.tapeSaturator);
      click.start(when);
      click.stop(when + 0.028);
    }

    // Deep industrial sidechain pump on music bus
    if (this.sidechainGain && sidechainDepth > 0.02) {
      const minGain = clamp(1 - sidechainDepth, 0.22, 0.98);
      const sc = this.sidechainGain.gain;
      sc.cancelScheduledValues(when);
      sc.setValueAtTime(1, when);
      sc.linearRampToValueAtTime(minGain, when + 0.014);
      sc.exponentialRampToValueAtTime(1, when + 0.165);
    }
  }

  triggerSnare(when: number, volume: number, gatedAmt: number): void {
    if (!this.ctx || !this.musicBus) return;
    const vol = safeVol(volume);

    const bodyTri = this.ctx.createOscillator();
    bodyTri.type = 'triangle';
    bodyTri.frequency.setValueAtTime(175, when);
    bodyTri.frequency.exponentialRampToValueAtTime(92, when + 0.095);

    const bodySaw = this.ctx.createOscillator();
    bodySaw.type = 'sawtooth';
    bodySaw.frequency.setValueAtTime(175, when);
    bodySaw.frequency.exponentialRampToValueAtTime(92, when + 0.095);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(safeVol(vol * 0.65), when);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);

    bodyTri.connect(bodyGain);
    bodySaw.connect(bodyGain);
    bodyGain.connect(this.musicBus);
    bodyTri.start(when);
    bodySaw.start(when);
    bodyTri.stop(when + 0.14);
    bodySaw.stop(when + 0.14);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950, when);
      bp.Q.value = 1.2;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, when);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(safeVol(vol * 0.8), when);
      nGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);

      noise.connect(bp);
      noise.connect(hp);
      bp.connect(nGain);
      hp.connect(nGain);
      nGain.connect(this.musicBus);

      if (this.gatedReverbSend && gatedAmt > 0.01) {
        const gTap = this.ctx.createGain();
        gTap.gain.value = clamp(gatedAmt, 0.1, 1.0);
        nGain.connect(gTap);
        gTap.connect(this.gatedReverbSend);
      }

      noise.start(when);
      noise.stop(when + 0.18);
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
    hp.frequency.setValueAtTime(6800, when);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      n.connect(hp);
      n.start(when);
      n.stop(when + dur + 0.02);
    }

    // Gritty dark industrial metallic partials
    const partials = [295, 463, 689, 1012];
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(8200, when);
    bp.Q.value = 1.6;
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
    const starts = [185, 138, 102];
    const ends = [78, 58, 44];
    const pans = [-0.45, 0, 0.45];
    const vol = safeVol(volume);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(starts[pitchIndex], when);
    osc.frequency.exponentialRampToValueAtTime(ends[pitchIndex], when + 0.16);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.19);

    osc.connect(env);
    this.connectPanned(env, pans[pitchIndex], this.musicBus);
    if (this.gatedReverbSend) {
      const gTap = this.ctx.createGain();
      gTap.gain.value = 0.58;
      env.connect(gTap);
      gTap.connect(this.gatedReverbSend);
    }

    osc.start(when);
    osc.stop(when + 0.21);
  }

  triggerCrash(when: number, volume: number): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const vol = safeVol(volume);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3600, when);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(vol, when);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.98);

    src.connect(hp);
    hp.connect(env);
    this.connectPanned(env, -0.15, this.musicBus);
    if (this.reverbSend) {
      const revTap = this.ctx.createGain();
      revTap.gain.value = 0.48;
      env.connect(revTap);
      revTap.connect(this.reverbSend);
    }

    src.start(when);
    src.stop(when + 1.0);
  }

  triggerIndustrialClang(when: number, volume: number): void {
    if (!this.ctx || !this.musicBus) return;
    const vol = safeVol(volume);
    const dur = 0.24;

    const carrier = this.ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(safeFreq(620), when);
    carrier.frequency.exponentialRampToValueAtTime(safeFreq(210), when + dur);

    const mod = this.ctx.createOscillator();
    mod.type = 'square';
    mod.frequency.setValueAtTime(safeFreq(917), when);
    mod.frequency.exponentialRampToValueAtTime(safeFreq(311), when + dur);

    const modGain = this.ctx.createGain();
    modGain.gain.setValueAtTime(420, when);
    modGain.gain.exponentialRampToValueAtTime(10, when + dur);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(safeFreq(1850), when);
    bp.Q.value = 1.9;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.heavyDriveCurve || this.driveCurve;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(vol, when + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    carrier.connect(shaper);
    shaper.connect(bp);
    bp.connect(env);
    this.connectPanned(env, 0.14, this.musicBus);

    if (this.gatedReverbSend) {
      const gTap = this.ctx.createGain();
      gTap.gain.value = 0.65;
      env.connect(gTap);
      gTap.connect(this.gatedReverbSend);
    }

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const nBp = this.ctx.createBiquadFilter();
      nBp.type = 'bandpass';
      nBp.frequency.setValueAtTime(safeFreq(2400), when);
      nBp.Q.value = 1.5;
      const nEnv = this.ctx.createGain();
      nEnv.gain.setValueAtTime(safeVol(vol * 0.7), when);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
      n.connect(nBp);
      nBp.connect(nEnv);
      nEnv.connect(this.musicBus);
      n.start(when);
      n.stop(when + 0.13);
    }

    carrier.start(when);
    mod.start(when);
    carrier.stop(when + dur + 0.03);
    mod.stop(when + dur + 0.03);
  }

  playSfx(cue: SfxCue): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    switch (cue) {
      case 'step':
        this.sfxTone(110, 58, 0.055, 'sine', 0.16, now);
        this.sfxNoise(0.025, 'lowpass', 650, 0.08, now);
        break;
      case 'paint':
        this.sfxTone(320, 860, 0.14, 'sawtooth', 0.16, now);
        this.sfxTone(880, 1174.66, 0.12, 'triangle', 0.12, now + 0.04);
        break;
      case 'key':
        this.sfxTone(980, 620, 0.032, 'triangle', 0.09, now);
        this.sfxNoise(0.018, 'highpass', 3000, 0.06, now);
        break;
      case 'terminal_ok':
        this.sfxTone(293.66, 293.66, 0.08, 'triangle', 0.17, now);
        this.sfxTone(440.0, 440.0, 0.09, 'triangle', 0.18, now + 0.06);
        this.sfxTone(587.33, 587.33, 0.16, 'sine', 0.2, now + 0.12);
        break;
      case 'door_breach':
        this.sfxTone(95, 28, 0.26, 'sawtooth', 0.42, now);
        this.sfxNoise(0.24, 'bandpass', 580, 0.46, now);
        break;
      case 'strike':
        this.duckMusic(0.45, 0.16, now);
        this.sfxTone(185, 38, 0.2, 'sawtooth', 0.82, now, true);
        this.sfxNoise(0.16, 'bandpass', 1250, 0.82, now);
        this.sfxTone(680, 320, 0.1, 'square', 0.48, now);
        break;
      case 'dash':
        this.sfxNoise(0.16, 'bandpass', 1750, 0.6, now);
        this.sfxTone(280, 880, 0.14, 'triangle', 0.48, now);
        break;
      case 'alarm':
        this.sfxTone(290, 195, 0.18, 'sawtooth', 0.24, now);
        this.sfxTone(240, 175, 0.2, 'sawtooth', 0.26, now + 0.19);
        break;
      case 'victory': {
        // Dark-neon minor-9th/power fanfare (A3 - E4 - A4 - B4 - C5 - E5)
        const notes = [220.0, 329.63, 440.0, 493.88, 523.25, 659.25];
        notes.forEach((hz, idx) => {
          this.sfxTone(hz, hz, idx === notes.length - 1 ? 0.46 : 0.16, 'sawtooth', 0.18, now + idx * 0.08);
          this.sfxTone(hz * 0.5, hz * 0.5, idx === notes.length - 1 ? 0.46 : 0.16, 'triangle', 0.14, now + idx * 0.08);
        });
        break;
      }
      case 'error':
        this.sfxTone(155, 72, 0.22, 'sawtooth', 0.26, now);
        this.sfxTone(160, 76, 0.21, 'sawtooth', 0.16, now);
        break;
      case 'cassette':
        this.sfxTone(380, 150, 0.055, 'triangle', 0.22, now);
        this.sfxNoise(0.025, 'highpass', 2200, 0.18, now + 0.015);
        break;
      case 'gunshot':
        this.duckMusic(0.45, 0.16, now);
        this.sfxTone(210, 44, 0.14, 'sine', 0.95, now);
        this.sfxTone(1350, 130, 0.15, 'sawtooth', 0.85, now, true);
        this.sfxNoise(0.13, 'bandpass', 2100, 0.92, now);
        this.sfxTone(3400, 1800, 0.04, 'triangle', 0.38, now + 0.045);
        break;
      case 'ricochet':
        this.duckMusic(0.52, 0.16, now);
        this.sfxTone(3600, 2900, 0.05, 'sine', 0.72, now);
        this.sfxTone(2400, 620, 0.12, 'sawtooth', 0.72, now, true);
        this.sfxTone(760, 1680, 0.11, 'triangle', 0.55, now + 0.06);
        this.sfxNoise(0.09, 'highpass', 3400, 0.65, now);
        break;
      case 'knife_slash':
        this.duckMusic(0.48, 0.15, now);
        this.sfxTone(2200, 4400, 0.055, 'triangle', 0.62, now);
        this.sfxTone(4400, 1650, 0.14, 'sawtooth', 0.58, now + 0.045, true);
        this.sfxNoise(0.14, 'highpass', 2800, 0.88, now);
        this.sfxTone(240, 62, 0.12, 'sawtooth', 0.78, now, true);
        break;
      case 'reload':
        this.sfxTone(420, 210, 0.045, 'triangle', 0.55, now);
        this.sfxNoise(0.03, 'highpass', 2600, 0.45, now);
        this.sfxTone(190, 340, 0.055, 'square', 0.58, now + 0.075);
        this.sfxTone(780, 1320, 0.11, 'triangle', 0.65, now + 0.145);
        break;
      case 'boss_phase':
        this.duckMusic(0.38, 0.35, now);
        this.sfxTone(130, 52, 0.42, 'sawtooth', 0.72, now, true);
        this.sfxTone(260, 540, 0.34, 'sawtooth', 0.56, now + 0.08, true);
        this.sfxNoise(0.32, 'bandpass', 900, 0.68, now);
        break;
      case 'boss_fire': {
        this.duckMusic(0.42, 0.24, now);
        for (const off of [0, 0.065, 0.13]) {
          this.sfxTone(150, 38, 0.11, 'sawtooth', 0.82, now + off, true);
          this.sfxNoise(0.09, 'bandpass', 1200, 0.85, now + off);
        }
        break;
      }
      case 'boss_charge':
        this.duckMusic(0.42, 0.26, now);
        this.sfxTone(120, 480, 0.24, 'sawtooth', 0.72, now, true);
        this.sfxNoise(0.24, 'bandpass', 780, 0.78, now);
        this.sfxTone(110, 30, 0.22, 'sine', 0.9, now + 0.14);
        break;
      case 'cutscene_drone':
        this.sfxTone(55, 48, 1.4, 'sawtooth', 0.26, now);
        this.sfxTone(82.4, 73.4, 1.35, 'triangle', 0.18, now + 0.04);
        this.sfxNoise(1.2, 'lowpass', 320, 0.18, now);
        break;
      case 'cutscene_stomp':
        this.sfxTone(110, 32, 0.28, 'sine', 0.48, now);
        this.sfxTone(145, 45, 0.22, 'triangle', 0.3, now);
        this.sfxNoise(0.2, 'bandpass', 420, 0.34, now);
        break;
      case 'cutscene_charge':
        this.sfxTone(180, 960, 0.72, 'sawtooth', 0.24, now);
        this.sfxTone(270, 1440, 0.72, 'triangle', 0.16, now + 0.05);
        this.sfxNoise(0.55, 'bandpass', 2400, 0.2, now + 0.1);
        break;
      case 'cutscene_title':
        this.sfxTone(73.42, 72.5, 1.35, 'sawtooth', 0.34, now);
        this.sfxTone(110.0, 109.0, 1.3, 'sawtooth', 0.24, now);
        this.sfxTone(293.66, 292.0, 1.25, 'triangle', 0.22, now);
        this.sfxTone(415.3, 412.0, 1.15, 'sine', 0.16, now + 0.02);
        this.sfxNoise(0.35, 'highpass', 3600, 0.22, now);
        break;
    }
  }

  private duckMusic(depth: number, durationSec: number, now: number): void {
    if (!this.ctx || !this.musicGain) return;
    const g = this.musicGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(safeVol(MUSIC_BASE_GAIN), now);
    g.linearRampToValueAtTime(safeVol(MUSIC_BASE_GAIN * clamp(depth, 0.2, 1)), now + 0.01);
    g.exponentialRampToValueAtTime(safeVol(MUSIC_BASE_GAIN), now + Math.max(0.05, durationSec));
  }

  private sfxTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    when: number,
    distorted = false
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
    if (distorted && this.driveCurve) {
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this.driveCurve;
      osc.connect(shaper);
      shaper.connect(gain);
    } else {
      osc.connect(gain);
    }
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
        const env = Math.pow(1 - t, 2.4) * (i < ctx.sampleRate * 0.02 ? i / (ctx.sampleRate * 0.02) : 1);
        lp = lp * 0.84 + white * 0.16;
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
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * gateEnv * 0.95;
      }
    }
    return buffer;
  }
}
