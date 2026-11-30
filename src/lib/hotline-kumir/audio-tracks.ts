export type CassetteTrackId =
  | 'neon-coupe'
  | 'hydrogen-pulse'
  | 'velvet-wiretap'
  | 'cryo-mainframe'
  | 'red-syndicate'
  | 'cassette-dawn';

export type TrackSectionKind = 'INTRO' | 'GROOVE' | 'CHORUS' | 'BRIDGE' | 'CLIMAX';

export type SynthMoodKey = 'stealth' | 'alert' | 'combat';

export interface TrackChordBar {
  rootMidi: number;
  padChord: number[];
  arpNotes: number[];
}

export interface TrackSectionSpec {
  kind: TrackSectionKind;
  bars: number;
  progressionIdx: number;
  energy: number;
}

export interface LeadNoteEvent {
  step: number;
  midi: number;
  durSteps: number;
  vel: number;
}

export interface TomFillHit {
  step: number;
  tom: 0 | 1 | 2;
}

export interface TrackTimbreSpec {
  bassCutoff: number;
  bassResonance: number;
  bassDrive: number;
  padCutoff: number;
  padDetune: number;
  arpFmRatio: number;
  arpFmIndex: number;
  arpCutoff: number;
  leadWave: OscillatorType;
  leadCutoff: number;
  leadDetune: number;
  delayFeedback: number;
}

export interface TrackDrumStyle {
  kickStealth: number[];
  kickAlert: number[];
  kickCombat: number[];
  snareStealth: number[];
  snareAlert: number[];
  snareCombat: number[];
  hatStealth: number[];
  hatAlert: number[];
  hatCombat: number[];
  fillPattern: TomFillHit[];
}

export interface CassetteTrack {
  id: CassetteTrackId;
  number: string;
  title: string;
  fullLabel: string;
  style: string;
  baseBpm: number;
  alertBpmMult: number;
  combatBpmMult: number;
  swing: number;
  totalBars: number;
  sections: TrackSectionSpec[];
  progressions: TrackChordBar[][];
  timbre: TrackTimbreSpec;
  bassPatterns: Record<SynthMoodKey, Array<number | null>>;
  arpPatterns: Record<SynthMoodKey, Array<number | null>>;
  leadPhrases: {
    chorus: LeadNoteEvent[];
    climax: LeadNoteEvent[];
    combatRiff: LeadNoteEvent[];
  };
  drumStyle: TrackDrumStyle;
}

export interface ResolvedBarContext {
  section: TrackSectionKind;
  sectionBar: number;
  sectionBars: number;
  energy: number;
  barChord: TrackChordBar;
  isSectionStart: boolean;
  isSectionEnd: boolean;
  isPhraseEnd: boolean;
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const DEFAULT_FILL: TomFillHit[] = [
  { step: 12, tom: 0 },
  { step: 13, tom: 1 },
  { step: 14, tom: 1 },
  { step: 15, tom: 2 },
];

const DOUBLE_FILL: TomFillHit[] = [
  { step: 10, tom: 0 },
  { step: 12, tom: 0 },
  { step: 13, tom: 1 },
  { step: 14, tom: 2 },
  { step: 15, tom: 2 },
];

export const CASSETTE_TRACKS: CassetteTrack[] = [
  // =========================================================================
  // 01. НЕОНОВОЕ КУПЕ — 104 BPM, A minor (Kavinsky / Outrun Night Drive)
  // =========================================================================
  {
    id: 'neon-coupe',
    number: '01',
    title: 'НЕОНОВОЕ КУПЕ',
    fullLabel: '01 · НЕОНОВОЕ КУПЕ',
    style: 'Outrun / Night Drive',
    baseBpm: 104,
    alertBpmMult: 1.07,
    combatBpmMult: 1.13,
    swing: 0.02,
    totalBars: 40,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.45 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.7 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.9 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.75 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.65 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 1.0 },
    ],
    progressions: [
      // Am7 -> Fmaj7 -> Cmaj7 -> G6
      [
        { rootMidi: 33, padChord: [57, 60, 64, 67], arpNotes: [69, 72, 76, 79] },
        { rootMidi: 29, padChord: [53, 57, 60, 64], arpNotes: [65, 69, 72, 76] },
        { rootMidi: 36, padChord: [60, 64, 67, 71], arpNotes: [72, 76, 79, 83] },
        { rootMidi: 31, padChord: [55, 59, 62, 64], arpNotes: [67, 71, 74, 79] },
      ],
      // Dm7 -> Fmaj7 -> Am7 -> E7
      [
        { rootMidi: 38, padChord: [62, 65, 69, 72], arpNotes: [74, 77, 81, 84] },
        { rootMidi: 29, padChord: [53, 57, 60, 64], arpNotes: [65, 69, 72, 76] },
        { rootMidi: 33, padChord: [57, 60, 64, 67], arpNotes: [69, 72, 76, 79] },
        { rootMidi: 28, padChord: [52, 56, 59, 62], arpNotes: [64, 68, 71, 76] },
      ],
    ],
    timbre: {
      bassCutoff: 520,
      bassResonance: 4.5,
      bassDrive: 0.25,
      padCutoff: 1450,
      padDetune: 11,
      arpFmRatio: 2,
      arpFmIndex: 1.9,
      arpCutoff: 3200,
      leadWave: 'sawtooth',
      leadCutoff: 3400,
      leadDetune: 9,
      delayFeedback: 0.3,
    },
    bassPatterns: {
      stealth: [0, null, 0, null, 12, null, 0, null, 0, null, 7, null, 0, null, 12, null],
      alert: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 7, 0, 0, 12, 10, 7],
      combat: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 7, 10, 12, 7],
    },
    arpPatterns: {
      stealth: [0, null, 1, null, 2, null, 3, null, 2, null, 1, null, 0, null, 3, null],
      alert: [0, 1, 2, 3, 2, 1, 0, 2, 0, 1, 2, 3, 2, 3, 1, 2],
      combat: [0, 2, 3, 1, 0, 3, 2, 1, 3, 2, 1, 0, 2, 3, 1, 3],
    },
    leadPhrases: {
      chorus: [
        // Bar 0 (Am7)
        { step: 0, midi: 76, durSteps: 6, vel: 0.85 },
        { step: 6, midi: 79, durSteps: 4, vel: 0.88 },
        { step: 10, midi: 81, durSteps: 6, vel: 0.92 },
        // Bar 1 (Fmaj7)
        { step: 16, midi: 79, durSteps: 4, vel: 0.84 },
        { step: 20, midi: 76, durSteps: 6, vel: 0.82 },
        { step: 26, midi: 74, durSteps: 6, vel: 0.78 },
        // Bar 2 (Cmaj7)
        { step: 32, midi: 72, durSteps: 6, vel: 0.84 },
        { step: 38, midi: 74, durSteps: 4, vel: 0.86 },
        { step: 42, midi: 76, durSteps: 6, vel: 0.9 },
        // Bar 3 (G6)
        { step: 48, midi: 74, durSteps: 8, vel: 0.85 },
        { step: 58, midi: 79, durSteps: 6, vel: 0.88 },
      ],
      climax: [
        // Bar 0 (Dm7)
        { step: 0, midi: 81, durSteps: 6, vel: 0.9 },
        { step: 6, midi: 84, durSteps: 4, vel: 0.94 },
        { step: 10, midi: 86, durSteps: 6, vel: 0.96 },
        // Bar 1 (Fmaj7)
        { step: 16, midi: 84, durSteps: 4, vel: 0.9 },
        { step: 20, midi: 81, durSteps: 6, vel: 0.88 },
        { step: 26, midi: 79, durSteps: 6, vel: 0.84 },
        // Bar 2 (Am7)
        { step: 32, midi: 76, durSteps: 4, vel: 0.88 },
        { step: 36, midi: 79, durSteps: 4, vel: 0.9 },
        { step: 40, midi: 81, durSteps: 8, vel: 0.94 },
        // Bar 3 (E7)
        { step: 48, midi: 80, durSteps: 8, vel: 0.92 },
        { step: 56, midi: 76, durSteps: 8, vel: 0.86 },
      ],
      combatRiff: [
        { step: 0, midi: 69, durSteps: 2, vel: 0.88 },
        { step: 3, midi: 72, durSteps: 2, vel: 0.84 },
        { step: 6, midi: 76, durSteps: 2, vel: 0.9 },
        { step: 8, midi: 79, durSteps: 4, vel: 0.94 },
        { step: 12, midi: 76, durSteps: 2, vel: 0.86 },
        { step: 14, midi: 74, durSteps: 2, vel: 0.82 },
        { step: 16, midi: 72, durSteps: 2, vel: 0.88 },
        { step: 19, midi: 74, durSteps: 2, vel: 0.86 },
        { step: 22, midi: 76, durSteps: 4, vel: 0.92 },
        { step: 26, midi: 79, durSteps: 3, vel: 0.95 },
        { step: 29, midi: 76, durSteps: 3, vel: 0.88 },
      ],
    },
    drumStyle: {
      kickStealth: [0.85, 0, 0, 0, 0.72, 0, 0, 0, 0.85, 0, 0, 0, 0.72, 0, 0, 0],
      kickAlert: [0.95, 0, 0, 0, 0.88, 0, 0, 0, 0.95, 0, 0, 0, 0.88, 0, 0.45, 0],
      kickCombat: [1.0, 0, 0, 0, 0.95, 0, 0, 0, 1.0, 0, 0, 0, 0.95, 0, 0.55, 0],
      snareStealth: [0, 0, 0, 0, 0.65, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0.35],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.25, 0, 0, 0, 0, 1.0, 0, 0.3, 0.4],
      hatStealth: [0, 0, 0.4, 0, 0, 0, 0.45, 0, 0, 0, 0.4, 0, 0, 0, 0.45, 0],
      hatAlert: [0.45, 0.2, 0.65, 0.2, 0.45, 0.2, 0.65, 0.25, 0.45, 0.2, 0.65, 0.2, 0.45, 0.2, 0.75, 0.35],
      hatCombat: [0.6, 0.35, 0.8, 0.35, 0.6, 0.35, 0.8, 0.4, 0.6, 0.35, 0.8, 0.35, 0.6, 0.35, 0.85, 0.45],
      fillPattern: DEFAULT_FILL,
    },
  },

  // =========================================================================
  // 02. СИГНАЛ СТАРШЕГО — 118 BPM, F# minor (M|O|O|N / Acid Hypnotic Pulse)
  // =========================================================================
  {
    id: 'hydrogen-pulse',
    number: '02',
    title: 'СИГНАЛ СТАРШЕГО',
    fullLabel: '02 · СИГНАЛ СТАРШЕГО',
    style: 'Hypnotic Acid Synth',
    baseBpm: 118,
    alertBpmMult: 1.06,
    combatBpmMult: 1.12,
    swing: 0.01,
    totalBars: 40,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.5 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.75 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.92 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.68 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 1, energy: 0.8 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 1.0 },
    ],
    progressions: [
      // F#m -> F#m -> Dmaj7 -> C#7sus4
      [
        { rootMidi: 30, padChord: [54, 57, 61, 64], arpNotes: [66, 69, 73, 78] },
        { rootMidi: 30, padChord: [54, 57, 61, 66], arpNotes: [66, 73, 76, 78] },
        { rootMidi: 38, padChord: [62, 66, 69, 73], arpNotes: [74, 78, 81, 85] },
        { rootMidi: 37, padChord: [61, 66, 68, 71], arpNotes: [73, 76, 78, 83] },
      ],
      // F#m -> A -> Bm7 -> C#7
      [
        { rootMidi: 30, padChord: [54, 57, 61, 64], arpNotes: [66, 69, 73, 78] },
        { rootMidi: 33, padChord: [57, 61, 64, 69], arpNotes: [69, 73, 76, 81] },
        { rootMidi: 35, padChord: [59, 62, 66, 69], arpNotes: [71, 74, 78, 81] },
        { rootMidi: 37, padChord: [61, 65, 68, 71], arpNotes: [73, 77, 80, 83] },
      ],
    ],
    timbre: {
      bassCutoff: 580,
      bassResonance: 6.2,
      bassDrive: 0.35,
      padCutoff: 1300,
      padDetune: 9,
      arpFmRatio: 3,
      arpFmIndex: 2.6,
      arpCutoff: 3900,
      leadWave: 'square',
      leadCutoff: 3000,
      leadDetune: 7,
      delayFeedback: 0.34,
    },
    bassPatterns: {
      stealth: [0, null, 0, null, null, 0, 12, null, 0, null, 0, null, 7, null, 12, null],
      alert: [0, 0, 12, null, 0, 0, 12, 0, 0, 0, 7, null, 0, 12, 0, 10],
      combat: [0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12, 0, 10, 12, 7],
    },
    arpPatterns: {
      stealth: [0, 1, 2, 1, 3, 2, 1, 0, 0, 1, 2, 3, 2, 1, 3, 2],
      alert: [0, 1, 2, 3, 0, 2, 3, 1, 0, 1, 2, 3, 3, 2, 1, 0],
      combat: [0, 3, 2, 1, 3, 0, 2, 3, 1, 3, 2, 0, 3, 2, 1, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 78, durSteps: 4, vel: 0.85 },
        { step: 4, midi: 76, durSteps: 4, vel: 0.82 },
        { step: 8, midi: 73, durSteps: 8, vel: 0.88 },
        { step: 16, midi: 78, durSteps: 4, vel: 0.86 },
        { step: 20, midi: 81, durSteps: 4, vel: 0.9 },
        { step: 24, midi: 80, durSteps: 8, vel: 0.86 },
        { step: 32, midi: 74, durSteps: 6, vel: 0.88 },
        { step: 38, midi: 78, durSteps: 4, vel: 0.9 },
        { step: 42, midi: 81, durSteps: 6, vel: 0.94 },
        { step: 48, midi: 80, durSteps: 8, vel: 0.9 },
        { step: 56, midi: 76, durSteps: 8, vel: 0.84 },
      ],
      climax: [
        { step: 0, midi: 81, durSteps: 4, vel: 0.92 },
        { step: 4, midi: 85, durSteps: 4, vel: 0.94 },
        { step: 8, midi: 83, durSteps: 8, vel: 0.9 },
        { step: 16, midi: 81, durSteps: 4, vel: 0.88 },
        { step: 20, midi: 80, durSteps: 4, vel: 0.86 },
        { step: 24, midi: 78, durSteps: 8, vel: 0.9 },
        { step: 32, midi: 74, durSteps: 4, vel: 0.88 },
        { step: 36, midi: 78, durSteps: 4, vel: 0.9 },
        { step: 40, midi: 83, durSteps: 8, vel: 0.95 },
        { step: 48, midi: 85, durSteps: 8, vel: 0.96 },
        { step: 56, midi: 80, durSteps: 8, vel: 0.88 },
      ],
      combatRiff: [
        { step: 0, midi: 66, durSteps: 2, vel: 0.9 },
        { step: 2, midi: 69, durSteps: 2, vel: 0.86 },
        { step: 4, midi: 73, durSteps: 4, vel: 0.92 },
        { step: 8, midi: 78, durSteps: 4, vel: 0.95 },
        { step: 12, midi: 76, durSteps: 4, vel: 0.88 },
        { step: 16, midi: 74, durSteps: 2, vel: 0.9 },
        { step: 18, midi: 73, durSteps: 2, vel: 0.86 },
        { step: 20, midi: 71, durSteps: 4, vel: 0.9 },
        { step: 24, midi: 73, durSteps: 4, vel: 0.92 },
        { step: 28, midi: 77, durSteps: 4, vel: 0.95 },
      ],
    },
    drumStyle: {
      kickStealth: [0.85, 0, 0, 0, 0.8, 0, 0, 0, 0.85, 0, 0, 0, 0.8, 0, 0, 0],
      kickAlert: [0.95, 0, 0, 0, 0.9, 0, 0, 0, 0.95, 0, 0, 0, 0.9, 0, 0.5, 0],
      kickCombat: [1.0, 0, 0, 0.3, 0.96, 0, 0, 0, 1.0, 0, 0, 0.3, 0.96, 0, 0.6, 0],
      snareStealth: [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.92, 0, 0, 0, 0, 0, 0, 0, 0.92, 0, 0, 0.35],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.3, 0, 0, 0, 0, 1.0, 0, 0.35, 0.4],
      hatStealth: [0.25, 0, 0.55, 0, 0.25, 0, 0.55, 0, 0.25, 0, 0.55, 0, 0.25, 0, 0.55, 0],
      hatAlert: [0.45, 0.25, 0.7, 0.25, 0.45, 0.25, 0.7, 0.3, 0.45, 0.25, 0.7, 0.25, 0.45, 0.25, 0.8, 0.35],
      hatCombat: [0.6, 0.4, 0.85, 0.4, 0.6, 0.4, 0.85, 0.45, 0.6, 0.4, 0.85, 0.4, 0.6, 0.4, 0.9, 0.5],
      fillPattern: DEFAULT_FILL,
    },
  },

  // =========================================================================
  // 03. БАРХАТНЫЙ ПЕРЕХВАТ — 96 BPM, D minor (Neo-Noir Vapor Synth)
  // =========================================================================
  {
    id: 'velvet-wiretap',
    number: '03',
    title: 'БАРХАТНЫЙ ПЕРЕХВАТ',
    fullLabel: '03 · БАРХАТНЫЙ ПЕРЕХВАТ',
    style: 'Neo-Noir / Vapor Synth',
    baseBpm: 96,
    alertBpmMult: 1.08,
    combatBpmMult: 1.15,
    swing: 0.04,
    totalBars: 32,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.42 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.68 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.88 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.62 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 0.96 },
    ],
    progressions: [
      // Dm9 -> Bbmaj7 -> Gm7 -> A7sus4
      [
        { rootMidi: 38, padChord: [62, 65, 69, 76], arpNotes: [74, 77, 81, 88] },
        { rootMidi: 34, padChord: [58, 62, 65, 69], arpNotes: [70, 74, 77, 81] },
        { rootMidi: 31, padChord: [55, 58, 62, 65], arpNotes: [67, 70, 74, 77] },
        { rootMidi: 33, padChord: [57, 62, 64, 67], arpNotes: [69, 74, 76, 79] },
      ],
      // Bbmaj7 -> Am7 -> Gm9 -> A7
      [
        { rootMidi: 34, padChord: [58, 62, 65, 69], arpNotes: [70, 74, 77, 81] },
        { rootMidi: 33, padChord: [57, 60, 64, 67], arpNotes: [69, 72, 76, 79] },
        { rootMidi: 31, padChord: [55, 58, 62, 69], arpNotes: [67, 70, 74, 81] },
        { rootMidi: 33, padChord: [57, 61, 64, 67], arpNotes: [69, 73, 76, 79] },
      ],
    ],
    timbre: {
      bassCutoff: 440,
      bassResonance: 3.8,
      bassDrive: 0.18,
      padCutoff: 1200,
      padDetune: 14,
      arpFmRatio: 1.5,
      arpFmIndex: 1.5,
      arpCutoff: 2500,
      leadWave: 'triangle',
      leadCutoff: 2800,
      leadDetune: 11,
      delayFeedback: 0.36,
    },
    bassPatterns: {
      stealth: [0, null, null, 0, null, null, 7, null, 0, null, null, 12, null, 10, null, null],
      alert: [0, null, 0, 12, null, 0, 7, null, 0, null, 0, 12, 0, 10, 7, null],
      combat: [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 7, 0, 10, 12, 7],
    },
    arpPatterns: {
      stealth: [0, null, null, 1, null, null, 2, null, 3, null, null, 2, null, 1, null, null],
      alert: [0, null, 1, 2, null, 3, 2, 1, 0, null, 1, 2, 3, 2, 1, 3],
      combat: [0, 1, 2, 3, 2, 1, 3, 2, 0, 1, 2, 3, 3, 2, 1, 2],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 81, durSteps: 8, vel: 0.84 },
        { step: 8, midi: 79, durSteps: 4, vel: 0.8 },
        { step: 12, midi: 77, durSteps: 4, vel: 0.78 },
        { step: 16, midi: 74, durSteps: 10, vel: 0.86 },
        { step: 26, midi: 77, durSteps: 6, vel: 0.82 },
        { step: 32, midi: 79, durSteps: 8, vel: 0.88 },
        { step: 40, midi: 77, durSteps: 4, vel: 0.82 },
        { step: 44, midi: 74, durSteps: 4, vel: 0.8 },
        { step: 48, midi: 76, durSteps: 12, vel: 0.86 },
      ],
      climax: [
        { step: 0, midi: 86, durSteps: 6, vel: 0.9 },
        { step: 6, midi: 84, durSteps: 4, vel: 0.88 },
        { step: 10, midi: 81, durSteps: 6, vel: 0.86 },
        { step: 16, midi: 84, durSteps: 6, vel: 0.88 },
        { step: 22, midi: 81, durSteps: 4, vel: 0.84 },
        { step: 26, midi: 79, durSteps: 6, vel: 0.84 },
        { step: 32, midi: 77, durSteps: 6, vel: 0.86 },
        { step: 38, midi: 79, durSteps: 4, vel: 0.88 },
        { step: 42, midi: 81, durSteps: 6, vel: 0.92 },
        { step: 48, midi: 85, durSteps: 10, vel: 0.94 },
        { step: 58, midi: 81, durSteps: 6, vel: 0.84 },
      ],
      combatRiff: [
        { step: 0, midi: 74, durSteps: 3, vel: 0.88 },
        { step: 3, midi: 77, durSteps: 3, vel: 0.86 },
        { step: 6, midi: 81, durSteps: 4, vel: 0.92 },
        { step: 10, midi: 79, durSteps: 2, vel: 0.84 },
        { step: 12, midi: 77, durSteps: 4, vel: 0.86 },
        { step: 16, midi: 70, durSteps: 3, vel: 0.88 },
        { step: 19, midi: 74, durSteps: 3, vel: 0.86 },
        { step: 22, midi: 77, durSteps: 4, vel: 0.92 },
        { step: 26, midi: 76, durSteps: 6, vel: 0.9 },
      ],
    },
    drumStyle: {
      kickStealth: [0.82, 0, 0, 0, 0, 0, 0.55, 0, 0.78, 0, 0, 0, 0, 0, 0.45, 0],
      kickAlert: [0.92, 0, 0, 0, 0.78, 0, 0.5, 0, 0.92, 0, 0.4, 0, 0.8, 0, 0.5, 0],
      kickCombat: [1.0, 0, 0, 0, 0.92, 0, 0, 0, 1.0, 0, 0.45, 0, 0.94, 0, 0.55, 0],
      snareStealth: [0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0.62, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.88, 0, 0, 0.25, 0, 0, 0, 0, 0.88, 0, 0, 0.3],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.3, 0, 0, 0, 0, 1.0, 0, 0.3, 0.35],
      hatStealth: [0.3, 0, 0.45, 0, 0.3, 0, 0.45, 0, 0.3, 0, 0.45, 0, 0.3, 0, 0.55, 0],
      hatAlert: [0.45, 0.2, 0.65, 0.25, 0.45, 0.2, 0.65, 0.25, 0.45, 0.2, 0.65, 0.25, 0.45, 0.25, 0.75, 0.3],
      hatCombat: [0.55, 0.35, 0.8, 0.35, 0.55, 0.35, 0.8, 0.4, 0.55, 0.35, 0.8, 0.35, 0.55, 0.35, 0.85, 0.45],
      fillPattern: DEFAULT_FILL,
    },
  },

  // =========================================================================
  // 04. КРИО-МЕЙНФРЕЙМ — 122 BPM, E minor (Perturbator / Cold Cyber Outrun)
  // =========================================================================
  {
    id: 'cryo-mainframe',
    number: '04',
    title: 'КРИО-МЕЙНФРЕЙМ',
    fullLabel: '04 · КРИО-МЕЙНФРЕЙМ',
    style: 'Cold Cyber Outrun',
    baseBpm: 122,
    alertBpmMult: 1.06,
    combatBpmMult: 1.12,
    swing: 0.0,
    totalBars: 44,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.5 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.76 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.94 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 1, energy: 0.8 },
      { kind: 'BRIDGE', bars: 8, progressionIdx: 1, energy: 0.72 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 0, energy: 1.0 },
    ],
    progressions: [
      // Em -> C -> Am7 -> B7
      [
        { rootMidi: 28, padChord: [52, 55, 59, 64], arpNotes: [64, 67, 71, 76] },
        { rootMidi: 36, padChord: [60, 64, 67, 72], arpNotes: [72, 76, 79, 84] },
        { rootMidi: 33, padChord: [57, 60, 64, 67], arpNotes: [69, 72, 76, 79] },
        { rootMidi: 35, padChord: [59, 63, 66, 69], arpNotes: [71, 75, 78, 83] },
      ],
      // Em -> G -> D -> C
      [
        { rootMidi: 28, padChord: [52, 55, 59, 64], arpNotes: [64, 67, 71, 76] },
        { rootMidi: 31, padChord: [55, 59, 62, 67], arpNotes: [67, 71, 74, 79] },
        { rootMidi: 38, padChord: [62, 66, 69, 74], arpNotes: [74, 78, 81, 86] },
        { rootMidi: 36, padChord: [60, 64, 67, 71], arpNotes: [72, 76, 79, 83] },
      ],
    ],
    timbre: {
      bassCutoff: 640,
      bassResonance: 5.5,
      bassDrive: 0.42,
      padCutoff: 1650,
      padDetune: 12,
      arpFmRatio: 2.5,
      arpFmIndex: 2.4,
      arpCutoff: 4100,
      leadWave: 'sawtooth',
      leadCutoff: 3800,
      leadDetune: 10,
      delayFeedback: 0.3,
    },
    bassPatterns: {
      stealth: [0, null, 0, 12, 0, null, 0, 12, 0, null, 0, 7, 0, null, 12, null],
      alert: [0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 0, 7, 0, 12, 10, 7],
      combat: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 7, 10, 12, 7],
    },
    arpPatterns: {
      stealth: [0, null, 1, 2, null, 3, 2, null, 0, null, 2, 3, null, 1, 2, null],
      alert: [0, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 0, 2, 3, 2, 1],
      combat: [0, 2, 3, 1, 0, 2, 3, 1, 3, 2, 1, 0, 3, 1, 2, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 76, durSteps: 6, vel: 0.88 },
        { step: 6, midi: 79, durSteps: 4, vel: 0.9 },
        { step: 10, midi: 83, durSteps: 6, vel: 0.94 },
        { step: 16, midi: 84, durSteps: 6, vel: 0.92 },
        { step: 22, midi: 79, durSteps: 4, vel: 0.88 },
        { step: 26, midi: 76, durSteps: 6, vel: 0.84 },
        { step: 32, midi: 72, durSteps: 4, vel: 0.86 },
        { step: 36, midi: 76, durSteps: 4, vel: 0.88 },
        { step: 40, midi: 81, durSteps: 8, vel: 0.94 },
        { step: 48, midi: 79, durSteps: 6, vel: 0.9 },
        { step: 54, midi: 78, durSteps: 10, vel: 0.92 },
      ],
      climax: [
        { step: 0, midi: 83, durSteps: 4, vel: 0.94 },
        { step: 4, midi: 84, durSteps: 4, vel: 0.94 },
        { step: 8, midi: 88, durSteps: 8, vel: 0.98 },
        { step: 16, midi: 86, durSteps: 4, vel: 0.92 },
        { step: 20, midi: 84, durSteps: 4, vel: 0.9 },
        { step: 24, midi: 83, durSteps: 8, vel: 0.92 },
        { step: 32, midi: 81, durSteps: 4, vel: 0.9 },
        { step: 36, midi: 83, durSteps: 4, vel: 0.92 },
        { step: 40, midi: 84, durSteps: 8, vel: 0.95 },
        { step: 48, midi: 83, durSteps: 6, vel: 0.94 },
        { step: 54, midi: 78, durSteps: 10, vel: 0.92 },
      ],
      combatRiff: [
        { step: 0, midi: 64, durSteps: 2, vel: 0.92 },
        { step: 2, midi: 67, durSteps: 2, vel: 0.88 },
        { step: 4, midi: 71, durSteps: 2, vel: 0.92 },
        { step: 6, midi: 76, durSteps: 2, vel: 0.96 },
        { step: 8, midi: 74, durSteps: 4, vel: 0.9 },
        { step: 12, midi: 71, durSteps: 4, vel: 0.88 },
        { step: 16, midi: 72, durSteps: 2, vel: 0.9 },
        { step: 18, midi: 74, durSteps: 2, vel: 0.88 },
        { step: 20, midi: 76, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 75, durSteps: 4, vel: 0.92 },
        { step: 28, midi: 71, durSteps: 4, vel: 0.88 },
      ],
    },
    drumStyle: {
      kickStealth: [0.85, 0, 0, 0, 0.78, 0, 0, 0, 0.85, 0, 0, 0, 0.78, 0, 0, 0],
      kickAlert: [0.96, 0, 0, 0, 0.92, 0, 0, 0, 0.96, 0, 0, 0, 0.92, 0, 0.55, 0],
      kickCombat: [1.0, 0, 0, 0, 0.98, 0, 0, 0, 1.0, 0, 0, 0, 0.98, 0, 0.65, 0],
      snareStealth: [0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.72, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.94, 0, 0, 0, 0, 0, 0, 0, 0.94, 0, 0, 0.4],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0, 0, 0, 1.0, 0, 0.35, 0.45],
      hatStealth: [0.3, 0, 0.5, 0, 0.3, 0, 0.5, 0, 0.3, 0, 0.5, 0, 0.3, 0, 0.5, 0],
      hatAlert: [0.5, 0.25, 0.75, 0.25, 0.5, 0.25, 0.75, 0.3, 0.5, 0.25, 0.75, 0.25, 0.5, 0.25, 0.85, 0.35],
      hatCombat: [0.65, 0.4, 0.9, 0.4, 0.65, 0.4, 0.9, 0.45, 0.65, 0.4, 0.9, 0.4, 0.65, 0.4, 0.95, 0.5],
      fillPattern: DOUBLE_FILL,
    },
  },

  // =========================================================================
  // 05. КРАСНАЯ ЛИНИЯ — 130 BPM, C minor / Phrygian (Carpenter Brut / Darksynth)
  // =========================================================================
  {
    id: 'red-syndicate',
    number: '05',
    title: 'КРАСНАЯ ЛИНИЯ',
    fullLabel: '05 · КРАСНАЯ ЛИНИЯ',
    style: 'Darksynth Boss / Industrial',
    baseBpm: 130,
    alertBpmMult: 1.05,
    combatBpmMult: 1.1,
    swing: 0.0,
    totalBars: 48,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.58 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.84 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.96 },
      { kind: 'BRIDGE', bars: 8, progressionIdx: 1, energy: 0.78 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 1, energy: 0.88 },
      { kind: 'CLIMAX', bars: 12, progressionIdx: 0, energy: 1.0 },
    ],
    progressions: [
      // Cm -> Ab -> Fm -> G7
      [
        { rootMidi: 36, padChord: [60, 63, 67, 72], arpNotes: [72, 75, 79, 84] },
        { rootMidi: 32, padChord: [56, 60, 63, 68], arpNotes: [68, 72, 75, 80] },
        { rootMidi: 29, padChord: [53, 56, 60, 65], arpNotes: [65, 68, 72, 77] },
        { rootMidi: 31, padChord: [55, 59, 62, 65], arpNotes: [67, 71, 74, 79] },
      ],
      // Cm -> Db -> Bbm -> G7
      [
        { rootMidi: 36, padChord: [60, 63, 67, 72], arpNotes: [72, 75, 79, 84] },
        { rootMidi: 37, padChord: [61, 65, 68, 73], arpNotes: [73, 77, 80, 85] },
        { rootMidi: 34, padChord: [58, 61, 65, 70], arpNotes: [70, 73, 77, 82] },
        { rootMidi: 31, padChord: [55, 59, 62, 65], arpNotes: [67, 71, 74, 79] },
      ],
    ],
    timbre: {
      bassCutoff: 760,
      bassResonance: 6.8,
      bassDrive: 0.68,
      padCutoff: 1850,
      padDetune: 15,
      arpFmRatio: 3.5,
      arpFmIndex: 3.0,
      arpCutoff: 4500,
      leadWave: 'sawtooth',
      leadCutoff: 4200,
      leadDetune: 13,
      delayFeedback: 0.28,
    },
    bassPatterns: {
      stealth: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 7, 0, 0, 12, 0, 7],
      alert: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 7, 10, 12, 13],
      combat: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 7, 12, 13, 12, 10, 7],
    },
    arpPatterns: {
      stealth: [0, 1, 2, 1, 3, 2, 1, 0, 0, 2, 3, 2, 1, 2, 3, 1],
      alert: [0, 2, 3, 1, 0, 2, 3, 1, 3, 2, 1, 0, 2, 3, 1, 3],
      combat: [0, 3, 2, 3, 1, 3, 2, 0, 3, 2, 1, 3, 0, 2, 3, 1],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 72, durSteps: 4, vel: 0.92 },
        { step: 4, midi: 75, durSteps: 4, vel: 0.94 },
        { step: 8, midi: 79, durSteps: 6, vel: 0.98 },
        { step: 14, midi: 80, durSteps: 2, vel: 0.9 },
        { step: 16, midi: 79, durSteps: 4, vel: 0.92 },
        { step: 20, midi: 75, durSteps: 4, vel: 0.9 },
        { step: 24, midi: 73, durSteps: 8, vel: 0.92 },
        { step: 32, midi: 72, durSteps: 4, vel: 0.9 },
        { step: 36, midi: 77, durSteps: 4, vel: 0.92 },
        { step: 40, midi: 80, durSteps: 8, vel: 0.96 },
        { step: 48, midi: 79, durSteps: 8, vel: 0.95 },
        { step: 56, midi: 74, durSteps: 8, vel: 0.92 },
      ],
      climax: [
        { step: 0, midi: 84, durSteps: 4, vel: 0.98 },
        { step: 4, midi: 87, durSteps: 4, vel: 0.98 },
        { step: 8, midi: 91, durSteps: 6, vel: 1.0 },
        { step: 14, midi: 92, durSteps: 2, vel: 0.94 },
        { step: 16, midi: 91, durSteps: 4, vel: 0.96 },
        { step: 20, midi: 87, durSteps: 4, vel: 0.92 },
        { step: 24, midi: 85, durSteps: 8, vel: 0.94 },
        { step: 32, midi: 84, durSteps: 4, vel: 0.94 },
        { step: 36, midi: 89, durSteps: 4, vel: 0.96 },
        { step: 40, midi: 92, durSteps: 8, vel: 0.98 },
        { step: 48, midi: 91, durSteps: 6, vel: 0.98 },
        { step: 54, midi: 86, durSteps: 10, vel: 0.96 },
      ],
      combatRiff: [
        { step: 0, midi: 60, durSteps: 2, vel: 0.95 },
        { step: 2, midi: 63, durSteps: 2, vel: 0.92 },
        { step: 4, midi: 67, durSteps: 2, vel: 0.95 },
        { step: 6, midi: 68, durSteps: 2, vel: 0.96 },
        { step: 8, midi: 67, durSteps: 4, vel: 0.94 },
        { step: 12, midi: 63, durSteps: 4, vel: 0.9 },
        { step: 16, midi: 61, durSteps: 2, vel: 0.92 },
        { step: 18, midi: 63, durSteps: 2, vel: 0.9 },
        { step: 20, midi: 65, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 67, durSteps: 4, vel: 0.96 },
        { step: 28, midi: 71, durSteps: 4, vel: 0.98 },
      ],
    },
    drumStyle: {
      kickStealth: [0.9, 0, 0, 0, 0.85, 0, 0, 0, 0.9, 0, 0, 0, 0.85, 0, 0.45, 0],
      kickAlert: [1.0, 0, 0, 0, 0.95, 0, 0, 0, 1.0, 0, 0, 0, 0.95, 0, 0.6, 0],
      kickCombat: [1.0, 0, 0, 0.35, 1.0, 0, 0, 0, 1.0, 0, 0, 0.35, 1.0, 0, 0.7, 0.35],
      snareStealth: [0, 0, 0, 0, 0.78, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.96, 0, 0, 0.25, 0, 0, 0, 0, 0.96, 0, 0, 0.4],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.4, 0, 0, 0, 0, 1.0, 0, 0.4, 0.5],
      hatStealth: [0.4, 0, 0.6, 0, 0.4, 0, 0.6, 0, 0.4, 0, 0.6, 0, 0.4, 0, 0.6, 0],
      hatAlert: [0.55, 0.3, 0.8, 0.3, 0.55, 0.3, 0.8, 0.35, 0.55, 0.3, 0.8, 0.3, 0.55, 0.3, 0.88, 0.4],
      hatCombat: [0.7, 0.45, 0.95, 0.45, 0.7, 0.45, 0.95, 0.5, 0.7, 0.45, 0.95, 0.45, 0.7, 0.45, 1.0, 0.55],
      fillPattern: DOUBLE_FILL,
    },
  },

  // =========================================================================
  // 06. РАССВЕТ НА ТРАССЕ — 100 BPM, G minor (Dreamwave Bonus Cassette)
  // =========================================================================
  {
    id: 'cassette-dawn',
    number: '06',
    title: 'РАССВЕТ НА ТРАССЕ',
    fullLabel: '06 · РАССВЕТ НА ТРАССЕ',
    style: 'Dreamwave / Horizon',
    baseBpm: 100,
    alertBpmMult: 1.07,
    combatBpmMult: 1.14,
    swing: 0.02,
    totalBars: 36,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.45 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.7 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.92 },
      { kind: 'BRIDGE', bars: 8, progressionIdx: 1, energy: 0.72 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 0.98 },
    ],
    progressions: [
      // Gm9 -> Ebmaj7 -> Cm7 -> D7sus4
      [
        { rootMidi: 31, padChord: [55, 58, 62, 69], arpNotes: [67, 70, 74, 81] },
        { rootMidi: 27, padChord: [51, 55, 58, 62], arpNotes: [63, 67, 70, 74] },
        { rootMidi: 36, padChord: [60, 63, 67, 70], arpNotes: [72, 75, 79, 82] },
        { rootMidi: 38, padChord: [62, 67, 69, 72], arpNotes: [74, 79, 81, 84] },
      ],
      // Ebmaj7 -> F -> Gm -> D7
      [
        { rootMidi: 27, padChord: [51, 55, 58, 62], arpNotes: [63, 67, 70, 74] },
        { rootMidi: 29, padChord: [53, 57, 60, 65], arpNotes: [65, 69, 72, 77] },
        { rootMidi: 31, padChord: [55, 58, 62, 67], arpNotes: [67, 70, 74, 79] },
        { rootMidi: 38, padChord: [62, 66, 69, 72], arpNotes: [74, 78, 81, 84] },
      ],
    ],
    timbre: {
      bassCutoff: 500,
      bassResonance: 4.2,
      bassDrive: 0.22,
      padCutoff: 1550,
      padDetune: 13,
      arpFmRatio: 2,
      arpFmIndex: 1.7,
      arpCutoff: 3400,
      leadWave: 'sawtooth',
      leadCutoff: 3200,
      leadDetune: 10,
      delayFeedback: 0.35,
    },
    bassPatterns: {
      stealth: [0, null, 0, null, 12, null, 0, null, 0, null, 7, null, 0, null, 12, null],
      alert: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 7, 0, 0, 12, 10, 7],
      combat: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 7, 10, 12, 7],
    },
    arpPatterns: {
      stealth: [0, null, 1, 2, null, 3, 2, 1, 0, null, 2, 3, null, 1, 3, 2],
      alert: [0, 1, 2, 3, 2, 1, 3, 2, 0, 1, 2, 3, 3, 2, 1, 2],
      combat: [0, 2, 3, 1, 0, 3, 2, 1, 3, 2, 1, 0, 2, 3, 1, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 74, durSteps: 6, vel: 0.86 },
        { step: 6, midi: 77, durSteps: 4, vel: 0.88 },
        { step: 10, midi: 79, durSteps: 6, vel: 0.92 },
        { step: 16, midi: 82, durSteps: 6, vel: 0.9 },
        { step: 22, midi: 79, durSteps: 4, vel: 0.86 },
        { step: 26, midi: 74, durSteps: 6, vel: 0.82 },
        { step: 32, midi: 75, durSteps: 6, vel: 0.86 },
        { step: 38, midi: 77, durSteps: 4, vel: 0.88 },
        { step: 42, midi: 79, durSteps: 6, vel: 0.92 },
        { step: 48, midi: 78, durSteps: 10, vel: 0.9 },
        { step: 58, midi: 74, durSteps: 6, vel: 0.84 },
      ],
      climax: [
        { step: 0, midi: 82, durSteps: 6, vel: 0.92 },
        { step: 6, midi: 86, durSteps: 4, vel: 0.94 },
        { step: 10, midi: 87, durSteps: 6, vel: 0.96 },
        { step: 16, midi: 86, durSteps: 6, vel: 0.92 },
        { step: 22, midi: 82, durSteps: 4, vel: 0.88 },
        { step: 26, midi: 79, durSteps: 6, vel: 0.86 },
        { step: 32, midi: 82, durSteps: 6, vel: 0.9 },
        { step: 38, midi: 84, durSteps: 4, vel: 0.92 },
        { step: 42, midi: 86, durSteps: 6, vel: 0.95 },
        { step: 48, midi: 84, durSteps: 6, vel: 0.92 },
        { step: 54, midi: 81, durSteps: 10, vel: 0.9 },
      ],
      combatRiff: [
        { step: 0, midi: 67, durSteps: 2, vel: 0.88 },
        { step: 2, midi: 70, durSteps: 2, vel: 0.86 },
        { step: 4, midi: 74, durSteps: 4, vel: 0.92 },
        { step: 8, midi: 77, durSteps: 4, vel: 0.94 },
        { step: 12, midi: 74, durSteps: 4, vel: 0.88 },
        { step: 16, midi: 75, durSteps: 2, vel: 0.88 },
        { step: 18, midi: 77, durSteps: 2, vel: 0.86 },
        { step: 20, midi: 79, durSteps: 4, vel: 0.92 },
        { step: 24, midi: 78, durSteps: 4, vel: 0.9 },
        { step: 28, midi: 74, durSteps: 4, vel: 0.86 },
      ],
    },
    drumStyle: {
      kickStealth: [0.85, 0, 0, 0, 0.72, 0, 0, 0, 0.85, 0, 0, 0, 0.72, 0, 0, 0],
      kickAlert: [0.95, 0, 0, 0, 0.88, 0, 0, 0, 0.95, 0, 0, 0, 0.88, 0, 0.45, 0],
      kickCombat: [1.0, 0, 0, 0, 0.95, 0, 0, 0, 1.0, 0, 0, 0, 0.95, 0, 0.55, 0],
      snareStealth: [0, 0, 0, 0, 0.65, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0.35],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.25, 0, 0, 0, 0, 1.0, 0, 0.3, 0.4],
      hatStealth: [0.25, 0, 0.45, 0, 0.25, 0, 0.45, 0, 0.25, 0, 0.45, 0, 0.25, 0, 0.5, 0],
      hatAlert: [0.45, 0.2, 0.65, 0.25, 0.45, 0.2, 0.65, 0.25, 0.45, 0.2, 0.65, 0.25, 0.45, 0.2, 0.75, 0.35],
      hatCombat: [0.6, 0.35, 0.82, 0.35, 0.6, 0.35, 0.82, 0.4, 0.6, 0.35, 0.82, 0.35, 0.6, 0.35, 0.88, 0.45],
      fillPattern: DEFAULT_FILL,
    },
  },
];

export function getTrackForLevel(levelId: number): CassetteTrack {
  const idx = Math.max(0, Math.min(4, Math.floor(levelId) - 1));
  return CASSETTE_TRACKS[idx] || CASSETTE_TRACKS[0];
}

export function getTrackById(id: CassetteTrackId): CassetteTrack {
  return CASSETTE_TRACKS.find((t) => t.id === id) || CASSETTE_TRACKS[0];
}

export function resolveBarContext(track: CassetteTrack, barIndex: number): ResolvedBarContext {
  const wrappedBar = ((barIndex % track.totalBars) + track.totalBars) % track.totalBars;
  let offset = 0;
  for (const sec of track.sections) {
    if (wrappedBar < offset + sec.bars) {
      const sectionBar = wrappedBar - offset;
      const prog = track.progressions[sec.progressionIdx % track.progressions.length] || track.progressions[0];
      const barChord = prog[sectionBar % prog.length];
      return {
        section: sec.kind,
        sectionBar,
        sectionBars: sec.bars,
        energy: sec.energy,
        barChord,
        isSectionStart: sectionBar === 0,
        isSectionEnd: sectionBar === sec.bars - 1,
        isPhraseEnd: sectionBar % 4 === 3,
      };
    }
    offset += sec.bars;
  }

  const fallbackChord = track.progressions[0][0];
  return {
    section: 'GROOVE',
    sectionBar: 0,
    sectionBars: 4,
    energy: 0.7,
    barChord: fallbackChord,
    isSectionStart: true,
    isSectionEnd: false,
    isPhraseEnd: false,
  };
}
