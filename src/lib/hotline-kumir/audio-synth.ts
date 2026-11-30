import type { AudioMood } from './types.ts';
import { HotlineAudioDsp, type SfxCue } from './audio-dsp.ts';
import {
  CASSETTE_TRACKS,
  getTrackById,
  getTrackForLevel,
  resolveBarContext,
  type CassetteTrack,
  type CassetteTrackId,
  type SynthMoodKey,
  type TrackSectionKind,
} from './audio-tracks.ts';

export type { SfxCue, CassetteTrackId, TrackSectionKind, CassetteTrack };
export { CASSETTE_TRACKS };

export interface AudioSynthState {
  mood: AudioMood;
  muted: boolean;
  initialized: boolean;
  lastSfx: SfxCue | null;
  trackId: CassetteTrackId;
  trackTitle: string;
  trackIndex: number;
  trackCount: number;
  bpm: number;
  bar: number;
  section: TrackSectionKind;
  terminalMuffled: boolean;
  tension: number;
}

const STORAGE_MUTE_KEY = 'hotline_kumir_muted';

export class HotlineAudioSynth {
  private ctx: AudioContext | null = null;
  private readonly dsp = new HotlineAudioDsp();
  private readonly audioContextFactory?: () => AudioContext;

  private mood: AudioMood = 'SILENT';
  private muted: boolean;
  private lastSfx: SfxCue | null = null;

  private trackIndex = 0;
  private manualTrackPinned = false;
  private barIndex = 0;
  private stepInBar = 0;
  private terminalMuffled = false;
  private tension = 0;

  private schedulerId: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;

  constructor(forceMute = false, audioContextFactory?: () => AudioContext) {
    this.audioContextFactory = audioContextFactory;
    let savedMute = false;
    if (typeof localStorage !== 'undefined') {
      savedMute = localStorage.getItem(STORAGE_MUTE_KEY) === '1';
    }
    this.muted = forceMute || savedMute;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          void this.ctx.suspend().catch(() => {});
        } else if (!this.muted) {
          void this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  private getCurrentTrack(): CassetteTrack {
    return CASSETTE_TRACKS[this.trackIndex] || CASSETTE_TRACKS[0];
  }

  private getActiveBpm(): number {
    const track = this.getCurrentTrack();
    if (this.mood === 'COMBAT') return Math.round(track.baseBpm * track.combatBpmMult);
    if (this.mood === 'ALERT') {
      const tensionBoost = 1 + this.tension * 0.03;
      return Math.round(track.baseBpm * track.alertBpmMult * tensionBoost);
    }
    return track.baseBpm;
  }

  private getMoodKey(): SynthMoodKey {
    if (this.mood === 'COMBAT') return 'combat';
    if (this.mood === 'ALERT') return 'alert';
    return 'stealth';
  }

  getTracks(): CassetteTrack[] {
    return CASSETTE_TRACKS;
  }

  getAudioState(): AudioSynthState {
    const track = this.getCurrentTrack();
    const ctx = resolveBarContext(track, this.barIndex);
    return {
      mood: this.mood,
      muted: this.muted,
      initialized: this.ctx !== null,
      lastSfx: this.lastSfx,
      trackId: track.id,
      trackTitle: track.fullLabel,
      trackIndex: this.trackIndex,
      trackCount: CASSETTE_TRACKS.length,
      bpm: this.getActiveBpm(),
      bar: this.barIndex,
      section: ctx.section,
      terminalMuffled: this.terminalMuffled,
      tension: this.tension,
    };
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_MUTE_KEY, muted ? '1' : '0');
    }
    this.dsp.setMasterMuted(muted);
    if (!muted && this.mood !== 'SILENT') {
      this.unlock();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      if (this.audioContextFactory) {
        this.ctx = this.audioContextFactory();
      } else if (typeof window !== 'undefined') {
        const AudioCtxClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtxClass) return;
        this.ctx = new AudioCtxClass();
      } else {
        return;
      }

      this.dsp.init(this.ctx, this.muted);
      const track = this.getCurrentTrack();
      this.dsp.syncDelayTempo(this.getActiveBpm());
      this.dsp.setDelayFeedback(track.timbre.delayFeedback);
      this.updateMixFilter();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.ensureSequencerRunning();
  }

  syncLevelTrack(levelId: number): void {
    if (this.manualTrackPinned) return;
    const target = getTrackForLevel(levelId);
    const idx = CASSETTE_TRACKS.findIndex((t) => t.id === target.id);
    if (idx >= 0 && idx !== this.trackIndex) {
      this.selectTrack(idx, false);
    }
  }

  selectTrack(trackIdOrIndex: CassetteTrackId | number, manual = true): void {
    let idx = 0;
    if (typeof trackIdOrIndex === 'number') {
      idx = ((Math.floor(trackIdOrIndex) % CASSETTE_TRACKS.length) + CASSETTE_TRACKS.length) % CASSETTE_TRACKS.length;
    } else {
      const target = getTrackById(trackIdOrIndex);
      idx = Math.max(0, CASSETTE_TRACKS.findIndex((t) => t.id === target.id));
    }

    this.trackIndex = idx;
    this.barIndex = 0;
    this.stepInBar = 0;
    this.manualTrackPinned = manual;

    const track = this.getCurrentTrack();
    if (this.ctx) {
      this.dsp.syncDelayTempo(this.getActiveBpm());
      this.dsp.setDelayFeedback(track.timbre.delayFeedback);
      this.updateMixFilter();
      this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.04);
      if (manual && !this.muted) {
        this.playSfx('cassette');
      }
    }
  }

  nextTrack(): CassetteTrack {
    const nextIdx = (this.trackIndex + 1) % CASSETTE_TRACKS.length;
    this.selectTrack(nextIdx, true);
    if (!this.muted) {
      this.unlock();
    }
    return this.getCurrentTrack();
  }

  setMood(nextMood: AudioMood): void {
    if (this.mood === nextMood) return;
    const prevMood = this.mood;
    this.mood = nextMood;

    if (nextMood === 'SILENT') {
      this.stopSequencer();
      return;
    }

    if (this.ctx && !this.muted) {
      this.dsp.syncDelayTempo(this.getActiveBpm());
      this.updateMixFilter();

      const escalated =
        (prevMood === 'STEALTH' && (nextMood === 'ALERT' || nextMood === 'COMBAT')) ||
        (prevMood === 'ALERT' && nextMood === 'COMBAT');
      if (escalated) {
        this.dsp.triggerCrash(this.ctx.currentTime + 0.02, 0.22);
      }
      this.ensureSequencerRunning();
    }
  }

  setTerminalMuffled(muffled: boolean): void {
    if (this.terminalMuffled === muffled) return;
    this.terminalMuffled = muffled;
    this.updateMixFilter();
  }

  setTension(value: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
    if (Math.abs(this.tension - clamped) < 0.01) return;
    this.tension = clamped;
    this.updateMixFilter();
  }

  triggerTapeStop(): void {
    if (!this.muted && this.ctx) {
      this.dsp.triggerTapeStop();
    }
  }

  playSfx(cue: SfxCue): void {
    this.lastSfx = cue;
    if (this.muted || !this.ctx) return;
    this.dsp.playSfx(cue);
  }

  dispose(): void {
    this.stopSequencer();
    this.dsp.dispose();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  /**
   * Deterministic hook for unit tests to schedule a bar/step into an injected AudioContext.
   */
  scheduleStepForTest(bar: number, step: number, whenSec: number): void {
    if (!this.ctx) return;
    const prevBar = this.barIndex;
    this.barIndex = bar;
    this.scheduleStep(bar, step, whenSec);
    this.barIndex = prevBar;
  }

  private updateMixFilter(): void {
    if (!this.ctx) return;
    if (this.terminalMuffled) {
      this.dsp.setFilterTarget(880, 1.3, 0.08);
      return;
    }
    const baseOpen = this.mood === 'COMBAT' ? 18000 : this.mood === 'ALERT' ? 14500 + this.tension * 3500 : 9500;
    this.dsp.setFilterTarget(baseOpen, 0.95, 0.12);
  }

  private ensureSequencerRunning(): void {
    if (this.schedulerId !== null || !this.ctx || this.mood === 'SILENT') return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedulerId = setInterval(() => {
      if (!this.ctx || this.muted || this.mood === 'SILENT' || this.ctx.state !== 'running') return;
      const track = this.getCurrentTrack();
      const bpm = this.getActiveBpm();
      const sixteenthSec = 60 / bpm / 4;

      while (this.nextNoteTime < this.ctx.currentTime + 0.12) {
        const swingOffset = this.stepInBar % 2 === 1 ? sixteenthSec * track.swing : 0;
        this.scheduleStep(this.barIndex, this.stepInBar, this.nextNoteTime + swingOffset);
        this.nextNoteTime += sixteenthSec;
        this.stepInBar += 1;
        if (this.stepInBar >= 16) {
          this.stepInBar = 0;
          this.barIndex = (this.barIndex + 1) % track.totalBars;
        }
      }
    }, 25);
  }

  private stopSequencer(): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleStep(bar: number, step: number, when: number): void {
    if (!this.ctx) return;
    const track = this.getCurrentTrack();
    const ctx = resolveBarContext(track, bar);
    const moodKey = this.getMoodKey();
    const bpm = this.getActiveBpm();
    const stepSec = 60 / bpm / 4;
    const barSec = stepSec * 16;

    const isIntro = ctx.section === 'INTRO' && moodKey === 'stealth';
    const isBridge = ctx.section === 'BRIDGE';
    const isChorusOrClimax = ctx.section === 'CHORUS' || ctx.section === 'CLIMAX';

    // 1. Section crash on downbeat of Chorus / Climax
    if (step === 0 && ctx.isSectionStart && isChorusOrClimax) {
      this.dsp.triggerCrash(when, moodKey === 'combat' ? 0.24 : 0.16);
    }

    // 2. Dark Brooding Reese / SuperSaw Pad (downbeat of every bar)
    if (step === 0) {
      const padVol = moodKey === 'combat' ? 0.2 : isBridge ? 0.3 : 0.26;
      const padCut = track.timbre.padCutoff + (moodKey === 'alert' ? this.tension * 420 : moodKey === 'combat' ? 480 : 0);
      this.dsp.triggerPad(
        ctx.barChord.padChord,
        barSec * 0.96,
        when,
        padVol * (0.75 + ctx.energy * 0.25),
        padCut,
        track.timbre.padDetune
      );
    }

    // 3. Heavy Chainsaw / Overdriven Resonant Bass
    const bassPattern = track.bassPatterns[moodKey];
    const bassOffset = bassPattern[step % 16];
    if (bassOffset !== null && bassOffset !== undefined && (!isIntro || step % 4 === 0)) {
      const bassMidi = ctx.barChord.rootMidi + bassOffset;
      const bassCutoff =
        track.timbre.bassCutoff +
        (isChorusOrClimax ? 180 : 0) +
        (moodKey === 'alert' ? this.tension * 280 : moodKey === 'combat' ? 360 : 0);
      const bassVol = moodKey === 'combat' ? 0.4 : moodKey === 'alert' ? 0.36 : 0.32;
      const bassDrive =
        moodKey === 'combat'
          ? 0.95
          : moodKey === 'alert'
            ? Math.max(0.75, track.timbre.bassDrive)
            : track.timbre.bassDrive;
      this.dsp.triggerBass(
        bassMidi,
        stepSec * 1.4,
        when,
        bassVol,
        bassCutoff,
        track.timbre.bassResonance,
        bassDrive
      );
    }

    // 4. Gritty Acid / Industrial Saw Arp
    const arpPattern = track.arpPatterns[moodKey];
    const arpIdx = arpPattern[step % 16];
    if (arpIdx !== null && arpIdx !== undefined) {
      const arpNotes = ctx.barChord.arpNotes;
      const arpMidi = arpNotes[arpIdx % arpNotes.length];
      const arpVol =
        (isIntro ? 0.13 : moodKey === 'combat' ? 0.18 : 0.15) *
        (0.75 + ctx.energy * 0.25);
      const arpCutoff = track.timbre.arpCutoff + (moodKey === 'alert' ? this.tension * 750 : moodKey === 'combat' ? 600 : 0);
      const pan = ((step % 4) - 1.5) * 0.18;
      this.dsp.triggerArp(
        arpMidi,
        stepSec * 1.15,
        when,
        arpVol,
        track.timbre.arpFmRatio,
        track.timbre.arpFmIndex,
        arpCutoff,
        pan
      );
    }

    // 5. Heavy Overdriven Darksynth Lead (Chorus, Climax, or Combat riff)
    if (!isBridge && (isChorusOrClimax || moodKey === 'combat')) {
      const phraseStep = (ctx.sectionBar % 4) * 16 + step;
      const phrase =
        moodKey === 'combat'
          ? track.leadPhrases.combatRiff
          : ctx.section === 'CLIMAX'
            ? track.leadPhrases.climax
            : track.leadPhrases.chorus;

      const phraseStepWrapped = moodKey === 'combat' ? phraseStep % 32 : phraseStep;
      const leadDuck = this.terminalMuffled ? 0.45 : 1.0;
      const leadDrive =
        moodKey === 'combat'
          ? 0.9
          : moodKey === 'alert'
            ? 0.65
            : Math.max(0.45, track.timbre.bassDrive * 0.85);

      for (const note of phrase) {
        if (note.step === phraseStepWrapped) {
          this.dsp.triggerLead(
            note.midi,
            note.durSteps * stepSec,
            when,
            0.25 * note.vel * leadDuck,
            track.timbre.leadWave,
            track.timbre.leadCutoff,
            track.timbre.leadDetune,
            -0.08,
            leadDrive
          );
        }
      }
    }

    // 6. Crushing Industrial Drums & Thunderous Tom Fills
    const drums = track.drumStyle;
    const kickArr =
      moodKey === 'combat' ? drums.kickCombat : moodKey === 'alert' ? drums.kickAlert : drums.kickStealth;
    const snareArr =
      moodKey === 'combat' ? drums.snareCombat : moodKey === 'alert' ? drums.snareAlert : drums.snareStealth;
    const hatArr =
      moodKey === 'combat' ? drums.hatCombat : moodKey === 'alert' ? drums.hatAlert : drums.hatStealth;

    const isFillBar = !isIntro && ctx.isPhraseEnd && step >= 10;
    const fillHit = isFillBar ? drums.fillPattern.find((f) => f.step === step) : undefined;

    const kickVel = kickArr[step % 16] || 0;
    if (kickVel > 0 && (!isIntro || step === 0 || step === 8)) {
      const scDepth = moodKey === 'combat' ? 0.54 : moodKey === 'alert' ? 0.44 : 0.34;
      const kickVol = moodKey === 'combat' ? 0.58 : moodKey === 'alert' ? 0.52 : 0.46;
      this.dsp.triggerKick(when, kickVol * kickVel, scDepth);
    }

    if (fillHit) {
      this.dsp.triggerTom(when, fillHit.tom, 0.32);
    } else {
      const snareVel = snareArr[step % 16] || 0;
      if (snareVel > 0 && !isIntro && (!isBridge || moodKey !== 'stealth')) {
        const gatedAmt = moodKey === 'combat' ? 0.92 : moodKey === 'alert' ? 0.72 : 0.5;
        const snareVol = moodKey === 'combat' ? 0.46 : moodKey === 'alert' ? 0.4 : 0.36;
        this.dsp.triggerSnare(when, snareVol * snareVel, gatedAmt);
      }
    }

    const hatVel = hatArr[step % 16] || 0;
    if (hatVel > 0) {
      const open = step === 14 && moodKey !== 'stealth';
      const tensionBoost = moodKey === 'alert' ? 1 + this.tension * 0.25 : 1;
      this.dsp.triggerHat(when, 0.15 * hatVel * tensionBoost, open);
    }
  }
}
