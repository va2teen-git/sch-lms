import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASSETTE_TRACKS,
  getTrackById,
  getTrackForLevel,
  midiToHz,
  resolveBarContext,
} from '../src/lib/hotline-kumir/audio-tracks.ts';
import { HotlineAudioSynth, type SfxCue } from '../src/lib/hotline-kumir/audio-synth.ts';

function createMockAudioContext() {
  const events = {
    oscillators: 0,
    gains: 0,
    filters: 0,
    convolvers: 0,
    delays: 0,
    waveShapers: 0,
    compressors: 0,
    panners: 0,
    bufferSources: 0,
    badExpRamps: [] as number[],
    badFreqs: [] as number[],
  };

  const makeParam = (initial = 0, isFreq = false) => ({
    value: initial,
    setValueAtTime(v: number) {
      if (!Number.isFinite(v) || (isFreq && v <= 0)) events.badFreqs.push(v);
    },
    linearRampToValueAtTime(v: number) {
      if (!Number.isFinite(v)) events.badFreqs.push(v);
    },
    exponentialRampToValueAtTime(v: number) {
      if (!Number.isFinite(v) || v <= 0) events.badExpRamps.push(v);
      if (isFreq && v <= 0) events.badFreqs.push(v);
    },
    setTargetAtTime(v: number) {
      if (!Number.isFinite(v)) events.badFreqs.push(v);
    },
    cancelScheduledValues() {},
  });

  const makeNode = (extra: Record<string, unknown> = {}) => ({
    connect() {},
    disconnect() {},
    ...extra,
  });

  const ctx = {
    currentTime: 1.0,
    sampleRate: 44100,
    state: 'running' as AudioContextState,
    destination: makeNode(),
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
    createGain() {
      events.gains++;
      return makeNode({ gain: makeParam(1, false) });
    },
    createOscillator() {
      events.oscillators++;
      return makeNode({
        type: 'sine',
        frequency: makeParam(440, true),
        detune: makeParam(0, false),
        start() {},
        stop() {},
      });
    },
    createBiquadFilter() {
      events.filters++;
      return makeNode({
        type: 'lowpass',
        frequency: makeParam(1000, true),
        Q: makeParam(1, false),
      });
    },
    createConvolver() {
      events.convolvers++;
      return makeNode({ buffer: null });
    },
    createDelay() {
      events.delays++;
      return makeNode({ delayTime: makeParam(0.3, false) });
    },
    createWaveShaper() {
      events.waveShapers++;
      return makeNode({ curve: null, oversample: 'none' });
    },
    createDynamicsCompressor() {
      events.compressors++;
      return makeNode({
        threshold: makeParam(-14),
        knee: makeParam(18),
        ratio: makeParam(3.5),
        attack: makeParam(0.008),
        release: makeParam(0.18),
      });
    },
    createStereoPanner() {
      events.panners++;
      return makeNode({ pan: makeParam(0) });
    },
    createBuffer(channels: number, length: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        getChannelData: (ch: number) => data[ch] || data[0],
      };
    },
    createBufferSource() {
      events.bufferSources++;
      return makeNode({
        buffer: null,
        start() {},
        stop() {},
      });
    },
  };

  return { ctx: ctx as unknown as AudioContext, events };
}

test('audio-tracks: 6 distinct multi-section synthwave tracks with valid harmony & lore', () => {
  assert.equal(CASSETTE_TRACKS.length, 6);
  const ids = new Set<string>();
  const forbidden = /робот|куратор|гбр/i;

  for (const track of CASSETTE_TRACKS) {
    assert.ok(!ids.has(track.id), `Duplicate track id: ${track.id}`);
    ids.add(track.id);
    assert.ok(!forbidden.test(track.title), `Forbidden word in title: ${track.title}`);
    assert.ok(!forbidden.test(track.fullLabel), `Forbidden word in label: ${track.fullLabel}`);
    assert.ok(track.baseBpm >= 90 && track.baseBpm <= 140, `BPM out of range: ${track.baseBpm}`);
    assert.ok(track.totalBars >= 32, `Track ${track.id} too short: ${track.totalBars}`);

    const sumBars = track.sections.reduce((acc, s) => acc + s.bars, 0);
    assert.equal(sumBars, track.totalBars, `Section sum mismatch in ${track.id}`);

    for (const prog of track.progressions) {
      assert.ok(prog.length >= 4);
      for (const bar of prog) {
        assert.ok(bar.rootMidi >= 24 && bar.rootMidi <= 55);
        assert.ok(bar.padChord.length >= 3);
        assert.ok(bar.arpNotes.length >= 4);
      }
    }

    assert.equal(track.bassPatterns.stealth.length, 16);
    assert.equal(track.bassPatterns.alert.length, 16);
    assert.equal(track.bassPatterns.combat.length, 16);
    assert.equal(track.arpPatterns.stealth.length, 16);
    assert.equal(track.arpPatterns.alert.length, 16);
    assert.equal(track.arpPatterns.combat.length, 16);
    assert.ok(track.leadPhrases.chorus.length >= 8);
    assert.ok(track.leadPhrases.climax.length >= 8);
    assert.ok(track.leadPhrases.combatRiff.length >= 8);
  }

  assert.equal(Math.round(midiToHz(69)), 440);
  assert.equal(getTrackForLevel(1).id, 'neon-coupe');
  assert.equal(getTrackForLevel(5).id, 'red-syndicate');
  assert.equal(getTrackById('cassette-dawn').number, '06');
  assert.equal(resolveBarContext(CASSETTE_TRACKS[0], 0).section, 'INTRO');
  assert.equal(resolveBarContext(CASSETTE_TRACKS[0], 39).section, 'CLIMAX');
});

test('HotlineAudioSynth: DSP graph, all 6 tracks across moods, terminal muffle & SFX safety', (t) => {
  const { ctx, events } = createMockAudioContext();
  const synth = new HotlineAudioSynth(false, () => ctx);
  t.after(() => synth.dispose());
  synth.unlock();

  const initState = synth.getAudioState();
  assert.equal(initState.initialized, true);
  assert.equal(initState.trackCount, 6);
  assert.equal(initState.trackId, 'neon-coupe');
  assert.equal(events.convolvers, 2);
  assert.equal(events.delays, 2);
  assert.equal(events.compressors, 1);

  // Auto-follow level until manually pinned
  synth.syncLevelTrack(3);
  assert.equal(synth.getAudioState().trackId, 'velvet-wiretap');

  // Schedule full track coverage for all 6 cassettes across STEALTH, ALERT, COMBAT
  const moods: Array<'STEALTH' | 'ALERT' | 'COMBAT'> = ['STEALTH', 'ALERT', 'COMBAT'];
  for (let tIdx = 0; tIdx < CASSETTE_TRACKS.length; tIdx++) {
    synth.selectTrack(tIdx, false);
    const track = CASSETTE_TRACKS[tIdx];
    for (const mood of moods) {
      synth.setMood(mood);
      synth.setTension(mood === 'ALERT' ? 0.65 : mood === 'COMBAT' ? 1 : 0);
      for (let bar = 0; bar < track.totalBars; bar++) {
        for (let step = 0; step < 16; step++) {
          synth.scheduleStepForTest(bar, step, 2.0 + bar * 2 + step * 0.1);
        }
      }
    }
  }

  assert.ok(events.oscillators > 2000, 'Expected rich multi-voice oscillator synthesis');
  assert.ok(events.bufferSources > 100, 'Expected drum/noise synthesis');
  assert.deepEqual(events.badExpRamps, [], 'exponentialRampToValueAtTime must never receive <= 0');
  assert.deepEqual(events.badFreqs, [], 'Frequencies must always be finite and >= 20Hz');

  // Manual track pin blocks auto-sync
  const cycled = synth.nextTrack();
  assert.equal(cycled.id, 'neon-coupe');
  synth.syncLevelTrack(5);
  assert.equal(synth.getAudioState().trackId, 'neon-coupe');

  // Terminal muffle & tension
  synth.setTerminalMuffled(true);
  assert.equal(synth.getAudioState().terminalMuffled, true);
  synth.setTerminalMuffled(false);
  assert.equal(synth.getAudioState().terminalMuffled, false);

  // All 11 SFX cues
  const cues: SfxCue[] = [
    'step',
    'paint',
    'key',
    'terminal_ok',
    'door_breach',
    'strike',
    'dash',
    'alarm',
    'victory',
    'error',
    'cassette',
  ];
  for (const cue of cues) {
    synth.playSfx(cue);
    assert.equal(synth.getAudioState().lastSfx, cue);
  }

  synth.triggerTapeStop();
  synth.setMuted(true);
  assert.equal(synth.isMuted(), true);
  synth.dispose();
  assert.equal(synth.getAudioState().initialized, false);
});
