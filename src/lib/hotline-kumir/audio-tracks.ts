export type CassetteTrackId =
  | 'neon-coupe'
  | 'hydrogen-pulse'
  | 'velvet-wiretap'
  | 'cryo-mainframe'
  | 'red-syndicate'
  | 'cassette-dawn'
  | 'iron-architect';

export interface BossPhaseVariation {
  bpm: number;
  progressionIdx: number;
  bassPattern: Array<number | null>;
  arpPattern: Array<number | null>;
  leadRiff: LeadNoteEvent[];
  kickPattern: number[];
  snarePattern: number[];
  hatPattern: number[];
  bassCutoffBoost: number;
  bassDrive: number;
  arpCutoffBoost: number;
  arpFmIndexMult: number;
  leadDrive: number;
  leadOctaveDouble: boolean;
  sidechainDepth: number;
  industrialAccentSteps: number[];
}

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
  requiresBossUnlock?: boolean;
  bossPhaseVariations?: Record<1 | 2 | 3, BossPhaseVariation>;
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
  // 01. НЕОНОВОЕ КУПЕ — 108 BPM, D Phrygian / Harmonic Minor (Dark Outrun Noir)
  // =========================================================================
  {
    id: 'neon-coupe',
    number: '01',
    title: 'НЕОНОВОЕ КУПЕ',
    fullLabel: '01 · НЕОНОВОЕ КУПЕ',
    style: 'Dark Outrun / Noir',
    baseBpm: 108,
    alertBpmMult: 1.07,
    combatBpmMult: 1.13,
    swing: 0.015,
    totalBars: 40,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.55 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.78 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.94 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.82 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.72 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 1.0 },
    ],
    progressions: [
      // Dm -> Eb5 (bII dread) -> Cm -> A7b9
      [
        { rootMidi: 26, padChord: [50, 53, 57], arpNotes: [50, 53, 57, 62] },
        { rootMidi: 27, padChord: [51, 55, 58], arpNotes: [51, 55, 58, 63] },
        { rootMidi: 24, padChord: [48, 51, 55], arpNotes: [48, 51, 55, 60] },
        { rootMidi: 33, padChord: [45, 49, 52, 58], arpNotes: [57, 61, 64, 69] },
      ],
      // Dm -> Bb5 -> Ab°/G -> A5
      [
        { rootMidi: 26, padChord: [50, 53, 57], arpNotes: [50, 53, 57, 62] },
        { rootMidi: 34, padChord: [46, 50, 53], arpNotes: [58, 62, 65, 70] },
        { rootMidi: 31, padChord: [43, 46, 50, 56], arpNotes: [55, 58, 62, 68] },
        { rootMidi: 33, padChord: [45, 52, 57], arpNotes: [57, 61, 64, 69] },
      ],
    ],
    timbre: {
      bassCutoff: 480,
      bassResonance: 5.4,
      bassDrive: 0.62,
      padCutoff: 1150,
      padDetune: 17,
      arpFmRatio: 2.5,
      arpFmIndex: 2.3,
      arpCutoff: 2400,
      leadWave: 'sawtooth',
      leadCutoff: 2700,
      leadDetune: 13,
      delayFeedback: 0.32,
    },
    bassPatterns: {
      stealth: [0, 0, 12, 0, 0, null, 12, 0, 0, 0, 1, 0, 0, 12, 7, 1],
      alert: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 1, 0, 12, 7, 1, 0],
      combat: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 1, 12, 7, 6, 1, 0],
    },
    arpPatterns: {
      stealth: [0, null, 1, 2, 0, null, 3, 2, 0, 1, null, 2, 3, 1, 2, null],
      alert: [0, 1, 2, 3, 0, 2, 3, 1, 0, 1, 3, 2, 3, 2, 1, 0],
      combat: [0, 3, 2, 1, 0, 3, 1, 2, 3, 2, 1, 0, 2, 3, 1, 3],
    },
    leadPhrases: {
      chorus: [
        // Stalking D-Phrygian hook
        { step: 0, midi: 62, durSteps: 6, vel: 0.9 },
        { step: 6, midi: 63, durSteps: 4, vel: 0.92 },
        { step: 10, midi: 65, durSteps: 6, vel: 0.94 },
        { step: 16, midi: 63, durSteps: 4, vel: 0.88 },
        { step: 20, midi: 62, durSteps: 6, vel: 0.9 },
        { step: 26, midi: 57, durSteps: 6, vel: 0.86 },
        { step: 32, midi: 60, durSteps: 6, vel: 0.9 },
        { step: 38, midi: 62, durSteps: 4, vel: 0.92 },
        { step: 42, midi: 63, durSteps: 6, vel: 0.94 },
        { step: 48, midi: 61, durSteps: 8, vel: 0.95 },
        { step: 56, midi: 57, durSteps: 8, vel: 0.88 },
      ],
      climax: [
        { step: 0, midi: 74, durSteps: 6, vel: 0.95 },
        { step: 6, midi: 75, durSteps: 4, vel: 0.96 },
        { step: 10, midi: 77, durSteps: 6, vel: 0.98 },
        { step: 16, midi: 75, durSteps: 4, vel: 0.92 },
        { step: 20, midi: 74, durSteps: 6, vel: 0.92 },
        { step: 26, midi: 69, durSteps: 6, vel: 0.9 },
        { step: 32, midi: 68, durSteps: 4, vel: 0.92 },
        { step: 36, midi: 70, durSteps: 4, vel: 0.94 },
        { step: 40, midi: 74, durSteps: 8, vel: 0.98 },
        { step: 48, midi: 73, durSteps: 8, vel: 0.96 },
        { step: 56, midi: 69, durSteps: 8, vel: 0.9 },
      ],
      combatRiff: [
        { step: 0, midi: 50, durSteps: 2, vel: 0.94 },
        { step: 2, midi: 51, durSteps: 2, vel: 0.92 },
        { step: 4, midi: 53, durSteps: 4, vel: 0.96 },
        { step: 8, midi: 57, durSteps: 4, vel: 0.98 },
        { step: 12, midi: 56, durSteps: 4, vel: 0.94 },
        { step: 16, midi: 51, durSteps: 2, vel: 0.92 },
        { step: 18, midi: 50, durSteps: 2, vel: 0.9 },
        { step: 20, midi: 49, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 55, durSteps: 4, vel: 0.96 },
        { step: 28, midi: 51, durSteps: 4, vel: 0.94 },
      ],
    },
    drumStyle: {
      kickStealth: [0.92, 0, 0, 0, 0.84, 0, 0, 0, 0.92, 0, 0, 0, 0.84, 0, 0.4, 0],
      kickAlert: [1.0, 0, 0, 0, 0.94, 0, 0, 0, 1.0, 0, 0, 0, 0.94, 0, 0.55, 0],
      kickCombat: [1.0, 0, 0, 0.35, 1.0, 0, 0, 0, 1.0, 0, 0, 0.35, 1.0, 0, 0.65, 0],
      snareStealth: [0, 0, 0, 0, 0.78, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.96, 0, 0, 0, 0, 0, 0, 0, 0.96, 0, 0, 0.4],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0, 0, 0, 1.0, 0, 0.35, 0.45],
      hatStealth: [0.35, 0, 0.55, 0, 0.35, 0, 0.55, 0, 0.35, 0, 0.55, 0, 0.35, 0, 0.6, 0],
      hatAlert: [0.55, 0.25, 0.75, 0.25, 0.55, 0.25, 0.75, 0.3, 0.55, 0.25, 0.75, 0.25, 0.55, 0.25, 0.85, 0.4],
      hatCombat: [0.7, 0.4, 0.9, 0.4, 0.7, 0.4, 0.9, 0.45, 0.7, 0.4, 0.9, 0.4, 0.7, 0.4, 0.95, 0.5],
      fillPattern: DEFAULT_FILL,
    },
  },

  // =========================================================================
  // 02. СИГНАЛ СТАРШЕГО — 122 BPM, F# Phrygian / Tritone (Industrial Acid)
  // =========================================================================
  {
    id: 'hydrogen-pulse',
    number: '02',
    title: 'СИГНАЛ СТАРШЕГО',
    fullLabel: '02 · СИГНАЛ СТАРШЕГО',
    style: 'Industrial Acid / Dread',
    baseBpm: 122,
    alertBpmMult: 1.06,
    combatBpmMult: 1.12,
    swing: 0.0,
    totalBars: 40,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.6 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.82 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.95 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.75 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 1, energy: 0.86 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 1.0 },
    ],
    progressions: [
      // F#5 -> G5 (bII dread) -> F#5 -> C#5
      [
        { rootMidi: 30, padChord: [54, 57, 61], arpNotes: [54, 57, 61, 66] },
        { rootMidi: 31, padChord: [55, 59, 62], arpNotes: [55, 59, 62, 67] },
        { rootMidi: 30, padChord: [54, 57, 61], arpNotes: [54, 61, 64, 66] },
        { rootMidi: 25, padChord: [49, 53, 56], arpNotes: [55, 58, 61, 67] },
      ],
      // F#5 -> D5 -> C5 (tritone clash!) -> C#5
      [
        { rootMidi: 30, padChord: [54, 57, 61], arpNotes: [54, 57, 61, 66] },
        { rootMidi: 26, padChord: [50, 54, 57], arpNotes: [50, 54, 57, 62] },
        { rootMidi: 24, padChord: [48, 52, 55], arpNotes: [48, 54, 57, 60] },
        { rootMidi: 25, padChord: [49, 53, 56], arpNotes: [49, 55, 58, 61] },
      ],
    ],
    timbre: {
      bassCutoff: 560,
      bassResonance: 6.8,
      bassDrive: 0.72,
      padCutoff: 1100,
      padDetune: 16,
      arpFmRatio: 3.0,
      arpFmIndex: 2.9,
      arpCutoff: 3100,
      leadWave: 'square',
      leadCutoff: 2600,
      leadDetune: 11,
      delayFeedback: 0.34,
    },
    bassPatterns: {
      stealth: [0, 0, 12, null, 0, 0, 12, 0, 0, 1, 0, null, 0, 12, 6, 1],
      alert: [0, 0, 12, 0, 0, 0, 12, 0, 0, 1, 7, 0, 0, 12, 6, 1],
      combat: [0, 12, 0, 12, 0, 12, 1, 12, 0, 12, 7, 12, 6, 12, 1, 0],
    },
    arpPatterns: {
      stealth: [0, 1, 2, 1, 3, 2, 1, 0, 0, 1, 2, 3, 2, 1, 3, 2],
      alert: [0, 2, 3, 1, 0, 2, 3, 1, 0, 1, 3, 2, 3, 2, 1, 0],
      combat: [0, 3, 2, 1, 3, 0, 2, 3, 1, 3, 2, 0, 3, 2, 1, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 66, durSteps: 4, vel: 0.9 },
        { step: 4, midi: 67, durSteps: 4, vel: 0.94 },
        { step: 8, midi: 69, durSteps: 8, vel: 0.96 },
        { step: 16, midi: 67, durSteps: 4, vel: 0.92 },
        { step: 20, midi: 66, durSteps: 4, vel: 0.9 },
        { step: 24, midi: 61, durSteps: 8, vel: 0.92 },
        { step: 32, midi: 60, durSteps: 4, vel: 0.9 },
        { step: 36, midi: 61, durSteps: 4, vel: 0.92 },
        { step: 40, midi: 66, durSteps: 8, vel: 0.96 },
        { step: 48, midi: 67, durSteps: 6, vel: 0.94 },
        { step: 54, midi: 61, durSteps: 10, vel: 0.9 },
      ],
      climax: [
        { step: 0, midi: 78, durSteps: 4, vel: 0.96 },
        { step: 4, midi: 79, durSteps: 4, vel: 0.96 },
        { step: 8, midi: 81, durSteps: 8, vel: 0.98 },
        { step: 16, midi: 79, durSteps: 4, vel: 0.94 },
        { step: 20, midi: 78, durSteps: 4, vel: 0.92 },
        { step: 24, midi: 73, durSteps: 8, vel: 0.94 },
        { step: 32, midi: 72, durSteps: 4, vel: 0.92 },
        { step: 36, midi: 74, durSteps: 4, vel: 0.94 },
        { step: 40, midi: 78, durSteps: 8, vel: 0.98 },
        { step: 48, midi: 79, durSteps: 6, vel: 0.98 },
        { step: 54, midi: 73, durSteps: 10, vel: 0.94 },
      ],
      combatRiff: [
        { step: 0, midi: 54, durSteps: 2, vel: 0.94 },
        { step: 2, midi: 55, durSteps: 2, vel: 0.92 },
        { step: 4, midi: 57, durSteps: 4, vel: 0.96 },
        { step: 8, midi: 60, durSteps: 4, vel: 0.98 },
        { step: 12, midi: 59, durSteps: 4, vel: 0.94 },
        { step: 16, midi: 55, durSteps: 2, vel: 0.92 },
        { step: 18, midi: 54, durSteps: 2, vel: 0.9 },
        { step: 20, midi: 52, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 54, durSteps: 4, vel: 0.96 },
        { step: 28, midi: 60, durSteps: 4, vel: 0.98 },
      ],
    },
    drumStyle: {
      kickStealth: [0.92, 0, 0, 0, 0.88, 0, 0, 0, 0.92, 0, 0, 0, 0.88, 0, 0.45, 0],
      kickAlert: [1.0, 0, 0, 0, 0.95, 0, 0, 0, 1.0, 0, 0, 0, 0.95, 0, 0.6, 0],
      kickCombat: [1.0, 0, 0, 0.35, 1.0, 0, 0, 0, 1.0, 0, 0, 0.35, 1.0, 0, 0.7, 0],
      snareStealth: [0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.96, 0, 0, 0, 0, 0, 0, 0, 0.96, 0, 0, 0.4],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0, 0, 0, 1.0, 0, 0.4, 0.45],
      hatStealth: [0.35, 0, 0.6, 0, 0.35, 0, 0.6, 0, 0.35, 0, 0.6, 0, 0.35, 0, 0.65, 0],
      hatAlert: [0.55, 0.3, 0.8, 0.3, 0.55, 0.3, 0.8, 0.35, 0.55, 0.3, 0.8, 0.3, 0.55, 0.3, 0.88, 0.4],
      hatCombat: [0.7, 0.45, 0.92, 0.45, 0.7, 0.45, 0.92, 0.5, 0.7, 0.45, 0.92, 0.45, 0.7, 0.45, 0.96, 0.55],
      fillPattern: DEFAULT_FILL,
    },
  },

  // =========================================================================
  // 03. БАРХАТНЫЙ ПЕРЕХВАТ — 98 BPM, C# Harmonic Minor (Crushing Midtempo)
  // =========================================================================
  {
    id: 'velvet-wiretap',
    number: '03',
    title: 'БАРХАТНЫЙ ПЕРЕХВАТ',
    fullLabel: '03 · БАРХАТНЫЙ ПЕРЕХВАТ',
    style: 'Midtempo Dark Cyberpunk',
    baseBpm: 98,
    alertBpmMult: 1.08,
    combatBpmMult: 1.15,
    swing: 0.02,
    totalBars: 32,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.54 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.78 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.94 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.72 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 1.0 },
    ],
    progressions: [
      // C#m -> A5 -> F#m -> G#7b9
      [
        { rootMidi: 25, padChord: [49, 52, 56], arpNotes: [49, 52, 56, 61] },
        { rootMidi: 33, padChord: [45, 49, 52], arpNotes: [57, 61, 64, 69] },
        { rootMidi: 30, padChord: [42, 45, 49], arpNotes: [54, 57, 61, 66] },
        { rootMidi: 32, padChord: [44, 48, 51, 57], arpNotes: [56, 60, 63, 69] },
      ],
      // C#m -> D5 (bII) -> G5 (tritone!) -> G#5
      [
        { rootMidi: 25, padChord: [49, 52, 56], arpNotes: [49, 52, 56, 61] },
        { rootMidi: 26, padChord: [50, 54, 57], arpNotes: [50, 54, 57, 62] },
        { rootMidi: 31, padChord: [43, 47, 50], arpNotes: [55, 59, 62, 67] },
        { rootMidi: 32, padChord: [44, 48, 51], arpNotes: [56, 60, 63, 68] },
      ],
    ],
    timbre: {
      bassCutoff: 450,
      bassResonance: 5.8,
      bassDrive: 0.75,
      padCutoff: 1050,
      padDetune: 20,
      arpFmRatio: 1.5,
      arpFmIndex: 2.2,
      arpCutoff: 2200,
      leadWave: 'sawtooth',
      leadCutoff: 2450,
      leadDetune: 15,
      delayFeedback: 0.36,
    },
    bassPatterns: {
      stealth: [0, null, 0, 12, null, 0, 7, null, 0, null, 1, 12, null, 7, 1, null],
      alert: [0, 0, 12, 0, null, 0, 7, 12, 0, 0, 1, 12, 0, 7, 6, 1],
      combat: [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 7, 0, 6, 12, 1],
    },
    arpPatterns: {
      stealth: [0, null, 1, 2, null, 0, 3, null, 0, null, 2, 1, 3, null, 2, null],
      alert: [0, 1, 2, 3, 0, 3, 2, 1, 0, 1, 2, 3, 3, 2, 1, 0],
      combat: [0, 2, 3, 1, 2, 0, 3, 1, 0, 3, 2, 1, 3, 2, 1, 2],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 61, durSteps: 8, vel: 0.92 },
        { step: 8, midi: 64, durSteps: 4, vel: 0.9 },
        { step: 12, midi: 62, durSteps: 4, vel: 0.88 },
        { step: 16, midi: 61, durSteps: 10, vel: 0.94 },
        { step: 26, midi: 57, durSteps: 6, vel: 0.88 },
        { step: 32, midi: 61, durSteps: 6, vel: 0.92 },
        { step: 38, midi: 62, durSteps: 4, vel: 0.92 },
        { step: 42, midi: 64, durSteps: 6, vel: 0.95 },
        { step: 48, midi: 63, durSteps: 10, vel: 0.94 },
        { step: 58, midi: 56, durSteps: 6, vel: 0.88 },
      ],
      climax: [
        { step: 0, midi: 73, durSteps: 6, vel: 0.96 },
        { step: 6, midi: 74, durSteps: 4, vel: 0.94 },
        { step: 10, midi: 76, durSteps: 6, vel: 0.98 },
        { step: 16, midi: 74, durSteps: 6, vel: 0.94 },
        { step: 22, midi: 73, durSteps: 4, vel: 0.9 },
        { step: 26, midi: 69, durSteps: 6, vel: 0.9 },
        { step: 32, midi: 67, durSteps: 6, vel: 0.94 },
        { step: 38, midi: 71, durSteps: 4, vel: 0.94 },
        { step: 42, midi: 73, durSteps: 6, vel: 0.96 },
        { step: 48, midi: 72, durSteps: 10, vel: 0.98 },
        { step: 58, midi: 68, durSteps: 6, vel: 0.9 },
      ],
      combatRiff: [
        { step: 0, midi: 49, durSteps: 3, vel: 0.94 },
        { step: 3, midi: 50, durSteps: 3, vel: 0.92 },
        { step: 6, midi: 52, durSteps: 4, vel: 0.96 },
        { step: 10, midi: 56, durSteps: 2, vel: 0.94 },
        { step: 12, midi: 55, durSteps: 4, vel: 0.92 },
        { step: 16, midi: 50, durSteps: 3, vel: 0.94 },
        { step: 19, midi: 49, durSteps: 3, vel: 0.92 },
        { step: 22, midi: 55, durSteps: 4, vel: 0.98 },
        { step: 26, midi: 56, durSteps: 6, vel: 0.96 },
      ],
    },
    drumStyle: {
      kickStealth: [0.95, 0, 0, 0, 0, 0, 0.72, 0, 0.9, 0, 0, 0, 0, 0, 0.65, 0],
      kickAlert: [1.0, 0, 0, 0, 0.85, 0, 0.65, 0, 1.0, 0, 0.45, 0, 0.88, 0, 0.65, 0],
      kickCombat: [1.0, 0, 0, 0, 0.98, 0, 0, 0, 1.0, 0, 0.5, 0, 0.98, 0, 0.65, 0],
      snareStealth: [0, 0, 0, 0, 0.82, 0, 0, 0, 0, 0, 0, 0, 0.84, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.96, 0, 0, 0.3, 0, 0, 0, 0, 0.96, 0, 0, 0.35],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.38, 0, 0, 0, 0, 1.0, 0, 0.38, 0.45],
      hatStealth: [0.4, 0, 0.55, 0, 0.4, 0, 0.55, 0, 0.4, 0, 0.55, 0, 0.4, 0, 0.65, 0],
      hatAlert: [0.55, 0.25, 0.75, 0.3, 0.55, 0.25, 0.75, 0.3, 0.55, 0.25, 0.75, 0.3, 0.55, 0.3, 0.85, 0.35],
      hatCombat: [0.68, 0.4, 0.9, 0.4, 0.68, 0.4, 0.9, 0.45, 0.68, 0.4, 0.9, 0.4, 0.68, 0.4, 0.95, 0.5],
      fillPattern: DEFAULT_FILL,
    },
  },

  // =========================================================================
  // 04. КРИО-МЕЙНФРЕЙМ — 126 BPM, E Phrygian / Minor (Cold Perturbator)
  // =========================================================================
  {
    id: 'cryo-mainframe',
    number: '04',
    title: 'КРИО-МЕЙНФРЕЙМ',
    fullLabel: '04 · КРИО-МЕЙНФРЕЙМ',
    style: 'Cold Industrial Darksynth',
    baseBpm: 126,
    alertBpmMult: 1.06,
    combatBpmMult: 1.12,
    swing: 0.0,
    totalBars: 44,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.6 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.84 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.96 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 1, energy: 0.86 },
      { kind: 'BRIDGE', bars: 8, progressionIdx: 1, energy: 0.78 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 0, energy: 1.0 },
    ],
    progressions: [
      // Em -> F5 (bII) -> Gm (minor!) -> F5
      [
        { rootMidi: 28, padChord: [52, 55, 59], arpNotes: [52, 55, 59, 64] },
        { rootMidi: 29, padChord: [53, 57, 60], arpNotes: [53, 57, 60, 65] },
        { rootMidi: 31, padChord: [55, 58, 62], arpNotes: [55, 58, 62, 67] },
        { rootMidi: 29, padChord: [53, 57, 60], arpNotes: [53, 57, 60, 65] },
      ],
      // Em -> C5 -> Bb5 (tritone!) -> B5
      [
        { rootMidi: 28, padChord: [52, 55, 59], arpNotes: [52, 55, 59, 64] },
        { rootMidi: 24, padChord: [48, 52, 55], arpNotes: [48, 52, 55, 60] },
        { rootMidi: 34, padChord: [46, 50, 53], arpNotes: [58, 62, 65, 70] },
        { rootMidi: 35, padChord: [47, 51, 54], arpNotes: [59, 63, 66, 71] },
      ],
    ],
    timbre: {
      bassCutoff: 640,
      bassResonance: 6.4,
      bassDrive: 0.8,
      padCutoff: 1350,
      padDetune: 18,
      arpFmRatio: 2.5,
      arpFmIndex: 2.8,
      arpCutoff: 3400,
      leadWave: 'sawtooth',
      leadCutoff: 3300,
      leadDetune: 14,
      delayFeedback: 0.3,
    },
    bassPatterns: {
      stealth: [0, 0, 12, 0, 0, null, 12, 0, 0, 0, 1, 0, 0, 12, 6, 1],
      alert: [0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 1, 7, 0, 12, 6, 1],
      combat: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 1, 12, 6, 7, 12, 1],
    },
    arpPatterns: {
      stealth: [0, 1, 2, null, 3, 2, 1, null, 0, 1, 2, 3, 2, 1, 3, null],
      alert: [0, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 0, 2, 3, 2, 1],
      combat: [0, 2, 3, 1, 0, 2, 3, 1, 3, 2, 1, 0, 3, 1, 2, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 64, durSteps: 6, vel: 0.92 },
        { step: 6, midi: 65, durSteps: 4, vel: 0.94 },
        { step: 10, midi: 67, durSteps: 6, vel: 0.96 },
        { step: 16, midi: 69, durSteps: 6, vel: 0.95 },
        { step: 22, midi: 65, durSteps: 4, vel: 0.92 },
        { step: 26, midi: 64, durSteps: 6, vel: 0.9 },
        { step: 32, midi: 62, durSteps: 4, vel: 0.9 },
        { step: 36, midi: 64, durSteps: 4, vel: 0.92 },
        { step: 40, midi: 67, durSteps: 8, vel: 0.96 },
        { step: 48, midi: 65, durSteps: 6, vel: 0.94 },
        { step: 54, midi: 63, durSteps: 10, vel: 0.94 },
      ],
      climax: [
        { step: 0, midi: 76, durSteps: 4, vel: 0.96 },
        { step: 4, midi: 77, durSteps: 4, vel: 0.96 },
        { step: 8, midi: 79, durSteps: 8, vel: 1.0 },
        { step: 16, midi: 81, durSteps: 4, vel: 0.96 },
        { step: 20, midi: 77, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 76, durSteps: 8, vel: 0.95 },
        { step: 32, midi: 74, durSteps: 4, vel: 0.94 },
        { step: 36, midi: 76, durSteps: 4, vel: 0.96 },
        { step: 40, midi: 79, durSteps: 8, vel: 0.98 },
        { step: 48, midi: 77, durSteps: 6, vel: 0.96 },
        { step: 54, midi: 75, durSteps: 10, vel: 0.96 },
      ],
      combatRiff: [
        { step: 0, midi: 52, durSteps: 2, vel: 0.95 },
        { step: 2, midi: 53, durSteps: 2, vel: 0.92 },
        { step: 4, midi: 55, durSteps: 2, vel: 0.95 },
        { step: 6, midi: 58, durSteps: 2, vel: 0.98 },
        { step: 8, midi: 57, durSteps: 4, vel: 0.94 },
        { step: 12, midi: 53, durSteps: 4, vel: 0.92 },
        { step: 16, midi: 52, durSteps: 2, vel: 0.94 },
        { step: 18, midi: 55, durSteps: 2, vel: 0.92 },
        { step: 20, midi: 58, durSteps: 4, vel: 0.98 },
        { step: 24, midi: 57, durSteps: 4, vel: 0.96 },
        { step: 28, midi: 51, durSteps: 4, vel: 0.94 },
      ],
    },
    drumStyle: {
      kickStealth: [0.94, 0, 0, 0, 0.88, 0, 0, 0, 0.94, 0, 0, 0, 0.88, 0, 0.45, 0],
      kickAlert: [1.0, 0, 0, 0, 0.96, 0, 0, 0, 1.0, 0, 0, 0, 0.96, 0, 0.6, 0],
      kickCombat: [1.0, 0, 0, 0.35, 1.0, 0, 0, 0, 1.0, 0, 0, 0.35, 1.0, 0, 0.72, 0],
      snareStealth: [0, 0, 0, 0, 0.82, 0, 0, 0, 0, 0, 0, 0, 0.82, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.96, 0, 0, 0, 0, 0, 0, 0, 0.96, 0, 0, 0.45],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.38, 0, 0, 0, 0, 1.0, 0, 0.4, 0.48],
      hatStealth: [0.35, 0, 0.58, 0, 0.35, 0, 0.58, 0, 0.35, 0, 0.58, 0, 0.35, 0, 0.6, 0],
      hatAlert: [0.55, 0.3, 0.8, 0.3, 0.55, 0.3, 0.8, 0.35, 0.55, 0.3, 0.8, 0.3, 0.55, 0.3, 0.88, 0.4],
      hatCombat: [0.7, 0.45, 0.94, 0.45, 0.7, 0.45, 0.94, 0.5, 0.7, 0.45, 0.94, 0.45, 0.7, 0.45, 0.98, 0.55],
      fillPattern: DOUBLE_FILL,
    },
  },

  // =========================================================================
  // 05. КРАСНАЯ ЛИНИЯ — 134 BPM, C Phrygian / Locrian (Brutal Darksynth Boss)
  // =========================================================================
  {
    id: 'red-syndicate',
    number: '05',
    title: 'КРАСНАЯ ЛИНИЯ',
    fullLabel: '05 · КРАСНАЯ ЛИНИЯ',
    style: 'Brutal Darksynth Boss',
    baseBpm: 134,
    alertBpmMult: 1.05,
    combatBpmMult: 1.1,
    swing: 0.0,
    totalBars: 48,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.68 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.88 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.98 },
      { kind: 'BRIDGE', bars: 8, progressionIdx: 1, energy: 0.84 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 1, energy: 0.92 },
      { kind: 'CLIMAX', bars: 12, progressionIdx: 0, energy: 1.0 },
    ],
    progressions: [
      // Cm -> Db5 (bII) -> Bbm -> G5
      [
        { rootMidi: 24, padChord: [48, 51, 55], arpNotes: [48, 51, 55, 60] },
        { rootMidi: 25, padChord: [49, 53, 56], arpNotes: [49, 53, 56, 61] },
        { rootMidi: 34, padChord: [46, 49, 53], arpNotes: [58, 61, 65, 70] },
        { rootMidi: 31, padChord: [43, 47, 50], arpNotes: [55, 59, 62, 67] },
      ],
      // Cm -> F#5 (tritone terror!) -> Ab5 -> G5
      [
        { rootMidi: 24, padChord: [48, 51, 55], arpNotes: [48, 51, 55, 60] },
        { rootMidi: 30, padChord: [42, 46, 49], arpNotes: [54, 58, 61, 66] },
        { rootMidi: 32, padChord: [44, 48, 51], arpNotes: [56, 60, 63, 68] },
        { rootMidi: 31, padChord: [43, 47, 50], arpNotes: [55, 59, 62, 67] },
      ],
    ],
    timbre: {
      bassCutoff: 780,
      bassResonance: 7.2,
      bassDrive: 0.92,
      padCutoff: 1450,
      padDetune: 20,
      arpFmRatio: 3.5,
      arpFmIndex: 3.3,
      arpCutoff: 3900,
      leadWave: 'sawtooth',
      leadCutoff: 3600,
      leadDetune: 16,
      delayFeedback: 0.28,
    },
    bassPatterns: {
      stealth: [0, 0, 12, 0, 0, 0, 12, 0, 0, 1, 7, 0, 0, 12, 6, 1],
      alert: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 1, 7, 6, 12, 1, 0],
      combat: [0, 12, 0, 12, 0, 12, 1, 12, 0, 12, 6, 12, 13, 12, 7, 1],
    },
    arpPatterns: {
      stealth: [0, 1, 2, 1, 3, 2, 1, 0, 0, 2, 3, 2, 1, 2, 3, 1],
      alert: [0, 2, 3, 1, 0, 2, 3, 1, 3, 2, 1, 0, 2, 3, 1, 3],
      combat: [0, 3, 2, 3, 1, 3, 2, 0, 3, 2, 1, 3, 0, 2, 3, 1],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 60, durSteps: 4, vel: 0.95 },
        { step: 4, midi: 61, durSteps: 4, vel: 0.96 },
        { step: 8, midi: 66, durSteps: 6, vel: 0.98 },
        { step: 14, midi: 67, durSteps: 2, vel: 0.94 },
        { step: 16, midi: 66, durSteps: 4, vel: 0.94 },
        { step: 20, midi: 63, durSteps: 4, vel: 0.92 },
        { step: 24, midi: 61, durSteps: 8, vel: 0.95 },
        { step: 32, midi: 60, durSteps: 4, vel: 0.94 },
        { step: 36, midi: 65, durSteps: 4, vel: 0.96 },
        { step: 40, midi: 68, durSteps: 8, vel: 0.98 },
        { step: 48, midi: 67, durSteps: 8, vel: 0.98 },
        { step: 56, midi: 62, durSteps: 8, vel: 0.94 },
      ],
      climax: [
        { step: 0, midi: 72, durSteps: 4, vel: 0.98 },
        { step: 4, midi: 73, durSteps: 4, vel: 0.98 },
        { step: 8, midi: 78, durSteps: 6, vel: 1.0 },
        { step: 14, midi: 79, durSteps: 2, vel: 0.96 },
        { step: 16, midi: 78, durSteps: 4, vel: 0.98 },
        { step: 20, midi: 75, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 73, durSteps: 8, vel: 0.96 },
        { step: 32, midi: 72, durSteps: 4, vel: 0.96 },
        { step: 36, midi: 77, durSteps: 4, vel: 0.98 },
        { step: 40, midi: 80, durSteps: 8, vel: 1.0 },
        { step: 48, midi: 79, durSteps: 6, vel: 1.0 },
        { step: 54, midi: 74, durSteps: 10, vel: 0.98 },
      ],
      combatRiff: [
        { step: 0, midi: 48, durSteps: 2, vel: 0.98 },
        { step: 2, midi: 49, durSteps: 2, vel: 0.96 },
        { step: 4, midi: 54, durSteps: 2, vel: 0.98 },
        { step: 6, midi: 55, durSteps: 2, vel: 0.98 },
        { step: 8, midi: 54, durSteps: 4, vel: 0.96 },
        { step: 12, midi: 51, durSteps: 4, vel: 0.94 },
        { step: 16, midi: 49, durSteps: 2, vel: 0.96 },
        { step: 18, midi: 51, durSteps: 2, vel: 0.94 },
        { step: 20, midi: 54, durSteps: 4, vel: 0.98 },
        { step: 24, midi: 55, durSteps: 4, vel: 1.0 },
        { step: 28, midi: 59, durSteps: 4, vel: 1.0 },
      ],
    },
    drumStyle: {
      kickStealth: [0.96, 0, 0, 0, 0.9, 0, 0, 0, 0.96, 0, 0, 0, 0.9, 0, 0.55, 0],
      kickAlert: [1.0, 0, 0, 0.35, 1.0, 0, 0, 0, 1.0, 0, 0, 0.35, 1.0, 0, 0.65, 0],
      kickCombat: [1.0, 0, 0.4, 0, 1.0, 0, 0.35, 0, 1.0, 0, 0.4, 0, 1.0, 0, 0.75, 0.4],
      snareStealth: [0, 0, 0, 0, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.85, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.98, 0, 0, 0.3, 0, 0, 0, 0, 0.98, 0, 0, 0.45],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.45, 0, 0, 0, 0, 1.0, 0, 0.45, 0.52],
      hatStealth: [0.45, 0, 0.65, 0, 0.45, 0, 0.65, 0, 0.45, 0, 0.65, 0, 0.45, 0, 0.7, 0],
      hatAlert: [0.6, 0.35, 0.85, 0.35, 0.6, 0.35, 0.85, 0.4, 0.6, 0.35, 0.85, 0.35, 0.6, 0.35, 0.92, 0.45],
      hatCombat: [0.75, 0.5, 0.98, 0.5, 0.75, 0.5, 0.98, 0.55, 0.75, 0.5, 0.98, 0.5, 0.75, 0.5, 1.0, 0.6],
      fillPattern: DOUBLE_FILL,
    },
  },

  // =========================================================================
  // 06. РАССВЕТ НА ТРАССЕ — 110 BPM, G Harmonic Minor / Phrygian (Grim Darkwave)
  // =========================================================================
  {
    id: 'cassette-dawn',
    number: '06',
    title: 'РАССВЕТ НА ТРАССЕ',
    fullLabel: '06 · РАССВЕТ НА ТРАССЕ',
    style: 'Grim Dystopian Darkwave',
    baseBpm: 110,
    alertBpmMult: 1.07,
    combatBpmMult: 1.14,
    swing: 0.015,
    totalBars: 36,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.55 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.8 },
      { kind: 'CHORUS', bars: 8, progressionIdx: 0, energy: 0.94 },
      { kind: 'BRIDGE', bars: 8, progressionIdx: 1, energy: 0.78 },
      { kind: 'CLIMAX', bars: 8, progressionIdx: 1, energy: 1.0 },
    ],
    progressions: [
      // Gm -> Ab5 (bII) -> Eb5 -> D7b9
      [
        { rootMidi: 31, padChord: [55, 58, 62], arpNotes: [55, 58, 62, 67] },
        { rootMidi: 32, padChord: [56, 60, 63], arpNotes: [56, 60, 63, 68] },
        { rootMidi: 27, padChord: [51, 55, 58], arpNotes: [51, 55, 58, 63] },
        { rootMidi: 26, padChord: [50, 54, 57, 63], arpNotes: [50, 54, 57, 63] },
      ],
      // Gm -> F5 -> Eb5 -> D5
      [
        { rootMidi: 31, padChord: [55, 58, 62], arpNotes: [55, 58, 62, 67] },
        { rootMidi: 29, padChord: [53, 57, 60], arpNotes: [53, 57, 60, 65] },
        { rootMidi: 27, padChord: [51, 55, 58], arpNotes: [51, 55, 58, 63] },
        { rootMidi: 26, padChord: [50, 54, 57], arpNotes: [50, 54, 57, 62] },
      ],
    ],
    timbre: {
      bassCutoff: 510,
      bassResonance: 5.6,
      bassDrive: 0.65,
      padCutoff: 1200,
      padDetune: 18,
      arpFmRatio: 2.0,
      arpFmIndex: 2.2,
      arpCutoff: 2550,
      leadWave: 'sawtooth',
      leadCutoff: 2650,
      leadDetune: 14,
      delayFeedback: 0.35,
    },
    bassPatterns: {
      stealth: [0, 0, 12, null, 0, 0, 12, 0, 0, 1, 7, null, 0, 12, 6, 1],
      alert: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 1, 7, 0, 12, 6, 1],
      combat: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 1, 7, 6, 12, 1, 0],
    },
    arpPatterns: {
      stealth: [0, null, 1, 2, 0, null, 3, 2, 0, 1, null, 2, 3, 1, 2, null],
      alert: [0, 1, 2, 3, 2, 1, 3, 2, 0, 1, 2, 3, 3, 2, 1, 0],
      combat: [0, 2, 3, 1, 0, 3, 2, 1, 3, 2, 1, 0, 2, 3, 1, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 67, durSteps: 6, vel: 0.92 },
        { step: 6, midi: 68, durSteps: 4, vel: 0.94 },
        { step: 10, midi: 70, durSteps: 6, vel: 0.96 },
        { step: 16, midi: 68, durSteps: 6, vel: 0.92 },
        { step: 22, midi: 67, durSteps: 4, vel: 0.9 },
        { step: 26, midi: 63, durSteps: 6, vel: 0.88 },
        { step: 32, midi: 62, durSteps: 6, vel: 0.9 },
        { step: 38, midi: 63, durSteps: 4, vel: 0.92 },
        { step: 42, midi: 67, durSteps: 6, vel: 0.95 },
        { step: 48, midi: 66, durSteps: 10, vel: 0.94 },
        { step: 58, midi: 62, durSteps: 6, vel: 0.88 },
      ],
      climax: [
        { step: 0, midi: 74, durSteps: 6, vel: 0.95 },
        { step: 6, midi: 75, durSteps: 4, vel: 0.96 },
        { step: 10, midi: 74, durSteps: 6, vel: 0.96 },
        { step: 16, midi: 72, durSteps: 6, vel: 0.94 },
        { step: 22, midi: 70, durSteps: 4, vel: 0.92 },
        { step: 26, midi: 67, durSteps: 6, vel: 0.9 },
        { step: 32, midi: 68, durSteps: 6, vel: 0.94 },
        { step: 38, midi: 70, durSteps: 4, vel: 0.94 },
        { step: 42, midi: 74, durSteps: 6, vel: 0.98 },
        { step: 48, midi: 73, durSteps: 6, vel: 0.96 },
        { step: 54, midi: 69, durSteps: 10, vel: 0.94 },
      ],
      combatRiff: [
        { step: 0, midi: 55, durSteps: 2, vel: 0.94 },
        { step: 2, midi: 56, durSteps: 2, vel: 0.92 },
        { step: 4, midi: 58, durSteps: 4, vel: 0.96 },
        { step: 8, midi: 61, durSteps: 4, vel: 0.98 },
        { step: 12, midi: 60, durSteps: 4, vel: 0.94 },
        { step: 16, midi: 56, durSteps: 2, vel: 0.92 },
        { step: 18, midi: 55, durSteps: 2, vel: 0.9 },
        { step: 20, midi: 54, durSteps: 4, vel: 0.94 },
        { step: 24, midi: 58, durSteps: 4, vel: 0.96 },
        { step: 28, midi: 54, durSteps: 4, vel: 0.94 },
      ],
    },
    drumStyle: {
      kickStealth: [0.92, 0, 0, 0, 0.85, 0, 0, 0, 0.92, 0, 0, 0, 0.85, 0, 0.45, 0],
      kickAlert: [1.0, 0, 0, 0, 0.94, 0, 0, 0, 1.0, 0, 0, 0, 0.94, 0, 0.58, 0],
      kickCombat: [1.0, 0, 0, 0.35, 1.0, 0, 0, 0, 1.0, 0, 0, 0.35, 1.0, 0, 0.68, 0],
      snareStealth: [0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0],
      snareAlert: [0, 0, 0, 0, 0.96, 0, 0, 0, 0, 0, 0, 0, 0.96, 0, 0, 0.4],
      snareCombat: [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0, 0, 0, 1.0, 0, 0.38, 0.45],
      hatStealth: [0.35, 0, 0.55, 0, 0.35, 0, 0.55, 0, 0.35, 0, 0.55, 0, 0.35, 0, 0.6, 0],
      hatAlert: [0.55, 0.25, 0.78, 0.28, 0.55, 0.25, 0.78, 0.32, 0.55, 0.25, 0.78, 0.28, 0.55, 0.25, 0.86, 0.4],
      hatCombat: [0.7, 0.4, 0.92, 0.4, 0.7, 0.4, 0.92, 0.45, 0.7, 0.4, 0.92, 0.4, 0.7, 0.4, 0.96, 0.52],
      fillPattern: DEFAULT_FILL,
    },
  },
  {
    id: 'iron-architect',
    number: '07',
    title: 'ЖЕЛЕЗНЫЙ АРХИТЕКТОР',
    fullLabel: '07 · ЖЕЛЕЗНЫЙ АРХИТЕКТОР',
    style: 'Brutal Industrial Cyber-Metal',
    requiresBossUnlock: true,
    baseBpm: 152,
    alertBpmMult: 1.05,
    combatBpmMult: 1.0,
    swing: 0.0,
    totalBars: 40,
    sections: [
      { kind: 'INTRO', bars: 4, progressionIdx: 0, energy: 0.88 },
      { kind: 'GROOVE', bars: 8, progressionIdx: 0, energy: 0.94 },
      { kind: 'CHORUS', bars: 12, progressionIdx: 1, energy: 0.98 },
      { kind: 'BRIDGE', bars: 4, progressionIdx: 1, energy: 0.84 },
      { kind: 'CLIMAX', bars: 12, progressionIdx: 2, energy: 1.0 },
    ],
    progressions: [
      // Progression 0 (Phase 1): D Phrygian industrial stomp (D - Eb - G# - D)
      [
        { rootMidi: 26, padChord: [50, 51, 57], arpNotes: [50, 51, 57, 62] },
        { rootMidi: 27, padChord: [51, 55, 58], arpNotes: [51, 57, 58, 63] },
        { rootMidi: 32, padChord: [56, 60, 62], arpNotes: [56, 62, 63, 68] },
        { rootMidi: 26, padChord: [50, 56, 57], arpNotes: [50, 56, 57, 62] },
      ],
      // Progression 1 (Phase 2): Tritone armored assault (D - G# - C# - Eb)
      [
        { rootMidi: 26, padChord: [50, 56, 62], arpNotes: [50, 56, 62, 63] },
        { rootMidi: 32, padChord: [56, 62, 68], arpNotes: [56, 62, 63, 68] },
        { rootMidi: 25, padChord: [49, 55, 61], arpNotes: [49, 55, 61, 62] },
        { rootMidi: 27, padChord: [51, 57, 63], arpNotes: [51, 57, 62, 63] },
      ],
      // Progression 2 (Phase 3): Red Protocol cyber-metal berserk (D - Eb - A - F)
      [
        { rootMidi: 26, padChord: [50, 51, 56], arpNotes: [50, 51, 56, 62, 63] },
        { rootMidi: 27, padChord: [51, 56, 63], arpNotes: [51, 56, 62, 63, 68] },
        { rootMidi: 33, padChord: [57, 58, 63], arpNotes: [57, 58, 63, 69, 70] },
        { rootMidi: 29, padChord: [53, 56, 62], arpNotes: [53, 56, 62, 65, 68] },
      ],
    ],
    timbre: {
      bassCutoff: 720,
      bassResonance: 7.4,
      bassDrive: 0.94,
      padCutoff: 1550,
      padDetune: 24,
      arpFmRatio: 3.0,
      arpFmIndex: 3.8,
      arpCutoff: 3400,
      leadWave: 'sawtooth',
      leadCutoff: 3600,
      leadDetune: 18,
      delayFeedback: 0.3,
    },
    bassPatterns: {
      stealth: [0, 0, 12, 0, 0, 1, 12, 0, 0, 0, 6, 12, 0, 1, 6, 12],
      alert: [0, 0, 12, 1, 0, 12, 0, 6, 0, 0, 12, 1, 6, 12, 1, 0],
      combat: [0, 12, 0, 1, 0, 12, 6, 12, 0, 12, 1, 6, 0, 12, 6, 1],
    },
    arpPatterns: {
      stealth: [0, 1, 2, 3, 0, 2, 3, 1, 0, 1, 3, 2, 1, 2, 3, 0],
      alert: [0, 2, 1, 3, 0, 3, 2, 1, 2, 3, 0, 1, 3, 2, 1, 0],
      combat: [0, 3, 1, 2, 3, 0, 2, 1, 0, 3, 2, 1, 3, 2, 0, 3],
    },
    leadPhrases: {
      chorus: [
        { step: 0, midi: 62, durSteps: 2, vel: 0.96 },
        { step: 2, midi: 63, durSteps: 2, vel: 0.94 },
        { step: 4, midi: 68, durSteps: 4, vel: 1.0 },
        { step: 8, midi: 62, durSteps: 2, vel: 0.95 },
        { step: 10, midi: 63, durSteps: 2, vel: 0.95 },
        { step: 12, midi: 69, durSteps: 4, vel: 1.0 },
        { step: 16, midi: 68, durSteps: 2, vel: 0.98 },
        { step: 18, midi: 67, durSteps: 2, vel: 0.94 },
        { step: 20, midi: 63, durSteps: 4, vel: 0.96 },
        { step: 24, midi: 62, durSteps: 4, vel: 0.98 },
        { step: 28, midi: 61, durSteps: 4, vel: 0.95 },
      ],
      climax: [
        { step: 0, midi: 74, durSteps: 2, vel: 1.0 },
        { step: 2, midi: 75, durSteps: 2, vel: 0.98 },
        { step: 4, midi: 80, durSteps: 4, vel: 1.0 },
        { step: 8, midi: 75, durSteps: 2, vel: 0.98 },
        { step: 10, midi: 74, durSteps: 2, vel: 0.96 },
        { step: 12, midi: 73, durSteps: 4, vel: 0.98 },
        { step: 16, midi: 74, durSteps: 2, vel: 1.0 },
        { step: 18, midi: 75, durSteps: 2, vel: 0.98 },
        { step: 20, midi: 81, durSteps: 4, vel: 1.0 },
        { step: 24, midi: 80, durSteps: 4, vel: 1.0 },
        { step: 28, midi: 75, durSteps: 4, vel: 0.98 },
      ],
      combatRiff: [
        { step: 0, midi: 50, durSteps: 2, vel: 0.98 },
        { step: 2, midi: 51, durSteps: 2, vel: 0.96 },
        { step: 4, midi: 56, durSteps: 2, vel: 1.0 },
        { step: 6, midi: 57, durSteps: 2, vel: 0.98 },
        { step: 8, midi: 62, durSteps: 4, vel: 1.0 },
        { step: 12, midi: 56, durSteps: 4, vel: 0.98 },
        { step: 16, midi: 51, durSteps: 2, vel: 0.96 },
        { step: 18, midi: 50, durSteps: 2, vel: 0.96 },
        { step: 20, midi: 55, durSteps: 2, vel: 0.98 },
        { step: 22, midi: 56, durSteps: 2, vel: 1.0 },
        { step: 24, midi: 63, durSteps: 4, vel: 1.0 },
        { step: 28, midi: 56, durSteps: 4, vel: 0.98 },
      ],
    },
    drumStyle: {
      kickStealth: [1.0, 0, 0, 0.55, 1.0, 0, 0, 0, 1.0, 0, 0, 0.65, 1.0, 0, 0.85, 0],
      kickAlert: [1.0, 0, 0.55, 0, 1.0, 0, 0, 0.6, 1.0, 0, 0.65, 0, 1.0, 0, 0.88, 0.55],
      kickCombat: [1.0, 0, 0.72, 0, 1.0, 0, 0.72, 0, 1.0, 0, 0.75, 0.55, 1.0, 0.65, 0.92, 0.68],
      snareStealth: [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0, 0, 0, 1.0, 0, 0.3, 0],
      snareAlert: [0, 0, 0, 0, 1.0, 0, 0, 0.48, 0, 0, 0, 0, 1.0, 0, 0.55, 0.45],
      snareCombat: [0, 0, 0, 0.3, 1.0, 0, 0, 0.52, 0, 0, 0, 0.35, 1.0, 0, 0.68, 0.62],
      hatStealth: [0.65, 0.35, 0.82, 0.35, 0.65, 0.35, 0.82, 0.4, 0.65, 0.35, 0.82, 0.35, 0.65, 0.35, 0.88, 0.45],
      hatAlert: [0.78, 0.45, 0.92, 0.48, 0.78, 0.45, 0.92, 0.52, 0.78, 0.45, 0.92, 0.48, 0.78, 0.45, 0.96, 0.58],
      hatCombat: [0.88, 0.58, 1.0, 0.62, 0.88, 0.58, 1.0, 0.65, 0.88, 0.58, 1.0, 0.65, 0.88, 0.62, 1.0, 0.75],
      fillPattern: DOUBLE_FILL,
    },
    bossPhaseVariations: {
      1: {
        bpm: 152,
        progressionIdx: 0,
        bassPattern: [0, 0, 12, 0, 0, 1, 12, 0, 0, 0, 6, 12, 0, 1, 6, 12],
        arpPattern: [0, 1, 2, 3, 0, 2, 3, 1, 0, 1, 3, 2, 1, 2, 3, 0],
        leadRiff: [
          { step: 0, midi: 50, durSteps: 2, vel: 0.95 },
          { step: 2, midi: 51, durSteps: 2, vel: 0.92 },
          { step: 4, midi: 56, durSteps: 4, vel: 0.98 },
          { step: 8, midi: 50, durSteps: 2, vel: 0.94 },
          { step: 10, midi: 51, durSteps: 2, vel: 0.94 },
          { step: 12, midi: 57, durSteps: 4, vel: 1.0 },
          { step: 16, midi: 56, durSteps: 2, vel: 0.96 },
          { step: 18, midi: 51, durSteps: 2, vel: 0.94 },
          { step: 20, midi: 50, durSteps: 4, vel: 0.98 },
          { step: 24, midi: 55, durSteps: 4, vel: 0.98 },
          { step: 28, midi: 49, durSteps: 4, vel: 0.95 },
        ],
        kickPattern: [1.0, 0, 0, 0.58, 1.0, 0, 0, 0, 1.0, 0, 0.65, 0, 1.0, 0, 0.82, 0],
        snarePattern: [0, 0, 0, 0, 1.0, 0, 0, 0.35, 0, 0, 0, 0, 1.0, 0, 0.45, 0],
        hatPattern: [0.7, 0.4, 0.88, 0.4, 0.7, 0.4, 0.88, 0.45, 0.7, 0.4, 0.88, 0.45, 0.7, 0.42, 0.94, 0.5],
        bassCutoffBoost: 380,
        bassDrive: 0.92,
        arpCutoffBoost: 700,
        arpFmIndexMult: 1.15,
        leadDrive: 0.88,
        leadOctaveDouble: false,
        sidechainDepth: 0.56,
        industrialAccentSteps: [4, 12],
      },
      2: {
        bpm: 164,
        progressionIdx: 1,
        bassPattern: [0, 12, 0, 1, 6, 12, 0, 12, 0, 12, 1, 6, 0, 12, 6, 1],
        arpPattern: [0, 2, 3, 1, 0, 3, 2, 1, 2, 3, 0, 1, 3, 2, 1, 0],
        leadRiff: [
          { step: 0, midi: 62, durSteps: 2, vel: 0.98 },
          { step: 2, midi: 68, durSteps: 2, vel: 1.0 },
          { step: 4, midi: 63, durSteps: 2, vel: 0.96 },
          { step: 6, midi: 62, durSteps: 2, vel: 0.96 },
          { step: 8, midi: 69, durSteps: 4, vel: 1.0 },
          { step: 12, midi: 68, durSteps: 4, vel: 0.98 },
          { step: 16, midi: 63, durSteps: 2, vel: 0.98 },
          { step: 18, midi: 68, durSteps: 2, vel: 1.0 },
          { step: 20, midi: 62, durSteps: 2, vel: 0.96 },
          { step: 22, midi: 61, durSteps: 2, vel: 0.95 },
          { step: 24, midi: 68, durSteps: 4, vel: 1.0 },
          { step: 28, midi: 63, durSteps: 4, vel: 0.98 },
        ],
        kickPattern: [1.0, 0, 0.72, 0, 1.0, 0, 0.72, 0, 1.0, 0, 0.78, 0.55, 1.0, 0.65, 0.92, 0.68],
        snarePattern: [0, 0, 0, 0.35, 1.0, 0, 0, 0.52, 0, 0, 0, 0.35, 1.0, 0, 0.68, 0.6],
        hatPattern: [0.85, 0.55, 0.98, 0.58, 0.85, 0.55, 0.98, 0.6, 0.85, 0.58, 0.98, 0.62, 0.85, 0.6, 1.0, 0.72],
        bassCutoffBoost: 620,
        bassDrive: 0.98,
        arpCutoffBoost: 1250,
        arpFmIndexMult: 1.45,
        leadDrive: 0.95,
        leadOctaveDouble: false,
        sidechainDepth: 0.62,
        industrialAccentSteps: [0, 4, 10, 12],
      },
      3: {
        bpm: 176,
        progressionIdx: 2,
        bassPattern: [0, 12, 1, 12, 6, 12, 0, 12, 1, 12, 6, 12, 0, 12, 7, 1],
        arpPattern: [0, 3, 4, 2, 1, 4, 3, 0, 2, 4, 1, 3, 4, 3, 2, 1],
        leadRiff: [
          { step: 0, midi: 74, durSteps: 2, vel: 1.0 },
          { step: 2, midi: 75, durSteps: 2, vel: 1.0 },
          { step: 4, midi: 80, durSteps: 2, vel: 1.0 },
          { step: 6, midi: 75, durSteps: 2, vel: 0.98 },
          { step: 8, midi: 81, durSteps: 4, vel: 1.0 },
          { step: 12, midi: 80, durSteps: 2, vel: 1.0 },
          { step: 14, midi: 75, durSteps: 2, vel: 0.98 },
          { step: 16, midi: 74, durSteps: 2, vel: 1.0 },
          { step: 18, midi: 73, durSteps: 2, vel: 0.98 },
          { step: 20, midi: 74, durSteps: 2, vel: 1.0 },
          { step: 22, midi: 80, durSteps: 2, vel: 1.0 },
          { step: 24, midi: 82, durSteps: 4, vel: 1.0 },
          { step: 28, midi: 75, durSteps: 4, vel: 1.0 },
        ],
        kickPattern: [1.0, 0.65, 0.85, 0.65, 1.0, 0.62, 0.88, 0.62, 1.0, 0.68, 0.9, 0.68, 1.0, 0.78, 0.96, 0.82],
        snarePattern: [0, 0, 0.42, 0, 1.0, 0, 0.45, 0.58, 0, 0, 0.48, 0, 1.0, 0.52, 0.78, 0.72],
        hatPattern: [0.95, 0.72, 1.0, 0.75, 0.95, 0.72, 1.0, 0.78, 0.95, 0.75, 1.0, 0.8, 0.95, 0.78, 1.0, 0.88],
        bassCutoffBoost: 900,
        bassDrive: 1.0,
        arpCutoffBoost: 1850,
        arpFmIndexMult: 1.8,
        leadDrive: 1.0,
        leadOctaveDouble: true,
        sidechainDepth: 0.68,
        industrialAccentSteps: [0, 3, 4, 8, 11, 12, 14],
      },
    },
  },
];

export function getAvailableTracks(bossUnlocked: boolean): CassetteTrack[] {
  return CASSETTE_TRACKS.filter((t) => !t.requiresBossUnlock || bossUnlocked);
}

export function getTrackForLevel(levelId: number): CassetteTrack {
  if (levelId >= 6) {
    return getTrackById('iron-architect');
  }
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
