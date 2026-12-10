import { HOTLINE_KUMIR_LEVELS } from '../../data/hotline-kumir-levels.ts';
import { HotlineAudioSynth, type CassetteTrackId } from './audio-synth.ts';
import { BossCutscenePlayer } from './boss-cutscene.ts';
import type { CameraMode } from './camera.ts';
import { HotlineGameEngine } from './game-engine.ts';
import { ARTIFACT_KIND_META } from './inventory-catalog.ts';
import { KUMIR_HELP_SECTIONS, resolveHelpSectionId } from './kumir-help.ts';
import { HotlineCanvasRenderer } from './renderer.ts';
import { getContextualHint, getDraftAdvice, type HintTier } from './smart-advisor.ts';
import type { SyncSnapshot } from './progress-sync.ts';
import { CyberTerminalView } from '../terminal/cyber-terminal-view.ts';
import {
  closeLinuxHelpModal,
  isLinuxHelpModalOpen,
  openLinuxHelpModal,
} from '../terminal/linux-help-modal.ts';
import type {
  InventoryArtifact,
  LevelResult,
  MaskId,
  StyleBadge,
  WorldEvent,
  WorldSnapshot,
} from './types.ts';

declare global {
  interface Window {
    __HOTLINE_KUMIR_TEST__?: {
      getState: () => WorldSnapshot;
      getAudioState: () => ReturnType<HotlineAudioSynth['getAudioState']>;
      getRenderStats: () => ReturnType<HotlineCanvasRenderer['getRenderStats']>;
      getCameraState: () => ReturnType<HotlineCanvasRenderer['getCameraState']>;
      getGbrAnimationState: () => ReturnType<HotlineCanvasRenderer['getGbrAnimationState']>;
      setCameraMode: (mode: CameraMode) => void;
      waitForAtlasReady: () => Promise<void>;
      flushAnimations: () => void;
      selectLevel: (id: number, mask?: MaskId) => void;
      selectTrack: (trackIdOrIndex: CassetteTrackId | number) => void;
      nextTrack: () => void;
      setCode: (code: string) => void;
      runCode: () => Promise<void>;
      execLinux: (cmd: string) => { output: string; exitCode: number; snapshot: WorldSnapshot };
      forceTimeout: () => WorldSnapshot;
      getHighlightRects: () => ReturnType<HotlineCanvasRenderer['getHighlightRects']>;
      isCutsceneActive: () => boolean;
      skipCutscene: () => void;
      syncFromServer?: () => Promise<void>;
    };
    LMSTelemetry?: {
      create?: (opts: Record<string, unknown>) => {
        start: () => void;
        markActivity: () => void;
        send: (actionType: string, extra?: Record<string, unknown>) => Promise<unknown> | void;
        getTimeSpentSec: () => number;
      };
    };
  }
}

export interface HotlineControllerHooks {
  initialLevel?: number;
  initialMask?: MaskId;
  allowLevelSelect?: boolean;
  loadSavedProgress?: () => Promise<{
    currentLevel: number;
    completedCount: number;
    campaignCompleted: boolean;
    selectedMask?: MaskId;
  } | null>;
  onLevelChange?: (levelId: number, mask: MaskId) => void;
  onMissionComplete?: (result: LevelResult, snap: WorldSnapshot) => Promise<void> | void;
  onMissionStart?: (levelId: number, mask: MaskId) => void;
  onAlertTriggered?: (levelId: number, reason: string) => void;
  onRetrySync?: () => Promise<void> | void;
  onSyncStatusSubscribe?: (listener: (sync: SyncSnapshot) => void) => () => void;
}

const MASK_INFO: Record<MaskId, { name: string; perk: string }> = {
  richard: { name: 'Петух «Ричард»', perk: 'Эталонный баланс и чёткий маршрут' },
  rasmus: { name: 'Сова «Расмус»', perk: 'Прогноз зоны камер и шагов на +1 такт' },
  tony: { name: 'Волк «Тони»', perk: '+1 такт оглушения и быстрый рывок (1 ход)' },
  sprint: { name: 'Лис «Спринт»', perk: '+1 ход / +15 с до приезда бригады и лимит IDS 4' },
};

export function initHotlineKumirController(
  root: HTMLElement,
  hooks: HotlineControllerHooks = {}
): () => void {
  const params = new URLSearchParams(window.location.search);
  const initialLevel = Math.min(6, Math.max(1, hooks.initialLevel ?? 1));
  const initialMaskParam = params.get('mask') as MaskId | null;
  let selectedMask: MaskId =
    initialMaskParam && MASK_INFO[initialMaskParam]
      ? initialMaskParam
      : hooks.initialMask && MASK_INFO[hooks.initialMask]
        ? hooks.initialMask
        : 'richard';
  const baseSeed = parseInt(params.get('seed') || '1337', 10) || 1337;
  const fastAnim = params.get('fastAnim') === '1';
  const forceMute = params.get('mute') === '1';

  const canvas = root.querySelector<HTMLCanvasElement>('#hk-arena-canvas');
  const codeEditor = root.querySelector<HTMLTextAreaElement>('#hk-code-editor');
  const gutterEl = root.querySelector<HTMLPreElement>('#hk-line-gutter');
  const errorBox = root.querySelector<HTMLDivElement>('#hk-error-box');
  const algoAdvisorEl = root.querySelector<HTMLDivElement>('#hk-algo-advisor');
  const radioBudgetEl = root.querySelector<HTMLElement>('#hk-radio-budget');
  const missionDescEl = root.querySelector<HTMLElement>('#hk-mission-desc');
  const missionObjectivesEl = root.querySelector<HTMLUListElement>('#hk-mission-objectives');
  const inventoryCountEl = root.querySelector<HTMLElement>('#hk-inventory-count');
  const inventoryUnreadDotEl = root.querySelector<HTMLElement>('#hk-inventory-unread-dot');
  const btnOpenInventory = root.querySelector<HTMLButtonElement>('#hk-btn-open-inventory');
  const inventoryOverlay = root.querySelector<HTMLDivElement>('#hk-inventory-overlay');
  const btnInventoryClose = root.querySelector<HTMLButtonElement>('#hk-inventory-close');
  const inventoryModalCountEl = root.querySelector<HTMLElement>('#hk-inventory-modal-count');
  const inventoryFiltersEl = root.querySelector<HTMLDivElement>('#hk-inventory-filters');
  const inventoryModalListEl = root.querySelector<HTMLDivElement>('#hk-inventory-modal-list');
  const inventoryModalViewerEl = root.querySelector<HTMLDivElement>('#hk-inventory-modal-viewer');
  const hoverInfoEl = root.querySelector<HTMLElement>('#hk-hover-info');

  const helpOverlay = root.querySelector<HTMLDivElement>('#hk-help-overlay');
  const helpContentEl = root.querySelector<HTMLDivElement>('#hk-help-content');
  const btnHelpClose = root.querySelector<HTMLButtonElement>('#hk-help-close');

  const levelBadgeEl = root.querySelector<HTMLElement>('#hk-level-badge');
  const campaignBadgeEl = root.querySelector<HTMLElement>('#hk-campaign-badge');
  const testModeSlotEl = root.querySelector<HTMLElement>('#hk-test-mode-slot');
  let levelSelectEl: HTMLSelectElement | null = null;
  const maskLabelEl = root.querySelector<HTMLElement>('#hk-mask-badge');
  const phaseBadgeEl = root.querySelector<HTMLElement>('#hk-phase-badge');
  const turnTimerEl = root.querySelector<HTMLElement>('#hk-turn-timer');
  const etaTrackerEl = root.querySelector<HTMLElement>('#hk-gbr-tracker');
  const etaTextEl = root.querySelector<HTMLElement>('#hk-gbr-eta-text');
  const gbrVanMarkerEl = root.querySelector<HTMLElement>('#hk-gbr-van-marker');
  const etaSegs = Array.from(root.querySelectorAll<HTMLElement>('[data-gbr-seg]'));
  const statusObjEl = root.querySelector<HTMLElement>('#hk-obj-status');
  const idsBadgeEl = root.querySelector<HTMLElement>('#hk-ids-badge');
  const hpBadgeEl = root.querySelector<HTMLElement>('#hk-hp-badge');
  const bossBarEl = root.querySelector<HTMLElement>('#hk-boss-bar');
  const bossNameEl = root.querySelector<HTMLElement>('#hk-boss-name');
  const bossPhaseEl = root.querySelector<HTMLElement>('#hk-boss-phase');
  const bossHpFillEl = root.querySelector<HTMLElement>('#hk-boss-hp-fill');
  const bossHpTextEl = root.querySelector<HTMLElement>('#hk-boss-hp-text');
  const bossStanceEl = root.querySelector<HTMLElement>('#hk-boss-stance');
  const ammoBadgeEl = root.querySelector<HTMLElement>('#hk-ammo-badge');
  const dodgeBadgeEl = root.querySelector<HTMLElement>('#hk-dodge-badge');
  const activeLineEl = root.querySelector<HTMLElement>('#hk-active-line-label');

  const btnRun = root.querySelector<HTMLButtonElement>('#hk-btn-run');
  const btnReset = root.querySelector<HTMLButtonElement>('#hk-btn-reset');
  const btnTrack = root.querySelector<HTMLButtonElement>('#hk-btn-track');
  const trackLabelEl = root.querySelector<HTMLElement>('#hk-track-label');
  const btnMute = root.querySelector<HTMLButtonElement>('#hk-btn-mute');
  const btnHint = root.querySelector<HTMLButtonElement>('#hk-btn-hint');
  const syncBadgeBtn = root.querySelector<HTMLButtonElement>('#hk-sync-badge');

  // Camera & portrait controls
  const tileCoordsEl = root.querySelector<HTMLElement>('#hk-tile-coords');
  const btnCamFollow = root.querySelector<HTMLButtonElement>('#hk-btn-cam-follow');
  const btnCamOverview = root.querySelector<HTMLButtonElement>('#hk-btn-cam-overview');
  const btnCamZoomIn = root.querySelector<HTMLButtonElement>('#hk-btn-cam-zoom-in');
  const btnCamZoomOut = root.querySelector<HTMLButtonElement>('#hk-btn-cam-zoom-out');
  const briefingPortraitCanvas = root.querySelector<HTMLCanvasElement>('#hk-briefing-portrait');
  const gbrPortraitCanvas = root.querySelector<HTMLCanvasElement>('#hk-gbr-portrait');
  const maskPortraitCanvases = Array.from(root.querySelectorAll<HTMLCanvasElement>('[data-mask-portrait]'));

  // Briefing overlay
  const briefingOverlay = root.querySelector<HTMLDivElement>('#hk-briefing-overlay');
  const briefingTitleEl = root.querySelector<HTMLElement>('#hk-briefing-title');
  const briefingTimeEl = root.querySelector<HTMLElement>('#hk-briefing-time');
  const briefingTextEl = root.querySelector<HTMLElement>('#hk-briefing-text');
  const briefingCurriculumEl = root.querySelector<HTMLElement>('#hk-briefing-curriculum');
  const briefingLevelPickerEl = root.querySelector<HTMLDivElement>('#hk-briefing-level-picker');
  const briefingLevelButtonsEl = root.querySelector<HTMLDivElement>('#hk-briefing-level-buttons');
  const maskButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-mask-choice]'));
  const btnStartMission = root.querySelector<HTMLButtonElement>('#hk-btn-start-mission');

  // Terminal overlay
  const termOverlay = root.querySelector<HTMLDivElement>('#hk-terminal-overlay');
  const termWindowEl = root.querySelector<HTMLElement>('#hk-term-window');
  const termTitleEl = root.querySelector<HTMLElement>('#hk-term-title');
  const termOutputEl = root.querySelector<HTMLPreElement>('#hk-term-output');
  const termPromptEl = root.querySelector<HTMLElement>('#hk-term-prompt');
  const termInput = root.querySelector<HTMLInputElement>('#hk-term-input');
  const termHeaderStatus = root.querySelector<HTMLElement>('#hk-term-perimeter');
  const btnTermClose = root.querySelector<HTMLButtonElement>('#hk-term-close');
  const btnTermHelp = root.querySelector<HTMLButtonElement>('#hk-term-help');
  const btnTermCoach = root.querySelector<HTMLButtonElement>('#hk-term-coach');
  const termAdvisorEl = root.querySelector<HTMLDivElement>('#hk-term-advisor');

  const termView = new CyberTerminalView({
    windowEl: termWindowEl,
    outputEl: termOutputEl,
    inputEl: termInput,
    promptEl: termPromptEl,
    titleEl: termTitleEl,
  });

  // Result overlay
  const resultOverlay = root.querySelector<HTMLDivElement>('#hk-result-overlay');
  const resultTitleEl = root.querySelector<HTMLElement>('#hk-result-title');
  const resultGradeEl = root.querySelector<HTMLElement>('#hk-result-grade');
  const resultStyleEl = root.querySelector<HTMLElement>('#hk-result-style');
  const resultDebriefEl = root.querySelector<HTMLElement>('#hk-result-debrief');
  const resultStatsEl = root.querySelector<HTMLElement>('#hk-result-stats');
  const resultSyncBoxEl = root.querySelector<HTMLDivElement>('#hk-result-sync-box');
  const resultSyncTextEl = root.querySelector<HTMLElement>('#hk-result-sync-text');
  const btnRetrySync = root.querySelector<HTMLButtonElement>('#hk-btn-retry-sync');
  const btnNextLevel = root.querySelector<HTMLButtonElement>('#hk-btn-next-level');
  const btnRetryLevel = root.querySelector<HTMLButtonElement>('#hk-btn-retry-level');

  // Boss intro cutscene overlay
  const cutsceneOverlay = root.querySelector<HTMLDivElement>('#hk-boss-cutscene');
  const cutsceneCanvas = root.querySelector<HTMLCanvasElement>('#hk-cutscene-canvas');
  const cutsceneSubtitleEl = root.querySelector<HTMLElement>('#hk-cutscene-subtitle');
  const cutsceneTitleCardEl = root.querySelector<HTMLElement>('#hk-cutscene-title-card');
  const cutsceneProgressEl = root.querySelector<HTMLElement>('#hk-cutscene-progress');
  const btnCutsceneSkip = root.querySelector<HTMLButtonElement>('#hk-cutscene-skip');

  if (!canvas || !codeEditor) {
    throw new Error('HotlineKumir DOM elements missing');
  }

  const renderer = new HotlineCanvasRenderer(canvas, fastAnim);
  const audio = new HotlineAudioSynth(forceMute);
  const bossCutscene = new BossCutscenePlayer({
    overlayEl: cutsceneOverlay,
    canvasEl: cutsceneCanvas,
    subtitleEl: cutsceneSubtitleEl,
    titleCardEl: cutsceneTitleCardEl,
    progressEl: cutsceneProgressEl,
    skipBtnEl: btnCutsceneSkip,
    fastAnim,
    onSfx: (cue) => audio.playSfx(cue),
  });

  const renderPortraits = () => {
    if (briefingPortraitCanvas) {
      renderer.drawPortraitToCanvas(briefingPortraitCanvas, selectedMask);
    }
    if (gbrPortraitCanvas) {
      renderer.drawPortraitToCanvas(gbrPortraitCanvas, 'gbr');
    }
    for (const c of maskPortraitCanvases) {
      const m = c.dataset.maskPortrait as MaskId | undefined;
      if (m) renderer.drawPortraitToCanvas(c, m);
    }
  };
  renderer.onAtlasLoad(renderPortraits);

  const syncCameraButtons = () => {
    const mode = renderer.getCameraState().mode;
    if (btnCamFollow) {
      btnCamFollow.className =
        mode === 'FOLLOW'
          ? 'px-2 py-0.5 text-[11px] font-bold bg-cyan-950 border border-cyan-400 text-cyan-200 hover:bg-cyan-900 rounded-0 cursor-pointer'
          : 'px-2 py-0.5 text-[11px] font-bold bg-slate-900 border border-slate-600 text-slate-300 hover:border-cyan-400 rounded-0 cursor-pointer';
    }
    if (btnCamOverview) {
      btnCamOverview.className =
        mode === 'OVERVIEW'
          ? 'px-2 py-0.5 text-[11px] font-bold bg-pink-950 border border-pink-400 text-pink-200 hover:bg-pink-900 rounded-0 cursor-pointer'
          : 'px-2 py-0.5 text-[11px] font-bold bg-slate-900 border border-slate-600 text-slate-300 hover:border-pink-400 rounded-0 cursor-pointer';
    }
  };

  let currentLevelId = initialLevel;
  let engine = new HotlineGameEngine(currentLevelId, selectedMask, baseSeed);
  let execTimer: ReturnType<typeof setInterval> | null = null;
  let turnClockTimer: ReturnType<typeof setInterval> | null = null;
  let turnClockLeft = engine.getSnapshot().turnTimeMaxSec;
  let missionReported = false;
  let alertReported = false;
  let campaignCompleted = false;
  let levelOverriddenByTest = false;
  let manualLevelSelected = false;
  let selectedArtifactId: string | null = null;
  let knownArtifactIds = new Set<string>();
  let unreadArtifactIds = new Set<string>();
  let inventoryFilter: 'all' | 'documents' | 'thoughts' | 'gear' = 'all';
  let lastCompletedStyle: StyleBadge | null = null;
  let currentBriefingText = engine.getSnapshot().briefingText;
  let hintStageKey = '';
  let hintTier: HintTier = 1;
  let termHintStageKey = '';
  let termHintTier: HintTier = 1;
  let linuxErrorStreak = 0;
  let lastLinuxCmd = '';
  let lastLinuxErr = '';
  let consecutiveTimeouts = 0;
  let motdShownForLevel = false;
  let currentSyncSnapshot: SyncSnapshot = {
    status: 'idle',
    pendingCount: 0,
    message: 'Синхронизация с сервером активна',
  };

  const renderSyncStatus = (sync: SyncSnapshot) => {
    currentSyncSnapshot = sync;

    if (syncBadgeBtn) {
      syncBadgeBtn.title = sync.message;
      if (sync.status === 'offline_queued') {
        syncBadgeBtn.textContent = `⚠️ ОЧЕРЕДЬ (${sync.pendingCount})`;
        syncBadgeBtn.className =
          'px-1.5 py-0.5 text-[11px] font-black bg-red-950 border border-red-400 text-red-200 rounded-0 cursor-pointer shrink-0 animate-pulse';
      } else if (sync.status === 'error') {
        syncBadgeBtn.textContent = '⚠️ НЕТ СВЯЗИ';
        syncBadgeBtn.className =
          'px-1.5 py-0.5 text-[11px] font-black bg-red-950 border border-red-400 text-red-200 rounded-0 cursor-pointer shrink-0';
      } else if (sync.status === 'saving') {
        syncBadgeBtn.textContent = '⏳ СОХР…';
        syncBadgeBtn.className =
          'px-1.5 py-0.5 text-[11px] font-bold bg-cyan-950 border border-cyan-400 text-cyan-200 rounded-0 cursor-pointer shrink-0';
      } else {
        syncBadgeBtn.textContent = '☁️ ОК';
        syncBadgeBtn.className =
          'px-1.5 py-0.5 text-[11px] font-bold bg-slate-900 border border-emerald-500/80 text-emerald-300 rounded-0 cursor-pointer shrink-0';
      }
    }

    const snap = engine.getSnapshot();
    const isVictoryModal = snap.phase === 'EXTRACTION';
    if (resultSyncBoxEl && resultSyncTextEl) {
      if (!isVictoryModal) {
        resultSyncBoxEl.classList.add('hidden');
        if (btnNextLevel) {
          btnNextLevel.disabled = false;
          btnNextLevel.classList.remove('opacity-50', 'cursor-wait');
        }
        return;
      }

      resultSyncBoxEl.classList.remove('hidden');
      resultSyncTextEl.textContent = sync.message;

      if (sync.status === 'saving') {
        resultSyncBoxEl.className =
          'p-2.5 bg-slate-950 border border-cyan-500/80 text-xs flex items-center justify-between gap-2';
        resultSyncTextEl.className = 'text-cyan-200 font-bold';
        btnRetrySync?.classList.add('hidden');
        if (btnNextLevel) {
          btnNextLevel.disabled = true;
          btnNextLevel.classList.add('opacity-50', 'cursor-wait');
        }
      } else if (sync.status === 'offline_queued' || sync.status === 'error') {
        resultSyncBoxEl.className =
          'p-2.5 bg-red-950/90 border border-red-400 text-xs flex items-center justify-between gap-2';
        resultSyncTextEl.className = 'text-red-100 font-bold';
        btnRetrySync?.classList.remove('hidden');
        if (btnNextLevel) {
          btnNextLevel.disabled = false;
          btnNextLevel.classList.remove('opacity-50', 'cursor-wait');
        }
      } else {
        resultSyncBoxEl.className =
          'p-2.5 bg-emerald-950/80 border border-emerald-500 text-xs flex items-center justify-between gap-2';
        resultSyncTextEl.className = 'text-emerald-200 font-bold';
        btnRetrySync?.classList.add('hidden');
        if (btnNextLevel) {
          btnNextLevel.disabled = false;
          btnNextLevel.classList.remove('opacity-50', 'cursor-wait');
        }
      }
    }
  };

  const getCurrentLevelDef = () =>
    HOTLINE_KUMIR_LEVELS.find((l) => l.id === currentLevelId) || HOTLINE_KUMIR_LEVELS[0];

  const showAdvisorBanner = (text: string, tone: 'amber' | 'cyan' | 'emerald' | 'red' | 'pink') => {
    if (!algoAdvisorEl) return;
    const toneMap = {
      amber: 'bg-amber-950/90 border-amber-500 text-amber-200',
      cyan: 'bg-cyan-950/90 border-cyan-500 text-cyan-200',
      emerald: 'bg-emerald-950/95 border-emerald-500 text-emerald-200',
      red: 'bg-red-950/95 border-red-500 text-red-200',
      pink: 'bg-pink-950/95 border-pink-500 text-pink-200',
    };
    algoAdvisorEl.textContent = text;
    algoAdvisorEl.className = `shrink-0 px-2.5 py-1 border-t text-[11px] font-bold rounded-0 ${toneMap[tone]}`;
  };

  const showTermAdvisorBanner = (text: string, tone: 'amber' | 'cyan' | 'pink') => {
    if (!termAdvisorEl) return;
    const toneMap = {
      amber: 'bg-amber-950/90 border-amber-500/80 text-amber-200',
      cyan: 'bg-cyan-950/90 border-cyan-500/80 text-cyan-200',
      pink: 'bg-pink-950/90 border-pink-500/80 text-pink-200',
    };
    termAdvisorEl.textContent = text;
    termAdvisorEl.className = `mb-1 px-2 py-1 border text-[11px] font-bold rounded-0 ${toneMap[tone]}`;
  };

  const renderArtifactContent = (
    container: HTMLElement,
    artifact: InventoryArtifact,
    expanded: boolean,
  ) => {
    container.innerHTML = '';
    const meta = ARTIFACT_KIND_META[artifact.kind] || ARTIFACT_KIND_META.document;

    const headerRow = document.createElement('div');
    headerRow.className = 'flex items-center justify-between gap-1.5 flex-wrap';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'flex items-center gap-1.5 min-w-0 flex-wrap';

    const kindBadge = document.createElement('span');
    kindBadge.className = `px-1.5 py-0.5 text-[9px] font-black tracking-wide rounded-0 shrink-0 ${meta.badgeClass}`;
    kindBadge.textContent = meta.label;
    titleWrap.appendChild(kindBadge);

    if (artifact.required) {
      const reqBadge = document.createElement('span');
      reqBadge.className =
        'px-1 py-0.5 text-[9px] font-black bg-pink-600/90 border border-pink-300 text-white rounded-0 shrink-0';
      reqBadge.textContent = '★ КЛЮЧЕВОЙ';
      titleWrap.appendChild(reqBadge);
    }

    const titleEl = document.createElement('span');
    titleEl.className = expanded
      ? 'text-sm font-black text-amber-100'
      : 'text-[11px] font-black text-amber-100 truncate';
    titleEl.textContent = `${artifact.icon} ${artifact.title}`;
    titleWrap.appendChild(titleEl);

    headerRow.appendChild(titleWrap);

    if (artifact.sourceLabel) {
      const sourceEl = document.createElement('span');
      sourceEl.className = expanded
        ? 'text-[11px] text-slate-400'
        : 'text-[10px] text-slate-400 truncate max-w-full';
      sourceEl.textContent = artifact.sourceLabel;
      headerRow.appendChild(sourceEl);
    }

    container.appendChild(headerRow);

    if (expanded) {
      const metaLine = document.createElement('div');
      metaLine.className = 'text-[11px] text-slate-400';
      const originLabel =
        artifact.origin === 'starter'
          ? 'Стартовое снаряжение'
          : artifact.origin === 'hack'
            ? 'Добыто со взломанного ПК'
            : 'Найдено на объекте';
      metaLine.textContent = `${originLabel} · Такт получения: ${artifact.collectedAtTurn}`;
      container.appendChild(metaLine);
    }

    if (artifact.documentText) {
      const docCard = document.createElement('div');
      docCard.className = expanded
        ? 'bg-black/75 border-l-2 border-amber-400 px-3 py-2 text-xs leading-relaxed text-amber-100 whitespace-pre-line space-y-1'
        : 'bg-black/70 border-l-2 border-amber-400 px-2 py-1 text-[11px] leading-snug text-amber-100 whitespace-pre-line space-y-0.5';

      if (artifact.documentHeader) {
        const docHeaderEl = document.createElement('div');
        docHeaderEl.className = 'text-[10px] font-black tracking-wider text-amber-400 uppercase';
        docHeaderEl.textContent = artifact.documentHeader;
        docCard.appendChild(docHeaderEl);
      }

      const docBodyEl = document.createElement('div');
      docBodyEl.textContent = artifact.documentText;
      docCard.appendChild(docBodyEl);
      container.appendChild(docCard);
    }

    if (artifact.thoughtText) {
      const thoughtCard = document.createElement('div');
      thoughtCard.className = expanded
        ? 'border-l-2 border-pink-400/80 pl-3 py-1 text-xs leading-relaxed italic text-cyan-200 whitespace-pre-line'
        : 'border-l-2 border-pink-400/80 pl-2 py-0.5 text-[11px] leading-snug italic text-cyan-200 whitespace-pre-line';
      thoughtCard.textContent = expanded
        ? `💭 Мысли бойца: ${artifact.thoughtText}`
        : `💭 ${artifact.thoughtText}`;
      container.appendChild(thoughtCard);
    }
  };

  const renderInventoryModal = (snap: WorldSnapshot) => {
    const items = snap.inventory;
    if (inventoryModalCountEl) {
      inventoryModalCountEl.textContent = `${items.length} шт.`;
    }

    if (inventoryFiltersEl) {
      const filterBtns = Array.from(inventoryFiltersEl.querySelectorAll<HTMLButtonElement>('[data-inv-filter]'));
      for (const btn of filterBtns) {
        const active = btn.dataset.invFilter === inventoryFilter;
        btn.className = active
          ? 'px-2 py-1 text-[11px] font-black bg-amber-900/90 border border-cyan-300 text-amber-50 rounded-0 cursor-pointer'
          : 'px-2 py-1 text-[11px] font-bold bg-slate-900 border border-slate-700 text-slate-300 hover:border-amber-400 rounded-0 cursor-pointer';
      }
    }

    const filtered = items.filter((item) => {
      if (inventoryFilter === 'all') return true;
      const meta = ARTIFACT_KIND_META[item.kind] || ARTIFACT_KIND_META.document;
      return meta.filterGroup === inventoryFilter;
    });

    if (inventoryModalListEl) {
      inventoryModalListEl.innerHTML = '';
      if (filtered.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'p-3 text-xs text-slate-400 border border-slate-800 bg-slate-950/60';
        emptyEl.textContent = 'В этой категории пока нет артефактов.';
        inventoryModalListEl.appendChild(emptyEl);
      } else {
        for (const item of filtered) {
          const meta = ARTIFACT_KIND_META[item.kind] || ARTIFACT_KIND_META.document;
          const isActive = item.id === selectedArtifactId;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.artifactId = item.id;
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
          btn.className = `w-full text-left px-2.5 py-2 rounded-0 cursor-pointer flex items-center justify-between gap-2 ${
            isActive ? meta.slotActiveClass : meta.slotIdleClass
          }`;

          const leftWrap = document.createElement('div');
          leftWrap.className = 'min-w-0 flex items-center gap-2';

          const iconSpan = document.createElement('span');
          iconSpan.className = 'text-sm shrink-0';
          iconSpan.textContent = item.icon;
          leftWrap.appendChild(iconSpan);

          const textWrap = document.createElement('div');
          textWrap.className = 'min-w-0';

          const nameDiv = document.createElement('div');
          nameDiv.className = 'text-xs font-bold truncate';
          nameDiv.textContent = item.title;
          textWrap.appendChild(nameDiv);

          const subDiv = document.createElement('div');
          subDiv.className = 'text-[10px] opacity-80 truncate';
          subDiv.textContent = `${meta.label}${item.sourceLabel ? ` · ${item.sourceLabel}` : ''}`;
          textWrap.appendChild(subDiv);

          leftWrap.appendChild(textWrap);
          btn.appendChild(leftWrap);

          if (unreadArtifactIds.has(item.id)) {
            const dot = document.createElement('span');
            dot.className = 'w-2 h-2 bg-pink-400 shrink-0';
            btn.appendChild(dot);
          }

          inventoryModalListEl.appendChild(btn);
        }
      }
    }

    if (inventoryModalViewerEl) {
      const selected =
        filtered.find((item) => item.id === selectedArtifactId) ||
        items.find((item) => item.id === selectedArtifactId) ||
        filtered[0] ||
        items[0];
      if (selected) {
        renderArtifactContent(inventoryModalViewerEl, selected, true);
      } else {
        inventoryModalViewerEl.innerHTML = '';
        inventoryModalViewerEl.textContent = 'Инвентарь пуст.';
      }
    }
  };

  const syncInventoryButtonBadge = (snap: WorldSnapshot) => {
    const items = snap.inventory;
    if (inventoryCountEl) {
      inventoryCountEl.textContent = `${items.length} · ${snap.inspectedCount}/${snap.interactables.length}`;
    }
    const hasUnread = unreadArtifactIds.size > 0;
    if (inventoryUnreadDotEl) {
      inventoryUnreadDotEl.classList.toggle('hidden', !hasUnread);
    }
    if (btnOpenInventory) {
      btnOpenInventory.className = hasUnread
        ? 'px-2 py-1 text-[11px] font-black bg-amber-900/95 hover:bg-amber-800 text-amber-100 border-2 border-pink-400 rounded-0 cursor-pointer flex items-center gap-1.5'
        : 'px-2 py-1 text-[11px] font-bold bg-amber-950/90 hover:bg-amber-900 text-amber-200 border border-amber-400/80 rounded-0 cursor-pointer flex items-center gap-1.5';
    }
  };

  const renderInventoryPanel = (snap: WorldSnapshot) => {
    const items = snap.inventory;
    const isInitialBootstrap = knownArtifactIds.size === 0;
    let newlyAddedNonStarterId: string | null = null;

    for (const item of items) {
      if (!knownArtifactIds.has(item.id)) {
        knownArtifactIds.add(item.id);
        if (!isInitialBootstrap) {
          unreadArtifactIds.add(item.id);
          if (item.origin !== 'starter') {
            newlyAddedNonStarterId = item.id;
          }
        }
      }
    }

    if (newlyAddedNonStarterId) {
      selectedArtifactId = newlyAddedNonStarterId;
    } else if (!selectedArtifactId || !items.some((item) => item.id === selectedArtifactId)) {
      selectedArtifactId = items[0]?.id ?? null;
    }

    const modalOpen = Boolean(inventoryOverlay && !inventoryOverlay.classList.contains('hidden'));
    if (modalOpen && selectedArtifactId) {
      unreadArtifactIds.delete(selectedArtifactId);
    }

    syncInventoryButtonBadge(snap);

    if (modalOpen) {
      renderInventoryModal(snap);
    }
  };

  const openInventoryModal = () => {
    const snap = engine.getSnapshot();
    if (selectedArtifactId) {
      unreadArtifactIds.delete(selectedArtifactId);
    }
    syncInventoryButtonBadge(snap);
    renderInventoryModal(snap);
    if (inventoryOverlay) {
      inventoryOverlay.classList.remove('hidden');
      inventoryOverlay.classList.add('flex');
    }
  };

  const closeInventoryModal = () => {
    if (inventoryOverlay) {
      inventoryOverlay.classList.add('hidden');
      inventoryOverlay.classList.remove('flex');
    }
    codeEditor.focus();
  };

  const stopExecutionLoop = () => {
    if (execTimer !== null) {
      clearInterval(execTimer);
      execTimer = null;
    }
  };

  const stopTurnClock = () => {
    if (turnClockTimer !== null) {
      clearInterval(turnClockTimer);
      turnClockTimer = null;
    }
  };

  const syncGutter = (activeLine: number | null) => {
    if (!gutterEl) return;
    const lines = codeEditor.value.split('\n').length;
    const out: string[] = [];
    for (let i = 1; i <= lines; i++) {
      out.push(activeLine === i ? `▶${String(i).padStart(2, ' ')}` : ` ${String(i).padStart(2, ' ')}`);
    }
    gutterEl.textContent = out.join('\n');
    if (activeLineEl) {
      activeLineEl.textContent = activeLine ? `Строка: ${activeLine}` : 'Готов';
    }
  };

  const renderHelpSections = (targetSectionId: string | null) => {
    if (!helpContentEl) return;
    helpContentEl.innerHTML = '';
    for (const sec of KUMIR_HELP_SECTIONS) {
      const card = document.createElement('section');
      card.dataset.helpSection = sec.id;
      const isTarget = targetSectionId === sec.id;
      card.className = `bg-[#090414] border ${isTarget ? 'border-amber-400 ring-1 ring-amber-400' : sec.accent.split(' ')[1] || 'border-slate-700'} p-3 space-y-2 rounded-0`;

      const heading = document.createElement('h3');
      heading.className = `text-xs font-black uppercase ${sec.accent.split(' ')[0] || 'text-cyan-300'}`;
      heading.textContent = sec.title;
      card.appendChild(heading);

      const list = document.createElement('div');
      list.className = 'space-y-1.5';
      for (const entry of sec.entries) {
        const row = document.createElement('div');
        row.className = 'border-t border-slate-800/80 pt-1.5 first:border-t-0 first:pt-0';
        const syn = document.createElement('div');
        syn.className = 'font-bold text-cyan-200';
        syn.textContent = entry.syntax;
        const desc = document.createElement('div');
        desc.className = 'text-[11px] text-slate-300';
        desc.textContent = entry.desc;
        row.appendChild(syn);
        row.appendChild(desc);
        if (entry.example) {
          const ex = document.createElement('pre');
          ex.className = 'mt-1 px-2 py-1 bg-black border border-slate-800 text-[11px] text-emerald-300 whitespace-pre-wrap';
          ex.textContent = entry.example;
          row.appendChild(ex);
        }
        list.appendChild(row);
      }
      card.appendChild(list);
      helpContentEl.appendChild(card);
    }

    if (targetSectionId) {
      const targetEl = helpContentEl.querySelector<HTMLElement>(`[data-help-section="${targetSectionId}"]`);
      targetEl?.scrollIntoView?.({ block: 'start' });
    } else {
      helpContentEl.scrollTop = 0;
    }
  };

  const openHelpModal = (topic?: string) => {
    const targetId = resolveHelpSectionId(topic);
    renderHelpSections(targetId);
    if (helpOverlay) {
      helpOverlay.classList.remove('hidden');
      helpOverlay.classList.add('flex');
    }
  };

  const closeHelpModal = () => {
    if (helpOverlay) {
      helpOverlay.classList.add('hidden');
      helpOverlay.classList.remove('flex');
    }
    codeEditor.focus();
  };

  const syncTerminalHeader = (snap: WorldSnapshot) => {
    const prompt = engine.getLinuxEngine().getPrompt();
    termView.setPrompt(prompt);
    termView.setTitle(`${prompt.replace(/>$/, '')} — bash`);
    if (termHeaderStatus) {
      const activeCams = snap.cameras.filter((c) => c.enabled).length;
      const activeLasers = snap.lasers.filter((l) => l.enabled).length;
      const etaLabel = snap.gbrSpawned
        ? 'БРИГАДА В ЗДАНИИ!'
        : snap.alarmTriggered
          ? `БРИГАДА ETA: ${snap.gbrEtaTurns} ход.`
          : 'БРИГАДА: НА БАЗЕ';
      termHeaderStatus.textContent = `КАМЕРЫ: ${activeCams} | ЛАЗЕРЫ: ${activeLasers} | IDS ШУМ: ${snap.idsNoise}/${snap.idsMaxNoise} | ${etaLabel}`;
    }
  };

  const openTerminalModal = () => {
    engine.enterTerminal();
    const snap = engine.getSnapshot();
    const lvlDef = getCurrentLevelDef();
    if (termOverlay) {
      termOverlay.classList.remove('hidden');
      termOverlay.classList.add('flex');
    }
    syncTerminalHeader(snap);
    if (termOutputEl && termOutputEl.childElementCount === 0) {
      termView.appendLine(
        '// terminal://linux-sandbox — сессия открыта. Введите «man» или «help» для руководства по командам.',
        'info',
        'ct-boot'
      );
    }
    if (!motdShownForLevel && lvlDef.linuxConfig.motd) {
      termView.appendLine(lvlDef.linuxConfig.motd, 'accent');
      motdShownForLevel = true;
    }
    termHintTier = 1;
    termHintStageKey = '';
    if (termAdvisorEl) termAdvisorEl.classList.add('hidden');
    setTimeout(() => termView.focus(), 20);
    updateUi(snap, []);
  };

  const closeTerminalModal = () => {
    if (termOverlay) {
      termOverlay.classList.add('hidden');
      termOverlay.classList.remove('flex');
    }
    const snap = engine.exitTerminal();
    updateUi(snap, []);
    codeEditor.focus();
  };

  const showResultModal = (snap: WorldSnapshot) => {
    stopExecutionLoop();
    stopTurnClock();
    if (!resultOverlay) return;
    resultOverlay.classList.remove('hidden');
    resultOverlay.classList.add('flex');

    if (snap.phase === 'MISSION_KO') {
      if (resultTitleEl) resultTitleEl.textContent = 'БОЕЦ ОГЛУШЁН БРИГАДОЙ СИНДИКАТА';
      if (resultGradeEl) resultGradeEl.textContent = 'KO';
      if (resultStyleEl) resultStyleEl.textContent = 'ПОРАЖЕНИЕ';
      if (resultDebriefEl) {
        resultDebriefEl.textContent = '';
        resultDebriefEl.classList.add('hidden');
      }
      if (resultStatsEl) {
        resultStatsEl.textContent =
          'Бойцы враждующего синдиката перехватили тебя. Нажми [R] или «Повторить» для мгновенного перезапуска сцены!';
      }
      if (btnNextLevel) btnNextLevel.classList.add('hidden');
      renderSyncStatus(currentSyncSnapshot);
      return;
    }

    const res = snap.lastResult;
    if (!res) return;
    lastCompletedStyle = res.styleBadge;
    const lvlDef = HOTLINE_KUMIR_LEVELS.find((l) => l.id === res.levelId);
    if (resultTitleEl) resultTitleEl.textContent = `МИССИЯ ${res.levelId} ВЫПОЛНЕНА`;
    if (resultGradeEl) resultGradeEl.textContent = res.grade;
    if (resultStyleEl) {
      const styleMap = {
        GHOST: 'ПРИЗРАК (GHOST)',
        ESCAPE: 'СПРИНТЕР (ESCAPE)',
        COMBAT: 'ВЫШИБАЛА (COMBAT)',
      };
      resultStyleEl.textContent = styleMap[res.styleBadge];
    }
    if (resultDebriefEl) {
      const debrief = lvlDef?.debriefings?.[res.styleBadge] || '';
      if (debrief) {
        resultDebriefEl.textContent = debrief;
        resultDebriefEl.classList.remove('hidden');
      } else {
        resultDebriefEl.classList.add('hidden');
      }
    }
    if (resultStatsEl) {
      const radioText =
        res.cleanRadioBudget === null
          ? `${res.radioTransmissions} (без лимита)`
          : `${res.radioTransmissions}/${res.cleanRadioBudget}`;
      const contractText = res.algoContractCompleted
        ? '<span class="text-emerald-300 font-bold">ВЫПОЛНЕН ✓</span>'
        : '<span class="text-amber-300">не выполнен (для ранга S требуется выполнить заказ)</span>';
      resultStatsEl.innerHTML = [
        `Счёт: <strong class="text-cyan-300">${res.score}</strong>`,
        `Строк кода (LOC): <strong class="text-white">${res.locCount}</strong> (норма ≤ ${res.parLoc}) | Эфир: <strong class="text-white">${radioText}</strong>`,
        `Заказ Старшего: ${contractText}`,
        `Команд Linux: <strong class="text-white">${res.linuxCommandsCount}</strong>`,
        `Циклы: ${res.usedLoops ? 'ДА' : 'нет'} | Ветвления: ${res.usedConditions ? 'ДА' : 'нет'} | Алг: ${res.usedSubprograms ? 'ДА' : 'нет'}`,
      ].join('<br/>');
    }
    if (btnNextLevel) {
      if (res.levelId < 6) {
        btnNextLevel.classList.remove('hidden');
      } else {
        btnNextLevel.classList.add('hidden');
      }
    }
    renderSyncStatus(currentSyncSnapshot);
  };

  const playEventsAudio = (events: WorldEvent[]) => {
    for (const ev of events) {
      if (ev.type === 'ROBOT_MOVED') audio.playSfx('step');
      else if (ev.type === 'ROBOT_DASHED' || ev.type === 'DECOY_THROWN' || ev.type === 'PLAYER_DODGE')
        audio.playSfx('dash');
      else if (ev.type === 'TILE_PAINTED') audio.playSfx('paint');
      else if (ev.type === 'DOOR_BROKEN') audio.playSfx('door_breach');
      else if (ev.type === 'ENEMY_STUNNED' || ev.type === 'ENEMY_OFFLINE' || ev.type === 'ENEMY_SHIELD_BROKEN')
        audio.playSfx('strike');
      else if (ev.type === 'PLAYER_SHOT') audio.playSfx('gunshot');
      else if (ev.type === 'PLAYER_RELOAD') audio.playSfx('reload');
      else if (ev.type === 'KNIFE_SLASH') audio.playSfx('knife_slash');
      else if (ev.type === 'BOSS_SHIELD_BLOCK') audio.playSfx('ricochet');
      else if (ev.type === 'BOSS_HIT' || ev.type === 'PYLON_DESTROYED') audio.playSfx('strike');
      else if (ev.type === 'BOSS_FIRE') audio.playSfx('boss_fire');
      else if (ev.type === 'BOSS_CHARGE') audio.playSfx('boss_charge');
      else if (ev.type === 'BOSS_PHASE_SHIFT' || ev.type === 'BOSS_STAGGER' || ev.type === 'BOSS_DEFEATED')
        audio.playSfx('boss_phase');
      else if (ev.type === 'ALERT_TRIGGERED' || ev.type === 'GBR_ARRIVED') audio.playSfx('alarm');
      else if (ev.type === 'TERMINAL_HACKED' || ev.type === 'DOOR_OPENED' || ev.type === 'OBJECT_INSPECTED')
        audio.playSfx('terminal_ok');
      else if (ev.type === 'WALL_CRASH' || ev.type === 'PLAYER_KO') audio.playSfx('error');
      else if (ev.type === 'EXTRACTION') audio.playSfx('victory');
    }
  };

  const updateUi = (snap: WorldSnapshot, events: WorldEvent[] = []) => {
    renderer.renderSnapshot(snap, events);
    if (snap.isBossLevel && snap.boss) {
      audio.setBossPhase(snap.boss.phase);
    }
    audio.setMood(snap.audioMood);
    audio.setTerminalMuffled(snap.phase === 'TERMINAL_HACK');
    const tension =
      snap.phase === 'GBR_BREACH_COMBAT' || snap.phase === 'BOSS_COMBAT'
        ? snap.boss && snap.boss.phase >= 2
          ? 1
          : 0.75
        : snap.alarmTriggered && snap.gbrEtaMaxTurns > 0
          ? Math.min(1, Math.max(0, 1 - snap.gbrEtaTurns / snap.gbrEtaMaxTurns))
          : 0;
    audio.setTension(tension);
    playEventsAudio(events);
    if (events.some((ev) => ev.type === 'PLAYER_KO')) {
      audio.triggerTapeStop();
    }

    syncGutter(snap.activeLine);

    if (maskLabelEl) maskLabelEl.textContent = MASK_INFO[snap.mask].name;
    if (hpBadgeEl) hpBadgeEl.textContent = `ЗДОРОВЬЕ: ${snap.player.hp}`;
    if (idsBadgeEl) idsBadgeEl.textContent = `IDS: ${snap.idsNoise}/${snap.idsMaxNoise}`;
    if (radioBudgetEl) {
      if (snap.cleanRadioBudget === null) {
        radioBudgetEl.textContent = 'ЭФИР: ∞';
        radioBudgetEl.className =
          'px-1.5 py-0.5 text-[10px] font-bold bg-slate-950 border border-cyan-700 text-cyan-300 rounded-0 shrink-0';
      } else {
        radioBudgetEl.textContent = `ЭФИР: ${snap.radioTransmissions}/${snap.cleanRadioBudget}`;
        radioBudgetEl.className =
          snap.radioTransmissions > snap.cleanRadioBudget
            ? 'px-1.5 py-0.5 text-[10px] font-bold bg-red-950 border border-red-500 text-red-300 rounded-0 shrink-0'
            : snap.radioTransmissions === snap.cleanRadioBudget
              ? 'px-1.5 py-0.5 text-[10px] font-bold bg-amber-950 border border-amber-500 text-amber-300 rounded-0 shrink-0'
              : 'px-1.5 py-0.5 text-[10px] font-bold bg-slate-950 border border-cyan-700 text-cyan-300 rounded-0 shrink-0';
      }
    }
    if (btnMute) btnMute.textContent = audio.isMuted() ? '🔇 ЗВУК: ВЫКЛ' : '🔊 ЗВУК: ВКЛ';
    if (trackLabelEl) trackLabelEl.textContent = audio.getAudioState().trackTitle;

    if (turnTimerEl) {
      turnTimerEl.textContent = `${String(Math.max(0, Math.ceil(turnClockLeft))).padStart(2, '0')}с`;
      turnTimerEl.className =
        turnClockLeft <= 5
          ? 'px-2 py-0.5 font-mono text-base font-black bg-red-950 border-2 border-red-500 text-red-400 rounded-0'
          : snap.alarmTriggered
            ? 'px-2 py-0.5 font-mono text-base font-black bg-pink-950 border-2 border-pink-500 text-pink-300 rounded-0'
            : 'px-2 py-0.5 font-mono text-base font-black bg-slate-950 border-2 border-cyan-400 text-cyan-300 rounded-0';
    }

    if (phaseBadgeEl) {
      const map: Record<WorldSnapshot['phase'], string> = {
        BRIEFING: 'БРИФИНГ',
        STEALTH: 'СТЕЛС',
        TERMINAL_HACK: 'LINUX ВЗЛОМ',
        ALERT_DISPATCH: 'ТРЕВОГА: БРИГАДА В ПУТИ',
        ESCAPE_RACE: 'УХОД ОТ БРИГАДЫ',
        GBR_BREACH_COMBAT: 'БОЙ С БРИГАДОЙ',
        BOSS_COMBAT: 'БОЙ С БОССОМ',
        EXTRACTION: 'ЭВАКУАЦИЯ',
        MISSION_KO: 'НОКАУТ',
      };
      phaseBadgeEl.textContent = map[snap.phase];
      phaseBadgeEl.className =
        snap.phase === 'GBR_BREACH_COMBAT' || snap.phase === 'BOSS_COMBAT' || snap.phase === 'MISSION_KO'
          ? 'px-2 py-0.5 text-xs font-mono font-bold bg-red-600 text-white border border-red-300 rounded-0'
          : snap.alarmTriggered
            ? 'px-2 py-0.5 text-xs font-mono font-bold bg-pink-600 text-white border border-pink-300 rounded-0'
            : 'px-2 py-0.5 text-xs font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-500 rounded-0';
    }

    if (bossBarEl) {
      if (snap.isBossLevel && snap.boss) {
        bossBarEl.classList.remove('hidden');
        const b = snap.boss;
        if (bossNameEl) bossNameEl.textContent = b.name.toUpperCase();
        if (bossPhaseEl) bossPhaseEl.textContent = `ФАЗА ${b.phase}/3`;
        const hpPct = Math.max(0, Math.min(100, Math.round((b.hp / Math.max(1, b.maxHp)) * 100)));
        if (bossHpFillEl) bossHpFillEl.style.width = `${hpPct}%`;
        if (bossHpTextEl) bossHpTextEl.textContent = `${b.hp}/${b.maxHp} HP`;
        if (bossStanceEl) {
          const stanceText =
            b.hp <= 0 || b.stance === 'DEFEATED'
              ? 'ПОВЕРЖЕН ✓'
              : b.stance === 'STAGGERED'
                ? 'ОГЛУШЁН — НОЖ (3×)!'
                : b.stance === 'OVERHEAT'
                  ? 'ПЕРЕГРЕВ — БЕЙ!'
                  : b.stance === 'CHARGE_TELEGRAPH'
                    ? 'ТАРАН — УВОРОТ К КОЛОННЕ!'
                    : b.shieldActive
                      ? 'ЩИТ + ЗАЛП'
                      : 'ЗАЛП (ЩИТ СНЯТ)';
          bossStanceEl.textContent = stanceText;
          bossStanceEl.className =
            b.stance === 'STAGGERED' || b.stance === 'OVERHEAT'
              ? 'px-2 py-0.5 text-[11px] font-black bg-amber-950 border border-amber-400 text-amber-200 rounded-0'
              : b.hp <= 0
                ? 'px-2 py-0.5 text-[11px] font-black bg-emerald-950 border border-emerald-400 text-emerald-300 rounded-0'
                : 'px-2 py-0.5 text-[11px] font-black bg-slate-900 border border-red-400 text-red-200 rounded-0';
        }
        if (ammoBadgeEl) {
          ammoBadgeEl.textContent = `🔫 ${snap.player.ammo}/${snap.player.maxAmmo}`;
          ammoBadgeEl.className =
            snap.player.ammo > 0
              ? 'px-2 py-0.5 text-[11px] font-bold bg-slate-950 border border-cyan-400 text-cyan-200 rounded-0'
              : 'px-2 py-0.5 text-[11px] font-bold bg-red-950 border border-red-400 text-red-200 rounded-0';
        }
        if (dodgeBadgeEl) {
          dodgeBadgeEl.textContent =
            snap.player.dodgeCooldown === 0
              ? '💨 УВОРОТ: ГОТОВ'
              : `💨 УВОРОТ: КД ${snap.player.dodgeCooldown}`;
          dodgeBadgeEl.className =
            snap.player.dodgeCooldown === 0
              ? 'px-2 py-0.5 text-[11px] font-bold bg-slate-950 border border-emerald-400 text-emerald-300 rounded-0'
              : 'px-2 py-0.5 text-[11px] font-bold bg-slate-900 border border-amber-500 text-amber-300 rounded-0';
        }
      } else {
        bossBarEl.classList.add('hidden');
      }
    }

    if (etaTrackerEl && etaTextEl) {
      if (snap.alarmTriggered || snap.gbrSpawned) {
        etaTrackerEl.classList.remove('hidden');
        etaTextEl.textContent = snap.gbrSpawned
          ? `БРИГАДА СИНДИКАТА ПРОРВАЛАСЬ ЧЕРЕЗ ГЛАВНЫЙ ВХОД! УХОДИ ЧЕРЕЗ ${snap.exitLabel.toUpperCase()}`
          : `БРИГАДА СИНДИКАТА ПРИБУДЕТ ЧЕРЕЗ: ${snap.gbrEtaTurns} ХОД. (${snap.gbrEtaSec} С)`;
        const progressIdx = snap.gbrSpawned
          ? 4
          : Math.min(3, Math.max(0, Math.floor(((snap.gbrEtaMaxTurns - snap.gbrEtaTurns) / Math.max(1, snap.gbrEtaMaxTurns)) * 4)));
        if (gbrVanMarkerEl) {
          const pct = snap.gbrSpawned
            ? 85
            : Math.min(
                82,
                Math.max(
                  4,
                  Math.round(((snap.gbrEtaMaxTurns - snap.gbrEtaTurns) / Math.max(1, snap.gbrEtaMaxTurns)) * 82)
                )
              );
          gbrVanMarkerEl.style.left = `${pct}%`;
        }
        etaSegs.forEach((seg, idx) => {
          seg.className =
            idx <= progressIdx
              ? 'px-1.5 py-0.5 text-[10px] font-mono font-bold bg-red-600 text-white border border-red-300 rounded-0'
              : 'px-1.5 py-0.5 text-[10px] font-mono bg-slate-900 text-slate-400 border border-slate-700 rounded-0';
        });
      } else {
        etaTrackerEl.classList.add('hidden');
        if (gbrVanMarkerEl) gbrVanMarkerEl.style.left = '0%';
      }
    }

    if (campaignBadgeEl) {
      if (campaignCompleted) campaignBadgeEl.classList.remove('hidden');
      else campaignBadgeEl.classList.add('hidden');
    }

    if (statusObjEl) {
      if (snap.isBossLevel && snap.boss) {
        const b = snap.boss;
        const bossTxt =
          b.hp <= 0 ? 'БОСС: ПОВЕРЖЕН ✓' : `БОСС: ${b.hp}/${b.maxHp} HP (ФАЗА ${b.phase}/3)`;
        const weaponTxt = `ПАТРОНЫ: ${snap.player.ammo}/${snap.player.maxAmmo}`;
        const exitTxt = snap.exitUnlocked ? `${snap.exitLabel}: ОТКРЫТ` : 'БОРТ: ЗАБЛОКИРОВАН';
        statusObjEl.textContent = `${bossTxt}  |  ${weaponTxt}  |  ${exitTxt}`;
      } else {
        const hackTxt = snap.hackCompleted ? 'ПК: ВЗЛОМАН ✓' : 'ПК: ЗАКРЫТ';
        const paintTxt = `УЗЛЫ (*): ${snap.paintedCount}/${snap.requiredPaintCount}`;
        const exitTxt = snap.exitUnlocked ? `${snap.exitLabel}: ОТКРЫТ` : 'ВЫХОД: ЗАБЛОКИРОВАН';
        statusObjEl.textContent = `${hackTxt}  |  ${paintTxt}  |  ${exitTxt}`;
      }
    }

    if (missionDescEl) {
      missionDescEl.textContent = currentBriefingText || snap.briefingText;
    }

    if (missionObjectivesEl) {
      missionObjectivesEl.innerHTML = '';
      const rows: Array<{ done: boolean; text: string; tone?: string }> = [];
      if (snap.isBossLevel && snap.boss) {
        const defeated = snap.boss.hp <= 0;
        rows.push({
          done: defeated,
          text: defeated
            ? `✓ ${snap.boss.name} повержен`
            : `○ Победить босса (${snap.boss.hp}/${snap.boss.maxHp} HP, фаза ${snap.boss.phase}/3) — «выстрел», «нож», «уворот»`,
          tone: 'text-red-300',
        });
      } else {
        rows.push(
          {
            done: snap.hackCompleted,
            text: snap.hackCompleted
              ? `✓ ${snap.terminalTaskLabel}`
              : `○ ${snap.terminalTaskLabel} («подключиться»)`,
          },
          {
            done: snap.paintedCount >= snap.requiredPaintCount,
            text:
              snap.paintedCount >= snap.requiredPaintCount
                ? `✓ ${snap.relayLabel}: ${snap.paintedCount}/${snap.requiredPaintCount}`
                : `○ ${snap.relayLabel}: ${snap.paintedCount}/${snap.requiredPaintCount} — «пометить» (${snap.relayPurpose})`,
          }
        );
      }
      if (snap.interactables.length > 0) {
        const reqDone =
          snap.requiredInteractableCount > 0 &&
          snap.interactables.filter((i) => i.required && i.inspected).length >= snap.requiredInteractableCount;
        rows.push({
          done: reqDone,
          text:
            snap.requiredInteractableCount > 0
              ? `${reqDone ? '✓' : '○'} Найти ключевые артефакты [?]: ${snap.interactables.filter((i) => i.required && i.inspected).length}/${snap.requiredInteractableCount} («осмотреть»)`
              : `• Объекты и артефакты [?]: ${snap.inspectedCount}/${snap.interactables.length} («осмотреть»)`,
          tone: 'text-amber-300',
        });
      }
      rows.push({
        done: snap.exitUnlocked && snap.phase === 'EXTRACTION',
        text: snap.exitUnlocked
          ? `✓ ${snap.exitLabel} открыт — двигайся к эвакуации`
          : `○ ${snap.exitLabel} откроется после выполнения целей`,
      });
      rows.push({
        done: snap.algoContractCompleted,
        text: snap.algoContractCompleted ? `✓ ${snap.algoContractLabel}` : `★ ${snap.algoContractLabel}`,
        tone: snap.algoContractRequiredForS ? 'text-pink-300' : 'text-amber-300',
      });
      for (const r of rows) {
        const li = document.createElement('li');
        li.className = r.done ? 'text-emerald-300 font-bold' : r.tone || 'text-slate-300';
        li.textContent = r.text;
        missionObjectivesEl.appendChild(li);
      }
    }

    renderInventoryPanel(snap);

    if (algoAdvisorEl && events.length > 0) {
      const interceptEv = events.find((ev) => ev.type === 'RADIO_INTERCEPT');
      const perkEv = events.find((ev) => ev.type === 'ALGO_PERK');
      const bossEv = events.find(
        (ev) =>
          (ev.type === 'BOSS_PHASE_SHIFT' ||
            ev.type === 'BOSS_STAGGER' ||
            ev.type === 'BOSS_DEFEATED' ||
            ev.type === 'PYLON_DESTROYED' ||
            ev.type === 'BOSS_SHIELD_BLOCK') &&
          Boolean(ev.label)
      );
      const relayEv = events.find((ev) => ev.type === 'TILE_PAINTED' && Boolean(ev.label));
      const timeoutEv = events.find((ev) => ev.type === 'TURN_TIMEOUT');
      if (timeoutEv) {
        consecutiveTimeouts++;
      }
      if (interceptEv && interceptEv.label) {
        showAdvisorBanner(interceptEv.label, 'red');
      } else if (bossEv && bossEv.label) {
        showAdvisorBanner(
          bossEv.label,
          bossEv.type === 'BOSS_DEFEATED' || bossEv.type === 'BOSS_STAGGER' || bossEv.type === 'PYLON_DESTROYED'
            ? 'emerald'
            : bossEv.type === 'BOSS_PHASE_SHIFT'
              ? 'red'
              : 'amber'
        );
      } else if (perkEv && perkEv.label) {
        showAdvisorBanner(perkEv.label, 'emerald');
      } else if (relayEv && relayEv.label) {
        showAdvisorBanner(relayEv.label, 'emerald');
      } else if (timeoutEv && consecutiveTimeouts >= 2) {
        const hint = getContextualHint(snap, getCurrentLevelDef(), 1);
        showAdvisorBanner(hint.text, hint.tone);
      }
    }

    if (errorBox) {
      if (snap.lastError) {
        errorBox.textContent = snap.lastError.messageRu;
        errorBox.classList.remove('hidden');
      } else if (!errorBox.textContent?.includes('Вставка отключена')) {
        errorBox.classList.add('hidden');
      }
    }

    syncTerminalHeader(snap);

    if (snap.alarmTriggered && !alertReported) {
      alertReported = true;
      hooks.onAlertTriggered?.(snap.levelId, snap.alarmReason || 'Тревога периметра');
    }

    if (snap.phase === 'EXTRACTION' && snap.lastResult) {
      if (snap.lastResult.levelId >= 6) {
        campaignCompleted = true;
      }
      if (!missionReported) {
        missionReported = true;
        hooks.onMissionComplete?.(snap.lastResult, snap);
      }
      showResultModal(snap);
    } else if (snap.phase === 'MISSION_KO') {
      showResultModal(snap);
    }
  };

  const resetTurnClock = () => {
    const snap = engine.getSnapshot();
    turnClockLeft = snap.turnTimeMaxSec;
  };

  const startTurnClockLoop = () => {
    stopTurnClock();
    turnClockTimer = setInterval(() => {
      const snap = engine.getSnapshot();
      if (
        snap.phase === 'BRIEFING' ||
        snap.phase === 'EXTRACTION' ||
        snap.phase === 'MISSION_KO' ||
        execTimer !== null ||
        (helpOverlay && !helpOverlay.classList.contains('hidden')) ||
        (termOverlay && !termOverlay.classList.contains('hidden'))
      ) {
        return;
      }
      turnClockLeft -= 1;
      if (turnClockLeft <= 0) {
        const timeoutRes = engine.handleTurnTimeout();
        resetTurnClock();
        updateUi(timeoutRes.snapshot, timeoutRes.events);
      } else if (turnTimerEl) {
        turnTimerEl.textContent = `${String(Math.ceil(turnClockLeft)).padStart(2, '0')}с`;
      }
    }, 1000);
  };

  const loadLevel = (levelId: number, mask: MaskId, showBriefing = true, persistChange = true) => {
    bossCutscene.cancel();
    stopExecutionLoop();
    stopTurnClock();
    currentLevelId = levelId;
    selectedMask = mask;
    missionReported = false;
    alertReported = false;
    selectedArtifactId = null;
    knownArtifactIds.clear();
    unreadArtifactIds.clear();
    inventoryFilter = 'all';
    hintStageKey = '';
    hintTier = 1;
    termHintStageKey = '';
    termHintTier = 1;
    linuxErrorStreak = 0;
    lastLinuxCmd = '';
    lastLinuxErr = '';
    consecutiveTimeouts = 0;
    motdShownForLevel = false;
    engine = new HotlineGameEngine(levelId, mask, baseSeed + levelId);
    const lvlDef = HOTLINE_KUMIR_LEVELS.find((l) => l.id === levelId) || HOTLINE_KUMIR_LEVELS[0];
    currentBriefingText =
      lvlDef.briefingAdaptive && lastCompletedStyle
        ? lastCompletedStyle === 'GHOST'
          ? lvlDef.briefingAdaptive.afterGhost
          : lvlDef.briefingAdaptive.afterAlert
        : lvlDef.briefingText;

    if (levelBadgeEl) levelBadgeEl.textContent = `Ур.${lvlDef.id}/6: ${lvlDef.title}`;
    if (btnHint) btnHint.textContent = '📻 СОВЕТ 1/3';
    codeEditor.value = lvlDef.starterCode;
    if (algoAdvisorEl) {
      algoAdvisorEl.textContent = '';
      algoAdvisorEl.classList.add('hidden');
    }
    if (termAdvisorEl) {
      termAdvisorEl.textContent = '';
      termAdvisorEl.classList.add('hidden');
    }
    termView.clear();
    closeLinuxHelpModal('hk-term-help-overlay');
    if (termOverlay) {
      termOverlay.classList.add('hidden');
      termOverlay.classList.remove('flex');
    }
    if (helpOverlay) {
      helpOverlay.classList.add('hidden');
      helpOverlay.classList.remove('flex');
    }
    if (inventoryOverlay) {
      inventoryOverlay.classList.add('hidden');
      inventoryOverlay.classList.remove('flex');
    }
    if (resultOverlay) {
      resultOverlay.classList.add('hidden');
      resultOverlay.classList.remove('flex');
    }

    resetTurnClock();
    if (persistChange) {
      hooks.onLevelChange?.(levelId, mask);
    }

    if (briefingOverlay && showBriefing) {
      briefingOverlay.classList.remove('hidden');
      briefingOverlay.classList.add('flex');
      if (briefingTitleEl) briefingTitleEl.textContent = `УРОВЕНЬ ${lvlDef.id}: ${lvlDef.title.toUpperCase()}`;
      if (briefingTimeEl) briefingTimeEl.textContent = `СТАРШИЙ // АВТООТВЕТЧИК ${lvlDef.briefingTime}`;
      if (briefingTextEl) briefingTextEl.textContent = currentBriefingText;
      if (briefingCurriculumEl) briefingCurriculumEl.textContent = lvlDef.curriculumRef;
      maskButtons.forEach((b) => {
        const isSel = b.dataset.maskChoice === selectedMask;
        b.className = isSel
          ? 'p-2 text-left border-2 border-cyan-400 bg-cyan-950/70 text-white rounded-0 cursor-pointer flex items-center gap-2.5'
          : 'p-2 text-left border border-slate-700 bg-slate-900/90 text-slate-300 hover:border-pink-500 rounded-0 cursor-pointer flex items-center gap-2.5';
      });
    } else {
      if (briefingOverlay) {
        briefingOverlay.classList.add('hidden');
        briefingOverlay.classList.remove('flex');
      }
      engine.startMission();
      startTurnClockLoop();
      hooks.onMissionStart?.(currentLevelId, selectedMask);
    }

    renderPortraits();
    syncCameraButtons();
    syncLevelPickerUi(levelId);
    audio.setBossPhase(1);
    audio.syncLevelTrack(levelId);
    updateUi(engine.getSnapshot(), []);
  };

  const syncLevelPickerUi = (levelId: number): void => {
    if (!hooks.allowLevelSelect) return;
    if (levelSelectEl) {
      levelSelectEl.value = String(levelId);
    }
    if (briefingLevelButtonsEl) {
      const btns = Array.from(briefingLevelButtonsEl.querySelectorAll<HTMLButtonElement>('[data-level-choice]'));
      for (const b of btns) {
        const isCur = Number(b.dataset.levelChoice) === levelId;
        b.className = isCur
          ? 'px-2 py-1 text-left text-[11px] font-bold border-2 border-cyan-400 bg-cyan-950/80 text-white rounded-0 cursor-pointer truncate'
          : 'px-2 py-1 text-left text-[11px] font-bold border border-purple-500/60 bg-slate-950/90 text-purple-200 hover:border-pink-400 rounded-0 cursor-pointer truncate';
      }
    }
  };

  if (hooks.allowLevelSelect) {
    if (testModeSlotEl) {
      const badge = document.createElement('span');
      badge.id = 'hk-test-mode-badge';
      badge.className = 'px-2 py-0.5 text-xs font-black bg-purple-950 border border-purple-400 text-purple-200 rounded-0';
      badge.textContent = '🧪 ТЕСТ';

      const sel = document.createElement('select');
      sel.id = 'hk-level-select';
      sel.setAttribute('aria-label', 'Выбор уровня (тестовый режим)');
      sel.className =
        'px-2 py-0.5 text-xs font-bold bg-purple-950 border border-purple-400 text-purple-100 hover:border-cyan-400 rounded-0 cursor-pointer max-w-[210px]';
      sel.innerHTML = HOTLINE_KUMIR_LEVELS.map(
        (lvl) => `<option value="${lvl.id}">Ур.${lvl.id}: ${lvl.title}</option>`
      ).join('');

      testModeSlotEl.replaceChildren(badge, sel);
      testModeSlotEl.classList.remove('hidden');
      testModeSlotEl.classList.add('inline-flex');
      levelSelectEl = sel;
    }
    if (briefingLevelPickerEl && briefingLevelButtonsEl) {
      briefingLevelButtonsEl.innerHTML = HOTLINE_KUMIR_LEVELS.map(
        (lvl) =>
          `<button type="button" data-level-choice="${lvl.id}" class="px-2 py-1 text-left text-[11px] font-bold border border-purple-500/60 bg-slate-950/90 text-purple-200 hover:border-pink-400 rounded-0 cursor-pointer truncate">Ур.${lvl.id}: ${lvl.title}</button>`
      ).join('');
      briefingLevelPickerEl.classList.remove('hidden');
      briefingLevelPickerEl.classList.add('flex');
    }
  }

  const onLevelSelectChange = () => {
    if (!hooks.allowLevelSelect || !levelSelectEl) return;
    const chosen = parseInt(levelSelectEl.value, 10);
    if (!Number.isFinite(chosen)) return;
    manualLevelSelected = true;
    loadLevel(chosen, selectedMask, true, true);
  };

  const onBriefingLevelClick = (ev: MouseEvent) => {
    if (!hooks.allowLevelSelect) return;
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-level-choice]');
    if (!btn) return;
    const chosen = parseInt(btn.dataset.levelChoice || '', 10);
    if (!Number.isFinite(chosen)) return;
    manualLevelSelected = true;
    loadLevel(chosen, selectedMask, true, true);
  };

  levelSelectEl?.addEventListener('change', onLevelSelectChange);
  briefingLevelButtonsEl?.addEventListener('click', onBriefingLevelClick);

  const runCode = async (): Promise<void> => {
    audio.unlock();
    consecutiveTimeouts = 0;
    if (renderer.getCameraState().mode === 'FREE') {
      renderer.setCameraMode('FOLLOW');
      syncCameraButtons();
    }
    const snapBefore = engine.getSnapshot();
    if (snapBefore.phase === 'BRIEFING') {
      engine.startMission();
      if (briefingOverlay) {
        briefingOverlay.classList.add('hidden');
        briefingOverlay.classList.remove('flex');
      }
      startTurnClockLoop();
    }

    stopExecutionLoop();
    const prep = engine.prepareProgramTurn(codeEditor.value);
    if (!prep.ok) {
      if (errorBox) {
        errorBox.textContent = prep.errors[0].messageRu;
        errorBox.classList.remove('hidden');
      }
      audio.playSfx('error');
      syncGutter(prep.errors[0].line);
      return;
    }

    if (fastAnim) {
      while (true) {
        const step = engine.stepNextAction();
        updateUi(step.snapshot, step.events);
        if (step.openedHelp) {
          openHelpModal(step.helpTopic);
          break;
        }
        if (step.openedTerminal) {
          openTerminalModal();
          break;
        }
        if (step.done) {
          resetTurnClock();
          updateUi(step.snapshot, []);
          break;
        }
      }
      return;
    }

    await new Promise<void>((resolve) => {
      const tickFn = () => {
        const step = engine.stepNextAction();
        updateUi(step.snapshot, step.events);
        if (step.openedHelp) {
          stopExecutionLoop();
          openHelpModal(step.helpTopic);
          resolve();
          return;
        }
        if (step.openedTerminal) {
          stopExecutionLoop();
          openTerminalModal();
          resolve();
          return;
        }
        if (step.done) {
          stopExecutionLoop();
          resetTurnClock();
          updateUi(step.snapshot, []);
          resolve();
        }
      };
      execTimer = setInterval(tickFn, 145);
      tickFn();
    });
  };

  const beginMissionPlay = () => {
    const snap = engine.startMission();
    startTurnClockLoop();
    updateUi(snap, []);
    hooks.onMissionStart?.(currentLevelId, selectedMask);
    codeEditor.focus();
  };

  // Event wiring
  btnStartMission?.addEventListener('click', () => {
    audio.unlock();
    if (briefingOverlay) {
      briefingOverlay.classList.add('hidden');
      briefingOverlay.classList.remove('flex');
    }
    if (engine.getSnapshot().isBossLevel) {
      audio.setMood('SILENT');
      bossCutscene.play(() => beginMissionPlay());
      return;
    }
    beginMissionPlay();
  });

  maskButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const chosen = btn.dataset.maskChoice as MaskId;
      if (!chosen || !MASK_INFO[chosen]) return;
      selectedMask = chosen;
      loadLevel(currentLevelId, selectedMask, true);
    });
  });

  btnRun?.addEventListener('click', () => {
    void runCode();
  });

  btnReset?.addEventListener('click', () => {
    loadLevel(currentLevelId, selectedMask, false);
  });

  btnRetryLevel?.addEventListener('click', () => {
    loadLevel(currentLevelId, selectedMask, false);
  });

  btnNextLevel?.addEventListener('click', () => {
    const nextLvl = Math.min(6, currentLevelId + 1);
    loadLevel(nextLvl, selectedMask, true);
  });

  btnTrack?.addEventListener('click', () => {
    audio.nextTrack();
    updateUi(engine.getSnapshot(), []);
  });

  btnMute?.addEventListener('click', () => {
    audio.toggleMute();
    updateUi(engine.getSnapshot(), []);
  });

  syncBadgeBtn?.addEventListener('click', () => {
    void hooks.onRetrySync?.();
  });

  btnRetrySync?.addEventListener('click', () => {
    void hooks.onRetrySync?.();
  });

  const unsubscribeSync = hooks.onSyncStatusSubscribe?.(renderSyncStatus) ?? null;

  btnTermClose?.addEventListener('click', () => {
    closeTerminalModal();
  });

  btnHint?.addEventListener('click', () => {
    const snap = engine.getSnapshot();
    const lvlDef = getCurrentLevelDef();
    const probe = getContextualHint(snap, lvlDef, 1);
    if (probe.stageKey !== hintStageKey) {
      hintStageKey = probe.stageKey;
      hintTier = 1;
    } else {
      hintTier = hintTier === 1 ? 2 : hintTier === 2 ? 3 : 1;
    }
    const hint = getContextualHint(snap, lvlDef, hintTier);
    showAdvisorBanner(hint.text, hint.tone);
    const nextTier = hintTier === 1 ? 2 : hintTier === 2 ? 3 : 1;
    btnHint.textContent = `📻 СОВЕТ ${nextTier}/3`;
  });

  btnTermCoach?.addEventListener('click', () => {
    const snap = engine.getSnapshot();
    const lvlDef = getCurrentLevelDef();
    const probe = getContextualHint(snap, lvlDef, 1, {
      inTerminal: true,
      lastLinuxErr,
      lastLinuxCmd,
    });
    if (probe.stageKey !== termHintStageKey) {
      termHintStageKey = probe.stageKey;
      termHintTier = 1;
    } else {
      termHintTier = termHintTier === 1 ? 2 : termHintTier === 2 ? 3 : 1;
    }
    const hint = getContextualHint(snap, lvlDef, termHintTier, {
      inTerminal: true,
      lastLinuxErr,
      lastLinuxCmd,
    });
    showTermAdvisorBanner(hint.text, hint.tone);
    termView.focus();
  });

  btnHelpClose?.addEventListener('click', () => {
    closeHelpModal();
  });

  btnTermHelp?.addEventListener('click', () => {
    openLinuxHelpModal('hk-term-help-overlay', undefined, () => termView.focus());
  });

  const blockPasteOrDrop = (e: Event) => {
    e.preventDefault();
    audio.unlock();
    audio.playSfx('error');
    if (errorBox) {
      errorBox.textContent = 'Вставка отключена — вводи команды алгоритма вручную с клавиатуры!';
      errorBox.classList.remove('hidden');
    }
  };
  codeEditor.addEventListener('paste', blockPasteOrDrop);
  codeEditor.addEventListener('drop', blockPasteOrDrop);

  const updateDraftAdvisor = () => {
    if (!algoAdvisorEl) return;
    const advice = getDraftAdvice(codeEditor.value, engine.getSnapshot());
    if (advice) {
      showAdvisorBanner(advice.text, advice.tone);
    } else {
      algoAdvisorEl.classList.add('hidden');
    }
  };

  codeEditor.addEventListener('input', () => {
    if (errorBox && errorBox.textContent?.includes('Вставка отключена')) {
      errorBox.classList.add('hidden');
    }
    syncGutter(null);
    updateDraftAdvisor();
  });

  codeEditor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey || e.shiftKey) && e.key === 'Enter') {
      e.preventDefault();
      void runCode();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = codeEditor.selectionStart;
      const en = codeEditor.selectionEnd;
      codeEditor.value = codeEditor.value.slice(0, s) + '  ' + codeEditor.value.slice(en);
      codeEditor.selectionStart = codeEditor.selectionEnd = s + 2;
      syncGutter(null);
      return;
    }
  });

  const unbindTerminal = termView.bindInteractive({
    onEscape: () => {
      if (isLinuxHelpModalOpen('hk-term-help-overlay')) {
        closeLinuxHelpModal('hk-term-help-overlay');
        return;
      }
      closeTerminalModal();
    },
    getPrompt: () => engine.getLinuxEngine().getPrompt(),
    getHistory: () => engine.getLinuxEngine().getHistory(),
    autocomplete: (val) => engine.getLinuxEngine().autocomplete(val),
    onCommand: (cmd) => {
      const lx = engine.getLinuxEngine();
      termView.appendCommand(lx.getPrompt(), cmd);
      lastLinuxCmd = cmd;
      const res = engine.execLinuxCommand(cmd);
      if (res.result.clearScreen) {
        termView.clear();
      } else if (res.result.openManual) {
        openLinuxHelpModal('hk-term-help-overlay', res.result.manualTopic, () => termView.focus());
        termView.appendLine('Открыто руководство по командам Linux (закройте [Esc]).', 'info');
      } else if (res.result.output) {
        termView.appendLine(res.result.output, res.result.exitCode === 0 ? 'ok' : 'err');
        if (res.result.exitCode !== 0) {
          termView.flashError();
        }
      }
      if (!res.result.clearScreen && !res.result.openManual) {
        if (res.result.exitCode !== 0) {
          linuxErrorStreak++;
          lastLinuxErr = res.result.output || '';
          if (linuxErrorStreak >= 2 && !res.snapshot.hackCompleted) {
            const autoHint = getContextualHint(res.snapshot, getCurrentLevelDef(), 1, {
              inTerminal: true,
              lastLinuxErr,
              lastLinuxCmd,
            });
            showTermAdvisorBanner(autoHint.text, autoHint.tone);
          }
        } else {
          linuxErrorStreak = 0;
          lastLinuxErr = '';
          if (termAdvisorEl) termAdvisorEl.classList.add('hidden');
        }
      }
      if (res.result.objectiveCompletedNow) {
        const nextGoalMsg =
          res.snapshot.paintedCount < res.snapshot.requiredPaintCount
            ? `[УСПЕХ]: Задача узла выполнена! Закройте терминал и активируйте ${res.snapshot.relayLabel}.`
            : `[УСПЕХ]: Задача узла выполнена! Закройте терминал и двигайтесь к выходу: ${res.snapshot.exitLabel}.`;
        termView.appendLine(nextGoalMsg, 'accent');
      }
      updateUi(res.snapshot, res.events);
    },
  });

  const onInventoryArtifactClick = (e: Event) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-artifact-id]');
    if (!btn) return;
    const artifactId = btn.dataset.artifactId;
    if (!artifactId) return;
    const snap = engine.getSnapshot();
    if (!snap.inventory.some((item) => item.id === artifactId)) return;
    selectedArtifactId = artifactId;
    unreadArtifactIds.delete(artifactId);
    renderInventoryPanel(snap);
  };
  inventoryModalListEl?.addEventListener('click', onInventoryArtifactClick);

  const onInventoryFilterClick = (e: Event) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-inv-filter]');
    if (!btn) return;
    const nextFilter = btn.dataset.invFilter as typeof inventoryFilter | undefined;
    if (!nextFilter) return;
    inventoryFilter = nextFilter;
    renderInventoryModal(engine.getSnapshot());
  };
  inventoryFiltersEl?.addEventListener('click', onInventoryFilterClick);

  btnOpenInventory?.addEventListener('click', () => {
    openInventoryModal();
  });
  btnInventoryClose?.addEventListener('click', () => {
    closeInventoryModal();
  });
  inventoryOverlay?.addEventListener('click', (e) => {
    if (e.target === inventoryOverlay) closeInventoryModal();
  });

  btnCamFollow?.addEventListener('click', () => {
    renderer.setCameraMode('FOLLOW');
    syncCameraButtons();
  });

  btnCamOverview?.addEventListener('click', () => {
    renderer.setCameraMode('OVERVIEW');
    syncCameraButtons();
  });

  btnCamZoomIn?.addEventListener('click', () => {
    renderer.zoomBy(1.18);
    syncCameraButtons();
  });

  btnCamZoomOut?.addEventListener('click', () => {
    renderer.zoomBy(0.84);
    syncCameraButtons();
  });

  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const onCanvasPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  };

  const onCanvasPointerMove = (e: PointerEvent) => {
    if (isDragging) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      renderer.panBy(dx, dy);
      syncCameraButtons();
    }
    const rawTile = renderer.getHoveredTile(e.clientX, e.clientY);
    const hoveredObj = renderer.getHoveredObject(e.clientX, e.clientY);
    const snap = engine.getSnapshot();
    const validTile =
      rawTile && rawTile.x >= 0 && rawTile.y >= 0 && rawTile.x < snap.width && rawTile.y < snap.height
        ? rawTile
        : null;
    renderer.setHoveredObject(hoveredObj);
    renderer.setHoveredTile(validTile);

    if (tileCoordsEl) {
      if (hoveredObj) {
        tileCoordsEl.textContent = `x:${hoveredObj.tileX} y:${hoveredObj.tileY}`;
      } else {
        tileCoordsEl.textContent = validTile ? `x:${validTile.x} y:${validTile.y}` : 'x:— y:—';
      }
    }
    if (hoverInfoEl) {
      if (hoveredObj) {
        hoverInfoEl.textContent = hoveredObj.label;
      } else if (!validTile) {
        hoverInfoEl.textContent = 'Наведи на объект';
      } else {
        const t = snap.tiles[validTile.y][validTile.x];
        if (t === 'WALL' || t === 'WINDOW') {
          hoverInfoEl.textContent = t === 'WINDOW' ? 'Стеклянная витрина' : 'Стена';
        } else {
          hoverInfoEl.textContent = 'Проходимая клетка';
        }
      }
    }
  };

  const onCanvasPointerLeave = () => {
    renderer.setHoveredObject(null);
    renderer.setHoveredTile(null);
    if (tileCoordsEl) tileCoordsEl.textContent = 'x:— y:—';
    if (hoverInfoEl) hoverInfoEl.textContent = 'Наведи на объект';
  };

  const onCanvasPointerUp = (e: PointerEvent) => {
    if (!isDragging) return;
    isDragging = false;
    try {
      canvas.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore if capture already released
    }
  };

  const onCanvasWheel = (e: WheelEvent) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    renderer.zoomBy(e.deltaY < 0 ? 1.12 : 0.89, sx, sy);
    syncCameraButtons();
  };

  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerup', onCanvasPointerUp);
  canvas.addEventListener('pointercancel', onCanvasPointerUp);
  canvas.addEventListener('pointerleave', onCanvasPointerLeave);
  canvas.addEventListener('wheel', onCanvasWheel, { passive: false });

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
    resizeObserver = new ResizeObserver(() => renderer.resize());
    resizeObserver.observe(canvas.parentElement);
  }

  const globalKeyHandler = (e: KeyboardEvent) => {
    if (bossCutscene.isPlaying()) {
      if (e.code === 'Space' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        bossCutscene.skip();
      }
      return;
    }
    if (e.key === 'Escape' && isLinuxHelpModalOpen('hk-term-help-overlay')) {
      e.preventDefault();
      closeLinuxHelpModal('hk-term-help-overlay');
      return;
    }
    if (e.key === 'Escape' && inventoryOverlay && !inventoryOverlay.classList.contains('hidden')) {
      e.preventDefault();
      closeInventoryModal();
      return;
    }
    if (e.key === 'Escape' && helpOverlay && !helpOverlay.classList.contains('hidden')) {
      e.preventDefault();
      closeHelpModal();
      return;
    }
    if (e.key === 'Escape' && termOverlay && !termOverlay.classList.contains('hidden')) {
      e.preventDefault();
      closeTerminalModal();
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    if (e.code === 'KeyI') {
      const anyModalOpen =
        (briefingOverlay && !briefingOverlay.classList.contains('hidden')) ||
        (resultOverlay && !resultOverlay.classList.contains('hidden')) ||
        (termOverlay && !termOverlay.classList.contains('hidden')) ||
        (helpOverlay && !helpOverlay.classList.contains('hidden'));
      if (!anyModalOpen) {
        e.preventDefault();
        if (inventoryOverlay && !inventoryOverlay.classList.contains('hidden')) {
          closeInventoryModal();
        } else {
          openInventoryModal();
        }
        return;
      }
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const cur = renderer.getCameraState().mode;
      renderer.setCameraMode(cur === 'OVERVIEW' ? 'FOLLOW' : 'OVERVIEW');
      syncCameraButtons();
      return;
    }
    if (e.code === 'KeyM') {
      audio.toggleMute();
      updateUi(engine.getSnapshot(), []);
    } else if (e.code === 'KeyT') {
      audio.nextTrack();
      updateUi(engine.getSnapshot(), []);
    } else if (e.code === 'KeyR') {
      loadLevel(currentLevelId, selectedMask, false);
    }
  };
  window.addEventListener('keydown', globalKeyHandler);

  // Test bridge for deterministic Playwright verification
  window.__HOTLINE_KUMIR_TEST__ = {
    getState: () => engine.getSnapshot(),
    getAudioState: () => audio.getAudioState(),
    getRenderStats: () => renderer.getRenderStats(),
    getCameraState: () => renderer.getCameraState(),
    getGbrAnimationState: () => renderer.getGbrAnimationState(),
    setCameraMode: (mode: CameraMode) => {
      renderer.setCameraMode(mode);
      syncCameraButtons();
    },
    waitForAtlasReady: () => renderer.waitForAtlasReady(),
    flushAnimations: () => renderer.flushAnimations(),
    selectLevel: (id: number, mask?: MaskId) => {
      levelOverriddenByTest = true;
      loadLevel(id, mask ?? selectedMask, false);
    },
    selectTrack: (trackIdOrIndex: CassetteTrackId | number) => {
      audio.selectTrack(trackIdOrIndex, true);
      updateUi(engine.getSnapshot(), []);
    },
    nextTrack: () => {
      audio.nextTrack();
      updateUi(engine.getSnapshot(), []);
    },
    setCode: (code: string) => {
      codeEditor.value = code;
      syncGutter(null);
    },
    runCode: () => runCode(),
    execLinux: (cmd: string) => {
      const res = engine.execLinuxCommand(cmd);
      updateUi(res.snapshot, res.events);
      return {
        output: res.result.output,
        exitCode: res.result.exitCode,
        snapshot: res.snapshot,
      };
    },
    forceTimeout: () => {
      const res = engine.handleTurnTimeout();
      resetTurnClock();
      updateUi(res.snapshot, res.events);
      return res.snapshot;
    },
    getHighlightRects: () => renderer.getHighlightRects(),
    isCutsceneActive: () => bossCutscene.isPlaying(),
    skipCutscene: () => bossCutscene.skip(),
    syncFromServer: () => syncFromServer(),
  };

  const syncFromServer = async (): Promise<void> => {
    if (!hooks.loadSavedProgress) return;
    const saved = await hooks.loadSavedProgress();
    if (!saved || levelOverriddenByTest || manualLevelSelected) return;
    campaignCompleted = Boolean(saved.campaignCompleted);
    const snap = engine.getSnapshot();
    const untouched =
      snap.player.stepsTaken === 0 &&
      !snap.alarmTriggered &&
      !snap.hackCompleted &&
      snap.paintedCount === 0;
    const targetLevel = Math.min(6, Math.max(1, saved.currentLevel || 1));
    const targetMask =
      !initialMaskParam && saved.selectedMask && MASK_INFO[saved.selectedMask]
        ? saved.selectedMask
        : selectedMask;

    if (!untouched) {
      if (targetLevel > currentLevelId) {
        showAdvisorBanner(
          `На сервере уже открыт Уровень ${targetLevel} — нажми F5, чтобы перейти к нему`,
          'amber'
        );
      }
      updateUi(snap, []);
      return;
    }

    if (targetLevel !== currentLevelId || targetMask !== selectedMask) {
      loadLevel(targetLevel, targetMask, !params.has('skipBriefing'), false);
    } else {
      updateUi(snap, []);
    }
  };

  loadLevel(initialLevel, selectedMask, !params.has('skipBriefing'), false);
  void syncFromServer();

  return () => {
    bossCutscene.dispose();
    stopExecutionLoop();
    stopTurnClock();
    unsubscribeSync?.();
    window.removeEventListener('keydown', globalKeyHandler);
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas.removeEventListener('pointermove', onCanvasPointerMove);
    canvas.removeEventListener('pointerup', onCanvasPointerUp);
    canvas.removeEventListener('pointercancel', onCanvasPointerUp);
    canvas.removeEventListener('pointerleave', onCanvasPointerLeave);
    canvas.removeEventListener('wheel', onCanvasWheel);
    codeEditor.removeEventListener('paste', blockPasteOrDrop);
    codeEditor.removeEventListener('drop', blockPasteOrDrop);
    inventoryModalListEl?.removeEventListener('click', onInventoryArtifactClick);
    inventoryFiltersEl?.removeEventListener('click', onInventoryFilterClick);
    levelSelectEl?.removeEventListener('change', onLevelSelectChange);
    briefingLevelButtonsEl?.removeEventListener('click', onBriefingLevelClick);
    unbindTerminal();
    resizeObserver?.disconnect();
    renderer.dispose();
    audio.dispose();
  };
}
