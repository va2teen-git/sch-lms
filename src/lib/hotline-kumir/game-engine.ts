import { HOTLINE_KUMIR_LEVELS, getHotlineLevel } from '../../data/hotline-kumir-levels.ts';
import { ATLAS_SPRITES } from './atlas-manifest.ts';
import {
  KUMIR_LIMITS,
  type KumirRuntimeMetrics,
  compileKumir,
  createEmptyRuntimeMetrics,
  executeKumirProgram,
} from './kumir-interpreter.ts';
import { LinuxHackEngine } from './linux-hack-engine.ts';
import { createSeededPrng } from './prng.ts';
import { buildArtifactFromInteractable, createStarterArtifacts } from './inventory-catalog.ts';
import type {
  AudioMood,
  BossState,
  BossTelegraphCell,
  CameraState,
  Direction,
  DoorState,
  EnemyState,
  GamePhase,
  InteractableCategory,
  InteractableState,
  InventoryArtifact,
  KumirError,
  KumirSensorReader,
  LaserState,
  LevelDefinition,
  LevelResult,
  LinuxExecResult,
  MaskId,
  OutcomeBranch,
  PlayerState,
  ProgramNode,
  RankGrade,
  RelayEffectSpec,
  SensorDirection,
  SensorKind,
  StepResult,
  StyleBadge,
  TileKind,
  WorldEvent,
  WorldSnapshot,
} from './types.ts';

const PROP_INTERACTABLE_META: Record<string, { category: InteractableCategory; name: string }> = {
  crate_wood: { category: 'crate', name: 'Деревянный ящик' },
  crate_mil: { category: 'crate', name: 'Армейский ящик' },
  box_archive: { category: 'crate', name: 'Архивный короб' },
  locker_steel: { category: 'crate', name: 'Металлический шкаф' },
  filing_cabinet: { category: 'crate', name: 'Картотека' },
  potted_palm: { category: 'plant', name: 'Пальма в кадке' },
  planter_concrete: { category: 'plant', name: 'Бетонная клумба' },
  bush_hedge: { category: 'plant', name: 'Декоративный куст' },
  dumpster: { category: 'urn', name: 'Контейнер / урна' },
  sofa_leather: { category: 'furniture', name: 'Кожаный диван' },
  sofa_magenta: { category: 'furniture', name: 'Малиновый диван' },
  armchair: { category: 'furniture', name: 'Мягкое кресло' },
};

const DIR_DELTAS: Record<Direction, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

const ALL_DIRS: Direction[] = ['RIGHT', 'DOWN', 'LEFT', 'UP'];

function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export class HotlineGameEngine {
  private readonly levelDef: LevelDefinition;
  private readonly mask: MaskId;
  private readonly seed: number;
  private readonly prng: () => number;
  private readonly linux: LinuxHackEngine;

  private phase: GamePhase = 'BRIEFING';
  private turnIndex = 0;
  private totalStepsSession = 0;
  private turnTimeLeftSec: number;
  private turnTimeMaxSec: number;
  private alarmTriggered = false;
  private alarmReason: string | null = null;
  private gbrSpawned = false;
  private gbrEtaTurns: number;
  private readonly gbrEtaMaxTurns: number;
  private gbrEtaSec: number;
  private idsNoise = 0;
  private readonly idsMaxNoise: number;
  private hackCompleted = false;
  private activeLine: number | null = null;
  private lastError: KumirError | null = null;
  private lastResult: LevelResult | null = null;

  private readonly width: number;
  private readonly height: number;
  private readonly tiles: TileKind[][];
  private readonly paintedSet = new Set<string>();
  private readonly requiredPaintKeys = new Set<string>();
  private terminalPos = { x: 1, y: 1 };
  private exitPos = { x: 1, y: 1 };
  private gbrSpawnPos = { x: 1, y: 1 };

  private readonly player: PlayerState;
  private readonly doors: DoorState[];
  private readonly cameras: CameraState[];
  private readonly lasers: LaserState[];
  private readonly enemies: EnemyState[];
  private readonly interactables: InteractableState[];
  private lastInspectMessage: string | null = null;
  private lastRelayMessage: string | null = null;
  private readonly collectedIntel: Array<{ id: string; name: string; text: string; code?: string; category?: InteractableCategory }> = [];
  private readonly inventory: InventoryArtifact[];

  private usedLoops = false;
  private usedConditions = false;
  private usedSubprograms = false;
  private effectiveRepeat = false;
  private effectiveWhile = false;
  private effectiveCondition = false;
  private effectiveNestedLoopCondition = false;
  private effectiveSubprogram = false;
  private lastLocCount = 0;
  private totalLocCount = 0;
  private radioTransmissions = 0;
  private loopEtaSavesUsed = 0;
  private loopNoiseCleanUsed = false;
  private lastAlgoPerkMessage: string | null = null;

  private activeProgramGen: Generator<StepResult, StepResult, void> | null = null;
  private activeTurnMetrics: KumirRuntimeMetrics | null = null;
  private activeTurnHasNonHelpAction = false;
  private activeTurnMaxConsecutiveMove = 0;
  private activeTurnLoc = 0;
  private activeTurnFinalized = false;
  private boss: BossState | null = null;
  private dodgingThisTick = false;
  private dodgeSetThisTick = false;
  private bossTickCounter = 0;

  constructor(levelId: number, mask: MaskId = 'richard', seed = 1337) {
    this.levelDef = getHotlineLevel(levelId);
    this.mask = mask;
    this.seed = seed;
    this.prng = createSeededPrng(seed + levelId * 97);
    this.linux = new LinuxHackEngine(this.levelDef.linuxConfig, () => ({
      cameras: this.cameras.map((c) => ({ id: c.id, enabled: c.enabled })),
      lasers: this.lasers.map((l) => ({ id: l.id, enabled: l.enabled })),
      doors: this.doors.map((d) => ({ id: d.id, open: d.open })),
    }));

    // Parse map
    this.height = this.levelDef.asciiMap.length;
    this.width = this.levelDef.asciiMap[0].length;
    this.tiles = [];
    let startX = 1;
    let startY = 1;

    for (let y = 0; y < this.height; y++) {
      const row: TileKind[] = [];
      const line = this.levelDef.asciiMap[y];
      for (let x = 0; x < this.width; x++) {
        const ch = line[x] || '#';
        if (ch === '#') {
          row.push('WALL');
        } else if (ch === 'W') {
          row.push('WINDOW');
        } else if (ch === 'C') {
          row.push('COVER');
        } else if (ch === 'E') {
          row.push('EXIT');
          this.exitPos = { x, y };
        } else if (ch === 'T') {
          row.push('TERMINAL');
          this.terminalPos = { x, y };
        } else if (ch === '*') {
          row.push('RELAY');
          this.requiredPaintKeys.add(`${x},${y}`);
        } else if (ch === 'G') {
          row.push('GBR_SPAWN');
          this.gbrSpawnPos = { x, y };
        } else {
          if (ch === 'S') {
            startX = x;
            startY = y;
          }
          row.push('FLOOR');
        }
      }
      this.tiles.push(row);
    }

    const bossCfg = this.levelDef.bossConfig;
    const isBoss = Boolean(this.levelDef.isBossLevel && bossCfg);
    if (isBoss) {
      this.hackCompleted = true;
    }

    this.player = {
      x: startX,
      y: startY,
      facing: isBoss ? 'UP' : 'RIGHT',
      crouched: false,
      dashCooldown: 0,
      hp: isBoss && bossCfg ? bossCfg.playerMaxHp : 3,
      stepsTaken: 0,
      ammo: isBoss && bossCfg ? bossCfg.maxAmmo : 0,
      maxAmmo: isBoss && bossCfg ? bossCfg.maxAmmo : 0,
      dodgeCooldown: 0,
      weaponsEnabled: isBoss,
    };

    if (isBoss && bossCfg) {
      this.boss = {
        id: bossCfg.bossId,
        name: bossCfg.bossName,
        x: bossCfg.startX,
        y: bossCfg.startY,
        facing: 'DOWN',
        hp: bossCfg.maxHp,
        maxHp: bossCfg.maxHp,
        phase: 1,
        stance: 'BARRAGE',
        stanceTurnsLeft: 0,
        heat: 0,
        maxHeat: 3,
        shieldActive: true,
        chargeDir: null,
        telegraphCells: [],
        pylons: bossCfg.pylons.map((p) => ({ ...p, active: false, respawnTurns: 0 })),
        turrets: bossCfg.turrets.map((t) => ({ ...t, active: false })),
      };
    }

    this.doors = this.levelDef.doors.map((d) => ({ ...d, open: false, broken: false }));
    this.cameras = this.levelDef.cameras.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      enabled: true,
      disabledTurns: 0,
      phases: c.phases.map((ph) => ph.map((pt) => ({ ...pt }))),
      phaseIndex: 0,
    }));
    this.lasers = this.levelDef.lasers.map((l) => ({
      id: l.id,
      cells: l.cells.map((pt) => ({ ...pt })),
      enabled: true,
      disabledTurns: 0,
    }));
    this.enemies = this.levelDef.patrols.map((p) => ({
      id: p.id,
      kind: p.kind,
      isGbr: false,
      x: p.route[0].x,
      y: p.route[0].y,
      facing: p.facing,
      status: 'active',
      stunTurns: 0,
      shielded: false,
      patrolRoute: p.route.map((pt) => ({ ...pt })),
      patrolIndex: 0,
      patrolForward: true,
      telegraphNext: null,
      telegraphAttackCells: [],
      alertedTurns: 0,
      distractedTurns: 0,
    }));

    const sprintEtaBonus = this.mask === 'sprint' ? 1 : 0;
    const sprintSecBonus = this.mask === 'sprint' ? 15 : 0;
    this.gbrEtaMaxTurns = this.levelDef.gbrEtaTurns + sprintEtaBonus;
    this.gbrEtaTurns = this.gbrEtaMaxTurns;
    this.gbrEtaSec = this.levelDef.gbrEtaSec + sprintSecBonus;
    this.idsMaxNoise = this.mask === 'sprint' ? 4 : 3;
    this.inventory = createStarterArtifacts(this.mask);

    this.interactables = (this.levelDef.interactables || []).map((item) => ({
      ...item,
      inspected: false,
    }));
    const occupiedKeys = new Set(this.interactables.map((item) => `${item.x},${item.y}`));
    for (const prop of this.levelDef.scene.props) {
      if (prop.layer === 'floor' || prop.layer === 'overhead') continue;
      const meta = PROP_INTERACTABLE_META[prop.sprite];
      if (!meta) continue;
      const spriteRect = ATLAS_SPRITES[prop.sprite];
      const sw = prop.w ?? (spriteRect ? spriteRect.tilesW : 1);
      const sh = prop.h ?? (spriteRect ? spriteRect.tilesH : 1);
      const rot = prop.rot || 0;
      const rotated = rot === 90 || rot === 270;
      const fw = rotated ? sh : sw;
      const fh = rotated ? sw : sh;
      const minX = Math.floor(prop.x + 0.05);
      const maxX = Math.ceil(prop.x + fw - 0.05) - 1;
      const minY = Math.floor(prop.y + 0.05);
      const maxY = Math.ceil(prop.y + fh - 0.05) - 1;

      let alreadyCovered = false;
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          if (occupiedKeys.has(`${tx},${ty}`)) {
            alreadyCovered = true;
            break;
          }
        }
        if (alreadyCovered) break;
      }
      if (alreadyCovered) continue;

      const gx = Math.round(prop.x);
      const gy = Math.round(prop.y);
      if (gx < 1 || gx > this.width - 2 || gy < 1 || gy > this.height - 2) continue;
      const tile = this.tiles[gy][gx];
      if (tile === 'WALL' || tile === 'WINDOW' || tile === 'TERMINAL' || tile === 'RELAY' || tile === 'EXIT') continue;
      if (this.doors.some((d) => d.x === gx && d.y === gy)) continue;
      const key = `${gx},${gy}`;
      occupiedKeys.add(key);
      this.interactables.push({
        id: `auto-${prop.sprite}-${gx}-${gy}`,
        x: gx,
        y: gy,
        category: meta.category,
        name: meta.name,
        inspectText: 'Ничего секретного не обнаружено, только бытовые вещи.',
        required: false,
        inspected: false,
      });
    }

    this.turnTimeMaxSec = this.levelDef.turnTimerStealthSec;
    this.turnTimeLeftSec = this.turnTimeMaxSec;

    // Slight deterministic jitter check so PRNG isn't unused
    this.prng();
    this.refreshTelegraphs();
  }

  private isBossLevel(): boolean {
    return Boolean(this.levelDef.isBossLevel && this.boss);
  }

  startMission(): WorldSnapshot {
    if (this.phase === 'BRIEFING') {
      this.phase = this.isBossLevel() ? 'BOSS_COMBAT' : 'STEALTH';
    }
    return this.getSnapshot();
  }

  enterTerminal(): WorldSnapshot {
    if (this.phase !== 'EXTRACTION' && this.phase !== 'MISSION_KO') {
      this.phase = 'TERMINAL_HACK';
    }
    return this.getSnapshot();
  }

  exitTerminal(): WorldSnapshot {
    if (this.phase === 'TERMINAL_HACK') {
      this.activeProgramGen = null;
      this.phase = this.isBossLevel()
        ? 'BOSS_COMBAT'
        : this.gbrSpawned
          ? 'GBR_BREACH_COMBAT'
          : this.alarmTriggered
            ? 'ESCAPE_RACE'
            : 'STEALTH';
    }
    return this.getSnapshot();
  }

  getLinuxEngine(): LinuxHackEngine {
    return this.linux;
  }

  getAudioMood(): AudioMood {
    if (this.phase === 'BRIEFING') return 'SILENT';
    if (this.phase === 'GBR_BREACH_COMBAT' || this.phase === 'BOSS_COMBAT') return 'COMBAT';
    if (this.alarmTriggered || this.phase === 'ALERT_DISPATCH' || this.phase === 'ESCAPE_RACE') {
      return 'ALERT';
    }
    return 'STEALTH';
  }

  isExitUnlocked(): boolean {
    if (this.isBossLevel() && this.boss) {
      return this.boss.hp <= 0;
    }
    if (!this.hackCompleted) return false;
    for (const k of this.requiredPaintKeys) {
      if (!this.paintedSet.has(k)) return false;
    }
    if (this.interactables.some((item) => item.required && !item.inspected)) {
      return false;
    }
    if (this.phase === 'GBR_BREACH_COMBAT') {
      const gbrUnits = this.enemies.filter((e) => e.isGbr);
      if (gbrUnits.length === 0) return true;
      const allNeutralized = gbrUnits.every((g) => g.status !== 'active');
      if (allNeutralized) return true;
      const anyNeutralized = gbrUnits.some((g) => g.status !== 'active');
      const gbrBlockingExit = gbrUnits.some(
        (g) => g.status === 'active' && manhattan(g.x, g.y, this.exitPos.x, this.exitPos.y) <= 2
      );
      return anyNeutralized && !gbrBlockingExit;
    }
    return true;
  }

  private applyRelayEffect(spec: RelayEffectSpec, events: WorldEvent[]): void {
    if (spec.disableCameraId) {
      for (const cam of this.cameras) {
        if (cam.id === spec.disableCameraId && cam.enabled) {
          cam.enabled = false;
          cam.disabledTurns = 999;
          events.push({ type: 'CAMERA_DISABLED', x: cam.x, y: cam.y, moodAfter: this.getAudioMood() });
        }
      }
    }
    if (spec.disableLaserId) {
      for (const laser of this.lasers) {
        if (laser.id === spec.disableLaserId && laser.enabled) {
          laser.enabled = false;
          laser.disabledTurns = 999;
          events.push({
            type: 'LASER_DISABLED',
            x: laser.cells[0]?.x,
            y: laser.cells[0]?.y,
            moodAfter: this.getAudioMood(),
          });
        }
      }
    }
    if (spec.unlockDoorId) {
      for (const door of this.doors) {
        if (door.id === spec.unlockDoorId && !door.open) {
          door.open = true;
          events.push({ type: 'DOOR_OPENED', x: door.x, y: door.y, moodAfter: this.getAudioMood() });
        }
      }
    }
    if (spec.reduceNoise && spec.reduceNoise > 0) {
      this.idsNoise = Math.max(0, this.idsNoise - spec.reduceNoise);
    }
    if (spec.distractPatrolId) {
      for (const enemy of this.enemies) {
        if (enemy.id === spec.distractPatrolId && enemy.status === 'active') {
          enemy.distractedTurns = Math.max(enemy.distractedTurns, 2);
        }
      }
    }
    this.lastRelayMessage = spec.message;
  }

  private areAllRequiredRelaysPainted(): boolean {
    for (const k of this.requiredPaintKeys) {
      if (!this.paintedSet.has(k)) return false;
    }
    return this.requiredPaintKeys.size > 0;
  }

  private inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  private isPassable(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const t = this.tiles[y][x];
    if (t === 'WALL' || t === 'WINDOW') return false;
    const closedDoor = this.doors.find((d) => d.x === x && d.y === y && !d.open);
    if (closedDoor) return false;
    return true;
  }

  private getCameraDangerCells(cam: CameraState): Array<{ x: number; y: number }> {
    if (!cam.enabled || cam.phases.length === 0) return [];
    return cam.phases[cam.phaseIndex % cam.phases.length] || [];
  }

  private getEnemyVisionCells(enemy: EnemyState): Array<{ x: number; y: number }> {
    if (enemy.status !== 'active' || enemy.distractedTurns > 0) return [];
    if (enemy.isGbr) {
      // GBR units threaten melee + facing adjacent cell
      const d = DIR_DELTAS[enemy.facing];
      const cells = [
        { x: enemy.x, y: enemy.y },
        { x: enemy.x + d.dx, y: enemy.y + d.dy },
      ];
      return cells.filter((c) => this.inBounds(c.x, c.y));
    }
    // Patrol vision: rat=2, raven=3; walls/doors block, COVER blocks vision past itself
    const range = enemy.kind === 'patrol_raven' ? 3 : 2;
    const d = DIR_DELTAS[enemy.facing];
    const seen: Array<{ x: number; y: number }> = [];
    for (let step = 1; step <= range; step++) {
      const cx = enemy.x + d.dx * step;
      const cy = enemy.y + d.dy * step;
      if (!this.isPassable(cx, cy)) break;
      seen.push({ x: cx, y: cy });
      if (this.tiles[cy][cx] === 'COVER') break;
    }
    return seen;
  }

  private isNearCover(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    if (this.tiles[y][x] === 'COVER') return true;
    return ALL_DIRS.some((dir) => {
      const d = DIR_DELTAS[dir];
      const nx = x + d.dx;
      const ny = y + d.dy;
      return this.inBounds(nx, ny) && this.tiles[ny][nx] === 'COVER';
    });
  }

  private isTileDangerous(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return false;
    for (const cam of this.cameras) {
      if (this.getCameraDangerCells(cam).some((c) => c.x === x && c.y === y)) {
        return true;
      }
    }
    for (const l of this.lasers) {
      if (l.enabled && l.cells.some((c) => c.x === x && c.y === y)) {
        return true;
      }
    }
    for (const e of this.enemies) {
      if (e.status !== 'active') continue;
      if (this.getEnemyVisionCells(e).some((c) => c.x === x && c.y === y)) {
        return true;
      }
    }
    if (this.boss && this.boss.hp > 0) {
      if (this.boss.x === x && this.boss.y === y) return true;
      if (this.boss.telegraphCells.some((c) => c.x === x && c.y === y)) return true;
    }
    return false;
  }

  private blocksLos(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) return true;
    const t = this.tiles[y][x];
    if (t === 'WALL' || t === 'WINDOW') return true;
    if (this.doors.some((d) => d.x === x && d.y === y && !d.open)) return true;
    return false;
  }

  private hasBossLineOfSight(dir?: Direction, maxRange = 9): boolean {
    if (!this.boss || this.boss.hp <= 0) return false;
    const dirs = dir ? [dir] : ALL_DIRS;
    for (const dKey of dirs) {
      const d = DIR_DELTAS[dKey];
      for (let dist = 1; dist <= maxRange; dist++) {
        const cx = this.player.x + d.dx * dist;
        const cy = this.player.y + d.dy * dist;
        if (this.blocksLos(cx, cy)) break;
        if (this.boss.x === cx && this.boss.y === cy) return true;
      }
    }
    return false;
  }

  private resolveCombatAimDir(explicit: Direction | undefined, mode: 'shoot' | 'knife'): Direction {
    if (explicit) return explicit;
    if (this.boss && this.boss.hp > 0) {
      if (mode === 'knife') {
        for (const dir of [this.player.facing, ...ALL_DIRS.filter((d) => d !== this.player.facing)]) {
          const d = DIR_DELTAS[dir];
          if (this.boss.x === this.player.x + d.dx && this.boss.y === this.player.y + d.dy) return dir;
          if (this.boss.pylons.some((p) => p.active && p.x === this.player.x + d.dx && p.y === this.player.y + d.dy)) {
            return dir;
          }
        }
      } else {
        for (const dir of [this.player.facing, ...ALL_DIRS.filter((d) => d !== this.player.facing)]) {
          if (this.hasBossLineOfSight(dir, 9)) return dir;
        }
        for (const dir of [this.player.facing, ...ALL_DIRS.filter((d) => d !== this.player.facing)]) {
          const d = DIR_DELTAS[dir];
          for (let dist = 1; dist <= 9; dist++) {
            const cx = this.player.x + d.dx * dist;
            const cy = this.player.y + d.dy * dist;
            if (this.blocksLos(cx, cy)) break;
            if (this.boss.pylons.some((p) => p.active && p.x === cx && p.y === cy)) return dir;
          }
        }
      }
    }
    return this.player.facing;
  }

  private findInteractableTarget(explicit?: Direction): InteractableState | undefined {
    if (explicit) {
      const d = DIR_DELTAS[explicit];
      const tx = this.player.x + d.dx;
      const ty = this.player.y + d.dy;
      return this.interactables.find((item) => item.x === tx && item.y === ty);
    }

    const candidates: Array<{ x: number; y: number }> = [{ x: this.player.x, y: this.player.y }];
    const orderedDirs = [this.player.facing, ...ALL_DIRS.filter((d) => d !== this.player.facing)];
    for (const dir of orderedDirs) {
      const d = DIR_DELTAS[dir];
      candidates.push({ x: this.player.x + d.dx, y: this.player.y + d.dy });
    }

    for (const pt of candidates) {
      const uninspected = this.interactables.find((item) => item.x === pt.x && item.y === pt.y && !item.inspected);
      if (uninspected) return uninspected;
    }
    for (const pt of candidates) {
      const anyItem = this.interactables.find((item) => item.x === pt.x && item.y === pt.y);
      if (anyItem) return anyItem;
    }
    return undefined;
  }

  private findEnemyAt(x: number, y: number): EnemyState | undefined {
    return this.enemies.find((e) => e.x === x && e.y === y && e.status !== 'offline');
  }

  private resolveTargetDir(explicit: Direction | undefined, mode: 'move' | 'door' | 'enemy' | 'device' | 'throw'): Direction {
    if (explicit) return explicit;
    if (mode === 'move') return this.player.facing;

    const candidates = [this.player.facing, ...ALL_DIRS.filter((d) => d !== this.player.facing)];
    for (const dir of candidates) {
      const { dx, dy } = DIR_DELTAS[dir];
      const nx = this.player.x + dx;
      const ny = this.player.y + dy;
      if (mode === 'door' && this.doors.some((d) => d.x === nx && d.y === ny && !d.open)) {
        return dir;
      }
      if (mode === 'enemy' && this.enemies.some((e) => e.x === nx && e.y === ny && e.status !== 'offline')) {
        return dir;
      }
      if (mode === 'throw') {
        for (let dist = 1; dist <= 3; dist++) {
          const tx = this.player.x + dx * dist;
          const ty = this.player.y + dy * dist;
          if (!this.isPassable(tx, ty)) break;
          if (this.enemies.some((e) => e.x === tx && e.y === ty && e.status !== 'offline')) {
            return dir;
          }
        }
      }
      if (
        mode === 'device' &&
        (this.cameras.some((c) => c.x === nx && c.y === ny && c.enabled) ||
          this.lasers.some((l) => l.enabled && l.cells.some((c) => c.x === nx && c.y === ny)))
      ) {
        return dir;
      }
    }
    return this.player.facing;
  }

  private createSensorReader(): KumirSensorReader {
    return {
      evalSensor: (sensor: SensorKind, dir?: SensorDirection): boolean => {
        const resolveDir = (): Direction => {
          if (!dir || dir === 'FRONT' || dir === 'ANY') return this.player.facing;
          return dir;
        };

        switch (sensor) {
          case 'IS_CLEAR': {
            const d = DIR_DELTAS[resolveDir()];
            return this.isPassable(this.player.x + d.dx, this.player.y + d.dy);
          }
          case 'IS_WALL': {
            const d = DIR_DELTAS[resolveDir()];
            return !this.isPassable(this.player.x + d.dx, this.player.y + d.dy);
          }
          case 'IS_PAINTED':
            return this.paintedSet.has(`${this.player.x},${this.player.y}`);
          case 'IS_DANGER': {
            const d = DIR_DELTAS[resolveDir()];
            return this.isTileDangerous(this.player.x + d.dx, this.player.y + d.dy);
          }
          case 'HAS_ENEMY': {
            if (dir === 'ANY') {
              return ALL_DIRS.some((ad) => {
                const delta = DIR_DELTAS[ad];
                return this.enemies.some(
                  (e) => e.x === this.player.x + delta.dx && e.y === this.player.y + delta.dy && e.status === 'active'
                );
              });
            }
            const d = DIR_DELTAS[resolveDir()];
            return this.enemies.some(
              (e) => e.x === this.player.x + d.dx && e.y === this.player.y + d.dy && e.status === 'active'
            );
          }
          case 'ENEMY_STUNNED': {
            if (dir === 'ANY') {
              return ALL_DIRS.some((ad) => {
                const delta = DIR_DELTAS[ad];
                return this.enemies.some(
                  (e) => e.x === this.player.x + delta.dx && e.y === this.player.y + delta.dy && e.status === 'stunned'
                );
              });
            }
            const d = DIR_DELTAS[resolveDir()];
            return this.enemies.some(
              (e) => e.x === this.player.x + d.dx && e.y === this.player.y + d.dy && e.status === 'stunned'
            );
          }
          case 'HAS_DOOR': {
            if (dir === 'ANY') {
              return ALL_DIRS.some((ad) => {
                const delta = DIR_DELTAS[ad];
                return this.doors.some((door) => door.x === this.player.x + delta.dx && door.y === this.player.y + delta.dy && !door.open);
              });
            }
            const d = DIR_DELTAS[resolveDir()];
            return this.doors.some((door) => door.x === this.player.x + d.dx && door.y === this.player.y + d.dy && !door.open);
          }
          case 'HAS_INTERACTABLE': {
            if (dir === 'ANY') {
              if (this.interactables.some((item) => item.x === this.player.x && item.y === this.player.y && !item.inspected)) {
                return true;
              }
              return ALL_DIRS.some((ad) => {
                const delta = DIR_DELTAS[ad];
                return this.interactables.some(
                  (item) => item.x === this.player.x + delta.dx && item.y === this.player.y + delta.dy && !item.inspected
                );
              });
            }
            const d = DIR_DELTAS[resolveDir()];
            return this.interactables.some(
              (item) => item.x === this.player.x + d.dx && item.y === this.player.y + d.dy && !item.inspected
            );
          }
          case 'NEAR_TERMINAL':
            return manhattan(this.player.x, this.player.y, this.terminalPos.x, this.terminalPos.y) <= 1;
          case 'IS_ALARM':
            return this.alarmTriggered;
          case 'GBR_INSIDE':
            return this.gbrSpawned;
          case 'DASH_READY':
            return this.player.dashCooldown === 0;
          case 'UNDER_FIRE':
            return Boolean(
              this.boss &&
                this.boss.hp > 0 &&
                this.boss.telegraphCells.some((c) => c.x === this.player.x && c.y === this.player.y)
            );
          case 'BOSS_VULNERABLE':
            return Boolean(
              this.boss &&
                this.boss.hp > 0 &&
                (this.boss.stance === 'OVERHEAT' || this.boss.stance === 'STAGGERED' || !this.boss.shieldActive)
            );
          case 'BOSS_STUNNED':
            return Boolean(this.boss && this.boss.hp > 0 && this.boss.stance === 'STAGGERED');
          case 'BOSS_SHIELDED':
            return Boolean(this.boss && this.boss.hp > 0 && this.boss.shieldActive);
          case 'BOSS_IN_SIGHT': {
            if (!this.boss || this.boss.hp <= 0) return false;
            if (!dir || dir === 'ANY') return this.hasBossLineOfSight(undefined, 9);
            if (dir === 'FRONT') return this.hasBossLineOfSight(this.player.facing, 9);
            return this.hasBossLineOfSight(dir, 9);
          }
          case 'BOSS_ADJACENT':
            return Boolean(
              this.boss &&
                this.boss.hp > 0 &&
                manhattan(this.player.x, this.player.y, this.boss.x, this.boss.y) === 1
            );
          case 'HAS_AMMO':
            return this.player.ammo > 0;
          case 'DODGE_READY':
            return this.player.dodgeCooldown === 0;
        }
      },
    };
  }

  private triggerAlarm(reason: string, events: WorldEvent[]): void {
    if (this.isBossLevel()) return;
    if (this.alarmTriggered) return;
    this.alarmTriggered = true;
    this.alarmReason = reason;
    this.phase = 'ESCAPE_RACE';
    this.turnTimeMaxSec = this.levelDef.turnTimerAlertSec;
    this.turnTimeLeftSec = Math.min(this.turnTimeLeftSec, this.turnTimeMaxSec);
    // Cameras go on high-alert/auto-recover mode, patrols alert
    for (const e of this.enemies) {
      if (!e.isGbr && e.status === 'active') {
        e.alertedTurns = 6;
      }
    }
    events.push({
      type: 'ALERT_TRIGGERED',
      label: reason,
      moodAfter: this.getAudioMood(),
    });
  }

  private spawnGbrSquad(events: WorldEvent[]): void {
    if (this.isBossLevel()) return;
    if (this.gbrSpawned) return;
    this.gbrSpawned = true;
    this.phase = 'GBR_BREACH_COMBAT';
    this.gbrEtaTurns = 0;
    this.gbrEtaSec = 0;

    const fromLeft = this.gbrSpawnPos.x < this.width / 2;
    const offsets = fromLeft
      ? [
          { dx: 0, dy: 0 },
          { dx: 1, dy: 0 },
          { dx: 0, dy: -1 },
          { dx: 0, dy: 1 },
          { dx: -1, dy: 0 },
        ]
      : [
          { dx: 0, dy: 0 },
          { dx: -1, dy: 0 },
          { dx: 0, dy: -1 },
          { dx: 1, dy: 0 },
        ];

    this.levelDef.gbrSquad.forEach((kind, idx) => {
      let sx = this.gbrSpawnPos.x;
      let sy = this.gbrSpawnPos.y;
      for (const off of offsets) {
        const cx = this.gbrSpawnPos.x + off.dx * (idx > 0 ? 1 : 0);
        const cy = this.gbrSpawnPos.y + off.dy * (idx > 0 ? 1 : 0);
        if (this.isPassable(cx, cy) && !this.findEnemyAt(cx, cy)) {
          sx = cx;
          sy = cy;
          break;
        }
      }
      this.enemies.push({
        id: `gbr-${idx + 1}`,
        kind,
        isGbr: true,
        x: sx,
        y: sy,
        facing: fromLeft ? 'RIGHT' : 'LEFT',
        status: 'active',
        stunTurns: 0,
        shielded: kind === 'gbr_bear',
        patrolRoute: [{ x: sx, y: sy }],
        patrolIndex: 0,
        patrolForward: true,
        telegraphNext: null,
        telegraphAttackCells: [],
        alertedTurns: 99,
        distractedTurns: 0,
      });
    });

    events.push({
      type: 'GBR_ARRIVED',
      x: this.gbrSpawnPos.x,
      y: this.gbrSpawnPos.y,
      label: `Бригада синдиката вошла в здание (${this.levelDef.gbrSquad.length} чел.)`,
      moodAfter: this.getAudioMood(),
    });
    this.refreshTelegraphs();
  }

  private bfsNextStep(sx: number, sy: number, tx: number, ty: number): { x: number; y: number } | null {
    if (sx === tx && sy === ty) return null;
    const queue: Array<{ x: number; y: number; first?: { x: number; y: number } }> = [{ x: sx, y: sy }];
    const visited = new Set<string>([`${sx},${sy}`]);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const dir of ALL_DIRS) {
        const d = DIR_DELTAS[dir];
        const nx = cur.x + d.dx;
        const ny = cur.y + d.dy;
        const key = `${nx},${ny}`;
        if (visited.has(key)) continue;
        if (!this.isPassable(nx, ny)) continue;
        // Avoid stepping onto other living enemies except if target
        const occ = this.enemies.find((e) => e.x === nx && e.y === ny && e.status === 'active');
        if (occ && !(nx === tx && ny === ty)) continue;

        const first = cur.first ?? { x: nx, y: ny };
        if (nx === tx && ny === ty) return first;
        visited.add(key);
        queue.push({ x: nx, y: ny, first });
      }
    }
    return null;
  }

  private computeGbrNextStep(e: EnemyState): { x: number; y: number; attackCells: Array<{ x: number; y: number }> } {
    const speed = e.kind === 'gbr_dog' ? 2 : 1;
    let cx = e.x;
    let cy = e.y;

    // GBR Boar dash telegraph if aligned orthogonally within 3 tiles
    if (e.kind === 'gbr_boar' && (e.x === this.player.x || e.y === this.player.y) && manhattan(e.x, e.y, this.player.x, this.player.y) <= 3) {
      const dx = Math.sign(this.player.x - e.x);
      const dy = Math.sign(this.player.y - e.y);
      const tx = e.x + dx * 2;
      const ty = e.y + dy * 2;
      const midOk = this.isPassable(e.x + dx, e.y + dy);
      if (midOk && this.isPassable(tx, ty)) {
        return {
          x: tx,
          y: ty,
          attackCells: [
            { x: e.x + dx, y: e.y + dy },
            { x: tx, y: ty },
          ],
        };
      }
    }

    for (let s = 0; s < speed; s++) {
      if (manhattan(cx, cy, this.player.x, this.player.y) <= 1) break;
      const step = this.bfsNextStep(cx, cy, this.player.x, this.player.y);
      if (!step) break;
      cx = step.x;
      cy = step.y;
    }

    return {
      x: cx,
      y: cy,
      attackCells: manhattan(cx, cy, this.player.x, this.player.y) <= 1 ? [{ x: this.player.x, y: this.player.y }] : [],
    };
  }

  private refreshTelegraphs(): void {
    if (this.isBossLevel()) {
      this.computeBossTelegraphs();
    }
    for (const e of this.enemies) {
      if (e.status !== 'active' || e.distractedTurns > 0) {
        e.telegraphNext = null;
        e.telegraphAttackCells = [];
        continue;
      }
      if (e.isGbr) {
        const plan = this.computeGbrNextStep(e);
        e.telegraphNext = { x: plan.x, y: plan.y };
        e.telegraphAttackCells = plan.attackCells;
      } else if (e.patrolRoute.length > 1) {
        let nextIdx = e.patrolForward ? e.patrolIndex + 1 : e.patrolIndex - 1;
        if (nextIdx >= e.patrolRoute.length) nextIdx = e.patrolIndex - 1;
        if (nextIdx < 0) nextIdx = e.patrolIndex + 1;
        e.telegraphNext = { ...e.patrolRoute[nextIdx] };
        e.telegraphAttackCells = this.getEnemyVisionCells(e);
      } else {
        e.telegraphNext = null;
        e.telegraphAttackCells = [];
      }
    }
  }

  private advanceWorldEntities(events: WorldEvent[]): void {
    // Rotate/recover cameras & lasers
    for (const cam of this.cameras) {
      if (!cam.enabled && cam.disabledTurns > 0) {
        cam.disabledTurns--;
        if (cam.disabledTurns === 0) cam.enabled = true;
      }
      if (cam.enabled && cam.phases.length > 1) {
        cam.phaseIndex = (cam.phaseIndex + 1) % cam.phases.length;
      }
    }
    for (const l of this.lasers) {
      if (!l.enabled && l.disabledTurns > 0) {
        l.disabledTurns--;
        if (l.disabledTurns === 0) l.enabled = true;
      }
    }

    // Advance enemies
    for (const e of this.enemies) {
      if (e.status === 'offline') continue;
      if (e.status === 'stunned') {
        e.stunTurns--;
        if (e.stunTurns <= 0) {
          e.status = 'active';
        }
        continue;
      }
      if (e.distractedTurns > 0) {
        e.distractedTurns--;
        continue;
      }

      if (e.isGbr) {
        if (this.totalStepsSession % 2 === 0 && !e.telegraphAttackCells.some((c) => c.x === this.player.x && c.y === this.player.y)) {
          continue;
        }
        const startDist = manhattan(e.x, e.y, this.player.x, this.player.y);
        const plan = this.computeGbrNextStep(e);
        const dx = plan.x - e.x;
        const dy = plan.y - e.y;
        if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
          e.facing = dx > 0 ? 'RIGHT' : 'LEFT';
        } else if (dy !== 0) {
          e.facing = dy > 0 ? 'DOWN' : 'UP';
        }
        const collidedBoar =
          e.kind === 'gbr_boar' &&
          plan.attackCells.some((c) => c.x === this.player.x && c.y === this.player.y);

        const prevX = e.x;
        const prevY = e.y;
        e.x = plan.x;
        e.y = plan.y;
        events.push({ type: 'ENEMY_MOVED', fromX: prevX, fromY: prevY, x: e.x, y: e.y, label: e.id, moodAfter: this.getAudioMood() });

        if (collidedBoar || manhattan(e.x, e.y, this.player.x, this.player.y) === 0) {
          this.player.hp--;
          events.push({
            type: 'ENEMY_ATTACK',
            x: this.player.x,
            y: this.player.y,
            label: `${e.kind} нанёс удар`,
            moodAfter: this.getAudioMood(),
          });
        } else if (startDist <= 1 && manhattan(e.x, e.y, this.player.x, this.player.y) <= 1 && !this.player.crouched) {
          this.player.hp--;
          events.push({
            type: 'ENEMY_ATTACK',
            x: this.player.x,
            y: this.player.y,
            label: `${e.kind} атаковал вблизи`,
            moodAfter: this.getAudioMood(),
          });
        }
      } else if (e.patrolRoute.length > 1) {
        if (e.patrolForward) {
          if (e.patrolIndex + 1 >= e.patrolRoute.length) {
            e.patrolForward = false;
            e.patrolIndex = Math.max(0, e.patrolIndex - 1);
          } else {
            e.patrolIndex++;
          }
        } else {
          if (e.patrolIndex - 1 < 0) {
            e.patrolForward = true;
            e.patrolIndex = Math.min(e.patrolRoute.length - 1, e.patrolIndex + 1);
          } else {
            e.patrolIndex--;
          }
        }
        const nextPt = e.patrolRoute[e.patrolIndex];
        if (nextPt.x > e.x) e.facing = 'RIGHT';
        else if (nextPt.x < e.x) e.facing = 'LEFT';
        else if (nextPt.y > e.y) e.facing = 'DOWN';
        else if (nextPt.y < e.y) e.facing = 'UP';
        const prevX = e.x;
        const prevY = e.y;
        e.x = nextPt.x;
        e.y = nextPt.y;
        events.push({ type: 'ENEMY_MOVED', fromX: prevX, fromY: prevY, x: e.x, y: e.y, label: e.id, moodAfter: this.getAudioMood() });
      }
    }

    if (this.player.hp <= 0) {
      this.phase = 'MISSION_KO';
      events.push({
        type: 'PLAYER_KO',
        x: this.player.x,
        y: this.player.y,
        label: 'Боец бригады синдиката перехватил агента',
        moodAfter: this.getAudioMood(),
      });
    } else if (this.isBossLevel()) {
      this.advanceBossTick(events);
    } else {
      this.checkEnvironmentDetection(events);
    }

    if (!this.dodgeSetThisTick && this.player.dodgeCooldown > 0) {
      this.player.dodgeCooldown--;
    }
    this.dodgingThisTick = false;
    this.dodgeSetThisTick = false;

    this.refreshTelegraphs();
  }

  private pickBossChargeDir(): Direction {
    if (!this.boss) return 'DOWN';
    const dx = this.player.x - this.boss.x;
    const dy = this.player.y - this.boss.y;
    const primary: Direction =
      Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'RIGHT' : 'LEFT') : dy >= 0 ? 'DOWN' : 'UP';
    const secondary: Direction =
      Math.abs(dx) >= Math.abs(dy) ? (dy >= 0 ? 'DOWN' : 'UP') : dx >= 0 ? 'RIGHT' : 'LEFT';
    const candidates: Direction[] = [primary, secondary, ...ALL_DIRS.filter((d) => d !== primary && d !== secondary)];
    for (const dir of candidates) {
      const delta = DIR_DELTAS[dir];
      const nx = this.boss.x + delta.dx;
      const ny = this.boss.y + delta.dy;
      if (!this.blocksLos(nx, ny)) return dir;
    }
    return primary;
  }

  private hasDirectLos(ax: number, ay: number, bx: number, by: number): boolean {
    if (ax !== bx && ay !== by) return false;
    const dx = Math.sign(bx - ax);
    const dy = Math.sign(by - ay);
    let cx = ax + dx;
    let cy = ay + dy;
    while (cx !== bx || cy !== by) {
      if (this.blocksLos(cx, cy)) return false;
      cx += dx;
      cy += dy;
    }
    return true;
  }

  private moveBossOneStep(): void {
    if (!this.boss || this.boss.hp <= 0) return;
    const boss = this.boss;
    const idealMin = boss.phase === 1 ? 3 : 2;
    const idealMax = boss.phase === 1 ? 5 : 4;
    const bfsStep = this.bfsNextStep(boss.x, boss.y, this.player.x, this.player.y);
    let bestX = boss.x;
    let bestY = boss.y;
    let bestScore = Infinity;

    const options: Array<{ x: number; y: number }> = [{ x: boss.x, y: boss.y }];
    for (const dir of ALL_DIRS) {
      const d = DIR_DELTAS[dir];
      options.push({ x: boss.x + d.dx, y: boss.y + d.dy });
    }

    for (const opt of options) {
      if (this.blocksLos(opt.x, opt.y)) continue;
      if (opt.x === this.player.x && opt.y === this.player.y) continue;
      if (opt.x === this.exitPos.x && opt.y === this.exitPos.y) continue;
      if (boss.pylons.some((p) => p.x === opt.x && p.y === opt.y)) continue;
      if (boss.turrets.some((t) => t.x === opt.x && t.y === opt.y)) continue;

      const dist = manhattan(opt.x, opt.y, this.player.x, this.player.y);
      let penalty = 0;
      if (dist < idealMin) penalty += (idealMin - dist) * 6;
      if (dist > idealMax) penalty += (dist - idealMax) * 4;
      const clearLos = this.hasDirectLos(opt.x, opt.y, this.player.x, this.player.y);
      if (clearLos) {
        penalty -= 8;
      } else if (bfsStep && opt.x === bfsStep.x && opt.y === bfsStep.y) {
        penalty -= 5;
      }
      const centerDist = manhattan(opt.x, opt.y, Math.floor(this.width / 2), Math.floor(this.height / 2));
      const score = penalty + centerDist * 0.25 + this.prng() * 0.3;
      if (score < bestScore) {
        bestScore = score;
        bestX = opt.x;
        bestY = opt.y;
      }
    }

    boss.x = bestX;
    boss.y = bestY;
  }

  private computeBossTelegraphs(): void {
    if (!this.boss) return;
    const boss = this.boss;
    boss.telegraphCells = [];
    if (boss.hp <= 0 || boss.stance === 'OVERHEAT' || boss.stance === 'STAGGERED' || boss.stance === 'DEFEATED') {
      return;
    }

    const dx = this.player.x - boss.x;
    const dy = this.player.y - boss.y;
    boss.facing = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'RIGHT' : 'LEFT') : dy >= 0 ? 'DOWN' : 'UP';

    if (boss.stance === 'CHARGE_TELEGRAPH' && boss.chargeDir) {
      const d = DIR_DELTAS[boss.chargeDir];
      for (let step = 1; step <= 5; step++) {
        const cx = boss.x + d.dx * step;
        const cy = boss.y + d.dy * step;
        if (this.blocksLos(cx, cy)) break;
        boss.telegraphCells.push({ x: cx, y: cy, kind: 'CHARGE' });
      }
      return;
    }

    const cellMap = new Map<string, BossTelegraphCell>();
    const addCell = (x: number, y: number, kind: BossTelegraphCell['kind']) => {
      if (!this.inBounds(x, y)) return;
      const k = `${x},${y}`;
      const existing = cellMap.get(k);
      if (!existing || kind === 'CHARGE' || (kind === 'TURRET' && existing.kind === 'FIRE')) {
        cellMap.set(k, { x, y, kind });
      }
    };

    const traceRay = (sx: number, sy: number, dir: Direction, maxLen: number, kind: BossTelegraphCell['kind']) => {
      const d = DIR_DELTAS[dir];
      for (let step = 1; step <= maxLen; step++) {
        const cx = sx + d.dx * step;
        const cy = sy + d.dy * step;
        if (this.blocksLos(cx, cy)) break;
        addCell(cx, cy, kind);
      }
    };

    const fDelta = DIR_DELTAS[boss.facing];
    const perpX = fDelta.dy !== 0 ? 1 : 0;
    const perpY = fDelta.dx !== 0 ? 1 : 0;

    if (boss.phase === 1) {
      const perpDiff = perpX !== 0 ? this.player.x - boss.x : this.player.y - boss.y;
      const shift =
        perpDiff !== 0 && this.prng() < 0.65
          ? Math.sign(perpDiff)
          : perpDiff === 0 && this.prng() < 0.35
            ? this.prng() < 0.5
              ? -1
              : 1
            : 0;
      const ox = boss.x + perpX * shift;
      const oy = boss.y + perpY * shift;
      if (!this.blocksLos(ox, oy)) {
        traceRay(ox, oy, boss.facing, 13, 'FIRE');
      } else {
        traceRay(boss.x, boss.y, boss.facing, 13, 'FIRE');
      }
    } else if (boss.heat === 0) {
      // Opening shot of Phase 2/3 cycle: fast 1-lane aimed beam (+ alternating turret in Phase 3)
      traceRay(boss.x, boss.y, boss.facing, 13, 'FIRE');
      if (boss.phase === 3) {
        const activeTurrets = boss.turrets.filter((t) => t.active);
        if (activeTurrets.length > 0) {
          const turret = activeTurrets[this.bossTickCounter % activeTurrets.length];
          traceRay(turret.laneX, 1, 'DOWN', 13, 'TURRET');
        }
      }
    } else {
      // Heavy 3-lane wide barrage (requires 2-tile dodge or pillar cover!)
      for (const off of [-1, 0, 1]) {
        const ox = boss.x + perpX * off;
        const oy = boss.y + perpY * off;
        if (!this.blocksLos(ox, oy)) {
          traceRay(ox, oy, boss.facing, 13, 'FIRE');
        }
      }
      if (boss.phase === 3) {
        const sweepDir: Direction =
          fDelta.dy !== 0 ? (dx >= 0 ? 'RIGHT' : 'LEFT') : dy >= 0 ? 'DOWN' : 'UP';
        traceRay(boss.x, boss.y, sweepDir, 13, 'FIRE');

        const activeTurrets = boss.turrets.filter((t) => t.active);
        if (activeTurrets.length > 0) {
          const turret = activeTurrets[this.bossTickCounter % activeTurrets.length];
          traceRay(turret.laneX, 1, 'DOWN', 13, 'TURRET');
        }
      }
    }

    boss.telegraphCells = Array.from(cellMap.values());
  }

  private checkBossPhaseTransition(events: WorldEvent[]): void {
    if (!this.boss) return;
    const boss = this.boss;
    if (boss.hp <= 0) {
      boss.hp = 0;
      boss.stance = 'DEFEATED';
      boss.shieldActive = false;
      boss.chargeDir = null;
      boss.telegraphCells = [];
      for (const p of boss.pylons) p.active = false;
      for (const t of boss.turrets) t.active = false;
      events.push({
        type: 'BOSS_DEFEATED',
        x: boss.x,
        y: boss.y,
        label: `${boss.name} повержен! Шлюз эвакуации (E) открыт!`,
        moodAfter: this.getAudioMood(),
      });
      return;
    }

    if (boss.phase === 1 && boss.hp <= 10) {
      boss.phase = 2;
      boss.stance = 'BARRAGE';
      boss.stanceTurnsLeft = 0;
      boss.heat = 0;
      boss.maxHeat = 2;
      boss.shieldActive = true;
      boss.chargeDir = null;
      for (const p of boss.pylons) {
        p.active = true;
        p.respawnTurns = 0;
      }
      events.push({
        type: 'BOSS_PHASE_SHIFT',
        x: boss.x,
        y: boss.y,
        label: 'ФАЗА 2: ЩИТ И ТАРАН! Отстреливай пилоны (P) или подставляй колонны под таран!',
        moodAfter: this.getAudioMood(),
      });
    }

    if (boss.phase === 2 && boss.hp <= 5) {
      boss.phase = 3;
      boss.stance = 'BARRAGE';
      boss.stanceTurnsLeft = 0;
      boss.heat = 0;
      boss.maxHeat = 2;
      boss.shieldActive = true;
      boss.chargeDir = null;
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          if (this.tiles[y][x] === 'COVER') {
            this.tiles[y][x] = 'FLOOR';
          }
        }
      }
      for (const p of boss.pylons) {
        p.active = true;
        p.respawnTurns = 0;
      }
      for (const t of boss.turrets) {
        t.active = true;
      }
      events.push({
        type: 'COVER_DESTROYED',
        x: boss.x,
        y: boss.y,
        label: 'Укрытия на крыше разрушены ударной волной!',
        moodAfter: this.getAudioMood(),
      });
      events.push({
        type: 'BOSS_PHASE_SHIFT',
        x: boss.x,
        y: boss.y,
        label: 'ФАЗА 3: КРАСНЫЙ ПРОТОКОЛ! Активированы турели крыши — используй уворот с проверкой направлений!',
        moodAfter: this.getAudioMood(),
      });
    }
  }

  private advanceBossTick(events: WorldEvent[]): void {
    if (!this.boss || this.boss.hp <= 0) return;
    const boss = this.boss;
    this.bossTickCounter++;

    for (const p of boss.pylons) {
      if (!p.active && p.respawnTurns > 0) {
        p.respawnTurns--;
        if (p.respawnTurns === 0 && boss.phase >= 2) {
          p.active = true;
        }
      }
    }

    let resolvedCharge = false;
    if (boss.stance === 'CHARGE_TELEGRAPH' && boss.chargeDir) {
      resolvedCharge = true;
      const dir = boss.chargeDir;
      const d = DIR_DELTAS[dir];
      const startX = boss.x;
      const startY = boss.y;
      let crashedWall = false;

      for (let step = 1; step <= 5; step++) {
        const nx = boss.x + d.dx;
        const ny = boss.y + d.dy;
        if (this.blocksLos(nx, ny)) {
          crashedWall = true;
          break;
        }
        if (nx === this.player.x && ny === this.player.y) {
          if (!this.dodgingThisTick) {
            this.player.hp--;
            events.push({
              type: 'ENEMY_ATTACK',
              x: this.player.x,
              y: this.player.y,
              label: 'Сокрушительный таран Железного Архитектора!',
              moodAfter: this.getAudioMood(),
            });
            break;
          }
          if (!this.blocksLos(nx + d.dx, ny + d.dy)) {
            boss.x = nx + d.dx;
            boss.y = ny + d.dy;
            step++;
            continue;
          }
          break;
        }
        boss.x = nx;
        boss.y = ny;
      }

      events.push({
        type: 'BOSS_CHARGE',
        fromX: startX,
        fromY: startY,
        x: boss.x,
        y: boss.y,
        dir,
        moodAfter: this.getAudioMood(),
      });

      boss.chargeDir = null;
      boss.telegraphCells = [];
      if (crashedWall) {
        boss.stance = 'STAGGERED';
        boss.stanceTurnsLeft = 2;
        boss.shieldActive = false;
        events.push({
          type: 'BOSS_STAGGER',
          x: boss.x,
          y: boss.y,
          label: 'Босс врезался в опору! ОГЛУШЕНИЕ (2 такта) — бей ножом для 3× крита!',
          moodAfter: this.getAudioMood(),
        });
      } else {
        boss.stance = 'OVERHEAT';
        boss.stanceTurnsLeft = 2;
        boss.shieldActive = false;
      }
    } else if (boss.telegraphCells.length > 0) {
      const beams: Array<{ fromX: number; fromY: number; x: number; y: number; kind?: 'FIRE' | 'TURRET' }> = [];
      const fireByLane = new Map<number, { x: number; y: number; dist: number }>();
      const horizontalBoss = boss.facing === 'E' || boss.facing === 'W';
      for (const cell of boss.telegraphCells) {
        if (cell.kind === 'FIRE') {
          const laneKey = horizontalBoss ? cell.y : cell.x;
          const dist = Math.abs(cell.x - boss.x) + Math.abs(cell.y - boss.y);
          const prev = fireByLane.get(laneKey);
          if (!prev || dist > prev.dist) {
            fireByLane.set(laneKey, { x: cell.x, y: cell.y, dist });
          }
        }
      }
      for (const far of fireByLane.values()) {
        const originX = horizontalBoss ? boss.x : far.x;
        const originY = horizontalBoss ? far.y : boss.y;
        beams.push({ fromX: originX, fromY: originY, x: far.x, y: far.y, kind: 'FIRE' });
      }
      for (const turret of boss.turrets) {
        if (!turret.active) continue;
        let farTurret: { x: number; y: number; dist: number } | null = null;
        for (const cell of boss.telegraphCells) {
          if (cell.kind === 'TURRET' && cell.x === turret.x) {
            const dist = Math.abs(cell.y - turret.y);
            if (!farTurret || dist > farTurret.dist) {
              farTurret = { x: cell.x, y: cell.y, dist };
            }
          }
        }
        if (farTurret) {
          beams.push({ fromX: turret.x, fromY: turret.y, x: farTurret.x, y: farTurret.y, kind: 'TURRET' });
        }
      }
      events.push({
        type: 'BOSS_FIRE',
        fromX: boss.x,
        fromY: boss.y,
        x: this.player.x,
        y: this.player.y,
        dir: boss.facing,
        beams: beams.length > 0 ? beams : undefined,
        moodAfter: this.getAudioMood(),
      });
      const hitCell = boss.telegraphCells.find((c) => c.x === this.player.x && c.y === this.player.y);
      if (hitCell) {
        const covered =
          this.player.crouched &&
          this.isNearCover(this.player.x, this.player.y) &&
          hitCell.kind === 'FIRE';
        if (!this.dodgingThisTick && !covered) {
          this.player.hp--;
          events.push({
            type: 'ENEMY_ATTACK',
            x: this.player.x,
            y: this.player.y,
            label: hitCell.kind === 'TURRET' ? 'Попадание настенной турели!' : 'Боец попал под залп босса!',
            moodAfter: this.getAudioMood(),
          });
        }
      }
    }

    if (!resolvedCharge) {
      if (boss.stance === 'OVERHEAT' || boss.stance === 'STAGGERED') {
        boss.stanceTurnsLeft--;
        if (boss.stanceTurnsLeft <= 0) {
          boss.stance = 'BARRAGE';
          boss.heat = 0;
          boss.shieldActive = boss.phase === 1 || boss.pylons.some((p) => p.active);
        }
      } else if (boss.stance === 'BARRAGE') {
        boss.heat++;
        if (boss.phase === 1 && boss.heat >= 3) {
          boss.stance = 'OVERHEAT';
          boss.stanceTurnsLeft = 2;
          boss.shieldActive = false;
        } else if (boss.phase >= 2 && boss.heat >= 2) {
          boss.stance = 'CHARGE_TELEGRAPH';
          boss.chargeDir = this.pickBossChargeDir();
        } else {
          this.moveBossOneStep();
        }
      }
    }

    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.phase = 'MISSION_KO';
      events.push({
        type: 'PLAYER_KO',
        x: this.player.x,
        y: this.player.y,
        label: 'Боец пал в схватке с Железным Архитектором',
        moodAfter: this.getAudioMood(),
      });
    }
  }

  private checkEnvironmentDetection(events: WorldEvent[]): void {
    // Active laser check (always triggers even if crouched!)
    for (const l of this.lasers) {
      if (l.enabled && l.cells.some((c) => c.x === this.player.x && c.y === this.player.y)) {
        this.triggerAlarm(`Пересечён лазер ${l.id}`, events);
        return;
      }
    }

    if (this.player.crouched && this.isNearCover(this.player.x, this.player.y)) {
      return;
    }

    for (const cam of this.cameras) {
      if (this.getCameraDangerCells(cam).some((c) => c.x === this.player.x && c.y === this.player.y)) {
        this.triggerAlarm(`Обнаружение камерой ${cam.id}`, events);
        return;
      }
    }

    for (const e of this.enemies) {
      if (e.isGbr || e.status !== 'active') continue;
      if (this.getEnemyVisionCells(e).some((c) => c.x === this.player.x && c.y === this.player.y)) {
        this.triggerAlarm(`Патрульный (${e.id}) заметил агента`, events);
        return;
      }
    }
  }

  private isAlgoContractCompleted(): boolean {
    switch (this.levelDef.algoContract.kind) {
      case 'REPEAT_BONUS':
        return this.effectiveRepeat || this.effectiveWhile;
      case 'CONDITION':
        return this.effectiveCondition;
      case 'WHILE_LOOP':
        return this.effectiveWhile;
      case 'NESTED_LOOP_OR_IF':
        return this.effectiveNestedLoopCondition;
      case 'SUBPROGRAM_AND_LOGIC':
        return this.effectiveSubprogram && (this.effectiveRepeat || this.effectiveWhile || this.effectiveCondition);
      case 'BOSS_REACTIVE_AI':
        return (this.effectiveRepeat || this.effectiveWhile) && this.effectiveCondition;
    }
  }

  private syncMetricsFromTurn(): void {
    const m = this.activeTurnMetrics;
    if (!m) return;
    if (m.effectiveRepeat) this.effectiveRepeat = true;
    if (m.effectiveWhile) this.effectiveWhile = true;
    if (m.effectiveCondition) this.effectiveCondition = true;
    if (m.effectiveNestedLoopCondition) this.effectiveNestedLoopCondition = true;
    if (m.effectiveSubprogram) this.effectiveSubprogram = true;
    if (this.effectiveRepeat || this.effectiveWhile) this.usedLoops = true;
    if (this.effectiveCondition) this.usedConditions = true;
    if (this.effectiveSubprogram) this.usedSubprograms = true;
  }

  private addRadioIdsNoise(label: string, alarmReason: string, events: WorldEvent[]): void {
    this.idsNoise = Math.min(this.idsMaxNoise, this.idsNoise + 1);
    events.push({
      type: 'RADIO_INTERCEPT',
      x: this.player.x,
      y: this.player.y,
      label,
      moodAfter: this.getAudioMood(),
    });
    if (this.idsNoise >= this.idsMaxNoise) {
      this.triggerAlarm(alarmReason, events);
    }
  }

  private finalizeProgramTurn(events: WorldEvent[], applyTurnEnd: boolean): boolean {
    if (this.activeTurnFinalized) return false;
    this.activeTurnFinalized = true;
    this.syncMetricsFromTurn();
    if (!this.activeTurnHasNonHelpAction) return false;

    this.radioTransmissions++;
    this.totalLocCount += this.activeTurnLoc;

    if (this.levelDef.cleanRadioBudget !== null && this.radioTransmissions > this.levelDef.cleanRadioBudget) {
      this.addRadioIdsNoise(
        'Пеленг эфира: частые рапорты (+1 IDS) — объединяй шаги в циклы!',
        'Пеленг частых радиорапортов',
        events
      );
    }

    if (this.levelDef.cleanRadioBudget !== null && this.activeTurnMaxConsecutiveMove >= 4) {
      this.addRadioIdsNoise(
        'Затянутый рапорт (4+ одинаковых шага подряд, +1 IDS) — сверни в «нц N раз»!',
        'Перехват затянутого рапорта',
        events
      );
    }

    let skipEtaDecrement = false;
    if (this.activeTurnMetrics && this.activeTurnMetrics.loopActionsCount >= 3) {
      if (applyTurnEnd && this.alarmTriggered && !this.gbrSpawned && this.loopEtaSavesUsed < 2) {
        skipEtaDecrement = true;
        this.loopEtaSavesUsed++;
        this.lastAlgoPerkMessage = 'Чёткий рапорт в цикле: бригада задержана (+1 ход к ETA)';
        events.push({
          type: 'ALGO_PERK',
          x: this.player.x,
          y: this.player.y,
          label: this.lastAlgoPerkMessage,
          moodAfter: this.getAudioMood(),
        });
      } else if (!this.alarmTriggered && this.idsNoise > 0 && !this.loopNoiseCleanUsed) {
        this.idsNoise = Math.max(0, this.idsNoise - 1);
        this.loopNoiseCleanUsed = true;
        this.lastAlgoPerkMessage = 'Сжатый рапорт в цикле: радиошум IDS −1';
        events.push({
          type: 'ALGO_PERK',
          x: this.player.x,
          y: this.player.y,
          label: this.lastAlgoPerkMessage,
          moodAfter: this.getAudioMood(),
        });
      }
    }

    if (this.isBossLevel() && this.boss && this.boss.hp > 0) {
      this.boss.heat = 0;
      this.boss.stance = 'BARRAGE';
      this.boss.stanceTurnsLeft = 0;
      this.boss.chargeDir = null;
      this.boss.shieldActive = this.boss.phase === 1 || this.boss.pylons.some((p) => p.active);
      this.computeBossTelegraphs();
    }

    return skipEtaDecrement;
  }

  private finalizeVictory(events: WorldEvent[]): void {
    this.phase = 'EXTRACTION';
    this.activeProgramGen = null;

    let styleBadge: StyleBadge = 'GHOST';
    let outcomeBranch: OutcomeBranch = 'stealth';
    let styleBonus = 500;
    let alarmPenalty = 0;

    if (this.isBossLevel()) {
      styleBadge = 'COMBAT';
      outcomeBranch = 'combat_gbr';
      styleBonus = 500;
      alarmPenalty = 0;
    } else if (this.gbrSpawned) {
      styleBadge = 'COMBAT';
      outcomeBranch = 'combat_gbr';
      styleBonus = 300;
      alarmPenalty = 100;
    } else if (this.alarmTriggered) {
      styleBadge = 'ESCAPE';
      outcomeBranch = 'escape_before_gbr';
      styleBonus = 350;
      alarmPenalty = 50;
    }

    const baseClear = 1000;
    const timeBonus = Math.max(0, Math.min(350, (12 - this.turnIndex) * 35));
    const locTotal = this.totalLocCount || this.lastLocCount;
    const contractDone = this.isAlgoContractCompleted();
    let algoBonus = 0;
    if (this.usedLoops) algoBonus += 120;
    if (this.usedConditions) algoBonus += 120;
    if (this.usedSubprograms) algoBonus += 150;
    if (locTotal > 0 && locTotal <= this.levelDef.parLoc) algoBonus += 100;
    if (contractDone) algoBonus += 120;
    algoBonus = Math.min(480, algoBonus);

    const score = Math.max(400, baseClear + timeBonus + styleBonus + algoBonus - alarmPenalty);
    let grade: RankGrade =
      score >= 1900 ? 'S' : score >= 1500 ? 'A' : score >= 1100 ? 'B' : 'C';
    if (grade === 'S' && this.levelDef.algoContract.requiredForRankS && !contractDone) {
      grade = 'A';
    }

    this.lastResult = {
      levelId: this.levelDef.id,
      mask: this.mask,
      styleBadge,
      outcomeBranch,
      grade,
      score,
      baseClear,
      timeBonus,
      styleBonus,
      algoBonus,
      alarmPenalty,
      locCount: locTotal,
      parLoc: this.levelDef.parLoc,
      usedLoops: this.usedLoops,
      usedConditions: this.usedConditions,
      usedSubprograms: this.usedSubprograms,
      algoContractCompleted: contractDone,
      algoContractLabel: this.levelDef.algoContract.label,
      radioTransmissions: this.radioTransmissions,
      cleanRadioBudget: this.levelDef.cleanRadioBudget,
      linuxCommandsCount: this.linux.getCommandsCount(),
      turnsUsed: this.turnIndex,
      timeSpentSec: Math.max(1, this.turnIndex * 4),
    };

    events.push({
      type: 'EXTRACTION',
      x: this.player.x,
      y: this.player.y,
      label: `Эвакуация завершена [${styleBadge} • ранг ${grade}]`,
      moodAfter: this.getAudioMood(),
    });
  }

  private decrementTurnEtaAndTick(events: WorldEvent[], skipEtaDecrement = false): void {
    if (this.player.dashCooldown > 0) {
      this.player.dashCooldown--;
    }
    if (!skipEtaDecrement && this.alarmTriggered && !this.gbrSpawned) {
      this.gbrEtaTurns--;
      this.gbrEtaSec = Math.max(0, Math.round((this.gbrEtaTurns / this.gbrEtaMaxTurns) * this.levelDef.gbrEtaSec));
      if (this.gbrEtaTurns <= 0) {
        this.spawnGbrSquad(events);
      }
    }
    this.turnTimeLeftSec = this.turnTimeMaxSec;
  }

  execLinuxCommand(rawLine: string): { result: LinuxExecResult; events: WorldEvent[]; snapshot: WorldSnapshot } {
    if (this.phase === 'EXTRACTION' || this.phase === 'MISSION_KO') {
      return {
        result: {
          output: 'Миссия уже завершена.',
          exitCode: 1,
          noiseDelta: 0,
          commandTickCost: 0,
          effects: [],
          objectiveCompletedNow: false,
        },
        events: [],
        snapshot: this.getSnapshot(),
      };
    }

    const res = this.linux.exec(rawLine);
    const events: WorldEvent[] = [];

    for (const eff of res.effects) {
      if (eff.type === 'UNLOCK_DOOR') {
        for (const d of this.doors) {
          if (!eff.doorId || d.id === eff.doorId) {
            d.open = true;
            events.push({ type: 'DOOR_OPENED', x: d.x, y: d.y, moodAfter: this.getAudioMood() });
          }
        }
      } else if (eff.type === 'DISABLE_CAMERA') {
        for (const c of this.cameras) {
          if (!eff.cameraId || c.id === eff.cameraId) {
            c.enabled = false;
            c.disabledTurns = 999;
            events.push({ type: 'CAMERA_DISABLED', x: c.x, y: c.y, moodAfter: this.getAudioMood() });
          }
        }
      } else if (eff.type === 'DISABLE_LASER') {
        for (const l of this.lasers) {
          if (!eff.laserId || l.id === eff.laserId) {
            l.enabled = false;
            l.disabledTurns = 999;
            events.push({ type: 'LASER_DISABLED', x: l.cells[0]?.x, y: l.cells[0]?.y, moodAfter: this.getAudioMood() });
          }
        }
      } else if (eff.type === 'COMPLETE_HACK') {
        this.hackCompleted = true;
        if (
          this.levelDef.hackArtifact &&
          !this.inventory.some((entry) => entry.id === this.levelDef.hackArtifact?.id)
        ) {
          this.inventory.push({
            ...this.levelDef.hackArtifact,
            origin: 'hack',
            collectedAtTurn: this.turnIndex,
          });
        }
        events.push({
          type: 'TERMINAL_HACKED',
          x: this.terminalPos.x,
          y: this.terminalPos.y,
          label: 'Данные целевого ПК получены',
          moodAfter: this.getAudioMood(),
        });
      } else if (eff.type === 'TRIGGER_ALARM') {
        this.triggerAlarm(eff.reason, events);
      }
    }

    if (res.noiseDelta > 0) {
      this.idsNoise += res.noiseDelta;
      if (this.idsNoise >= this.idsMaxNoise) {
        this.triggerAlarm('IDS-сигнализация: превышен лимит ошибок в терминале', events);
      }
    }

    if (res.commandTickCost > 0) {
      const cmdCount = this.linux.getCommandsCount();
      if (cmdCount % 3 === 0) {
        this.advanceWorldEntities(events);
      }
      if (this.alarmTriggered && !this.gbrSpawned && cmdCount % 4 === 0) {
        this.gbrEtaTurns--;
        if (this.gbrEtaTurns <= 0) {
          this.spawnGbrSquad(events);
        }
      }
    }

    this.refreshTelegraphs();
    return { result: res, events, snapshot: this.getSnapshot() };
  }

  prepareProgramTurn(source: string): { ok: true; program: ProgramNode } | { ok: false; errors: KumirError[] } {
    this.lastError = null;
    const compiled = compileKumir(source);
    if (!compiled.ok) {
      this.lastError = compiled.errors[0];
      return compiled;
    }

    if (this.isBossLevel() && this.boss && this.boss.hp > 0) {
      const entryKey = compiled.program.entryAlg.trim().toLowerCase().replace(/ё/g, 'е');
      const entryAlg = compiled.program.algorithms[entryKey];
      const isPureHelp =
        entryAlg &&
        entryAlg.body.length === 1 &&
        entryAlg.body[0].kind === 'ACTION' &&
        entryAlg.body[0].action === 'HELP';

      const hasLoopOf3Plus = (stmts: ProgramNode['algorithms'][string]['body']): boolean =>
        stmts.some((s) => {
          if (s.kind === 'WHILE') return s.body.length > 0;
          if (s.kind === 'REPEAT') return (s.count >= 3 && s.body.length > 0) || hasLoopOf3Plus(s.body);
          if (s.kind === 'IF') {
            return hasLoopOf3Plus(s.thenBranch) || Boolean(s.elseBranch && hasLoopOf3Plus(s.elseBranch));
          }
          return false;
        });

      const hasReactiveLoop = Object.values(compiled.program.algorithms).some((alg) => hasLoopOf3Plus(alg.body));
      if (!isPureHelp && (!compiled.program.usedLoops || !compiled.program.usedConditions || !hasReactiveLoop)) {
        const err: KumirError = {
          code: 'E_BOSS_REACTIVE_REQUIRED',
          line: 1,
          column: 1,
          messageRu:
            'РЭБ крыши глушит одиночные команды и слепые циклы! Напиши цикл (минимум «нц 3 раз» или «нц пока») с ветвлением «если ... то ... все».',
          isFatalToTurn: true,
        };
        this.lastError = err;
        return { ok: false, errors: [err] };
      }
    }

    this.lastLocCount = compiled.program.locCount;
    this.activeTurnLoc = compiled.program.locCount;
    this.activeTurnMaxConsecutiveMove = compiled.program.maxConsecutiveSameMove;
    this.activeTurnHasNonHelpAction = false;
    this.activeTurnFinalized = false;
    this.activeTurnMetrics = createEmptyRuntimeMetrics();

    this.activeProgramGen = executeKumirProgram(
      compiled.program,
      this.createSensorReader(),
      this.activeTurnMetrics
    );
    return compiled;
  }

  stepNextAction(): {
    done: boolean;
    openedTerminal: boolean;
    openedHelp: boolean;
    helpTopic?: string;
    events: WorldEvent[];
    error: KumirError | null;
    snapshot: WorldSnapshot;
  } {
    const events: WorldEvent[] = [];
    if (!this.activeProgramGen) {
      return { done: true, openedTerminal: false, openedHelp: false, events, error: null, snapshot: this.getSnapshot() };
    }

    if (this.totalStepsSession >= KUMIR_LIMITS.MAX_TOTAL_STEPS_SESSION) {
      const err: KumirError = {
        code: 'E_RT_INFINITE_LOOP',
        line: this.activeLine ?? 1,
        column: 1,
        messageRu: `Превышен лимит шагов сессии (${KUMIR_LIMITS.MAX_TOTAL_STEPS_SESSION}). Перезапустите уровень [R].`,
        isFatalToTurn: true,
      };
      this.lastError = err;
      this.activeProgramGen = null;
      return { done: true, openedTerminal: false, openedHelp: false, events, error: err, snapshot: this.getSnapshot() };
    }

    const next = this.activeProgramGen.next();
    if (next.done) {
      const fin = next.value;
      if (fin.status === 'RUNTIME_ERROR') {
        this.lastError = fin.error;
        this.activeLine = fin.error.line;
      } else {
        this.activeLine = null;
      }
      this.activeProgramGen = null;
      const skipEta = this.finalizeProgramTurn(events, true);
      this.turnIndex++;
      this.decrementTurnEtaAndTick(events, skipEta);
      return {
        done: true,
        openedTerminal: false,
        openedHelp: false,
        events,
        error: this.lastError,
        snapshot: this.getSnapshot(),
      };
    }

    const yielded = next.value;
    if (yielded.status !== 'YIELD_ACTION') {
      this.activeProgramGen = null;
      return { done: true, openedTerminal: false, openedHelp: false, events, error: null, snapshot: this.getSnapshot() };
    }

    this.totalStepsSession++;
    this.activeLine = yielded.line;
    const req = yielded.request;
    if (req.action !== 'HELP') {
      this.activeTurnHasNonHelpAction = true;
    }
    let openedTerminal = false;

    const failTurn = (code: KumirError['code'], msg: string, crashWall = false) => {
      const err: KumirError = {
        code,
        line: req.line,
        column: 1,
        messageRu: msg,
        isFatalToTurn: true,
      };
      this.lastError = err;
      this.activeProgramGen = null;
      if (crashWall) {
        this.idsNoise = Math.min(this.idsMaxNoise, this.idsNoise + 1);
        events.push({
          type: 'WALL_CRASH',
          line: req.line,
          x: this.player.x,
          y: this.player.y,
          label: msg,
          moodAfter: this.getAudioMood(),
        });
        if (this.idsNoise >= this.idsMaxNoise) {
          this.triggerAlarm('Громкое столкновение привлекло охрану', events);
        }
      }
      this.finalizeProgramTurn(events, false);
      this.turnIndex++;
      this.decrementTurnEtaAndTick(events);
      return { done: true, openedTerminal: false, openedHelp: false, events, error: err, snapshot: this.getSnapshot() };
    };

    switch (req.action) {
      case 'HELP': {
        this.totalStepsSession = Math.max(0, this.totalStepsSession - 1);
        this.activeLine = null;
        this.activeProgramGen = null;
        events.push({
          type: 'HELP_OPENED',
          line: req.line,
          label: req.topic || 'all',
          moodAfter: this.getAudioMood(),
        });
        return {
          done: true,
          openedTerminal: false,
          openedHelp: true,
          helpTopic: req.topic,
          events,
          error: null,
          snapshot: this.getSnapshot(),
        };
      }

      case 'INTERACT': {
        const target = this.findInteractableTarget(req.dir);
        if (!target) {
          if (manhattan(this.player.x, this.player.y, this.terminalPos.x, this.terminalPos.y) <= 1) {
            return failTurn(
              'E_RT_NO_TARGET',
              `Строка ${req.line}: рядом служебный ПК — для подключения введите «подключиться».`
            );
          }
          return failTurn(
            'E_RT_NO_TARGET',
            `Строка ${req.line}: рядом нет предмета интерьера для осмотра (ящика, цветка, урны или мебели). Подойдите к маркеру [?].`
          );
        }
        target.inspected = true;
        const artifact = buildArtifactFromInteractable(target, this.turnIndex);
        if (!this.inventory.some((entry) => entry.id === artifact.id)) {
          this.inventory.push(artifact);
        }
        this.lastInspectMessage = `${artifact.title}: ${artifact.documentText || artifact.thoughtText || target.inspectText}`;
        if (!this.collectedIntel.some((entry) => entry.id === target.id)) {
          this.collectedIntel.push({
            id: target.id,
            name: target.name,
            text: artifact.documentText || artifact.thoughtText || target.inspectText,
            code: target.intelCode,
            category: target.category,
          });
        }
        events.push({
          type: 'OBJECT_INSPECTED',
          line: req.line,
          x: target.x,
          y: target.y,
          label: this.lastInspectMessage,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'MOVE': {
        const dir = req.dir || this.player.facing;
        this.player.facing = dir;
        this.player.crouched = false;
        const delta = DIR_DELTAS[dir];
        const nx = this.player.x + delta.dx;
        const ny = this.player.y + delta.dy;
        if (!this.isPassable(nx, ny)) {
          return failTurn(
            'E_RT_WALL_CRASH',
            `Строка ${req.line}: боец упёрся в стену или закрытую дверь. Используй датчик «свободно» или «выбить дверь».`,
            true
          );
        }
        const bossAtTarget = this.boss && this.boss.hp > 0 && this.boss.x === nx && this.boss.y === ny;
        const enemyAtTarget = this.enemies.find((e) => e.x === nx && e.y === ny && e.status === 'active');
        if (enemyAtTarget || bossAtTarget) {
          // Stepping directly into an active enemy or boss triggers melee contact
          this.player.hp--;
          events.push({
            type: 'ENEMY_ATTACK',
            x: nx,
            y: ny,
            label: bossAtTarget ? `Столкновение с ${this.boss!.name}` : `Столкновение с ${enemyAtTarget!.kind}`,
            moodAfter: this.getAudioMood(),
          });
          if (this.player.hp <= 0) {
            this.phase = 'MISSION_KO';
            events.push({ type: 'PLAYER_KO', x: nx, y: ny, moodAfter: this.getAudioMood() });
            this.activeProgramGen = null;
            return { done: true, openedTerminal: false, openedHelp: false, events, error: null, snapshot: this.getSnapshot() };
          }
          break;
        }
        const prevX = this.player.x;
        const prevY = this.player.y;
        this.player.x = nx;
        this.player.y = ny;
        this.player.stepsTaken++;
        events.push({
          type: 'ROBOT_MOVED',
          line: req.line,
          fromX: prevX,
          fromY: prevY,
          x: nx,
          y: ny,
          dir,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'DASH': {
        if (this.player.dashCooldown > 0) {
          return failTurn(
            'E_RT_DASH_COOLDOWN',
            `Строка ${req.line}: «рывок» ещё перезаряжается (${this.player.dashCooldown} ход.).`
          );
        }
        const dir = req.dir || this.player.facing;
        this.player.facing = dir;
        this.player.crouched = false;
        const delta = DIR_DELTAS[dir];
        const fromX = this.player.x;
        const fromY = this.player.y;
        let moved = 0;
        for (let step = 0; step < 2; step++) {
          const nx = this.player.x + delta.dx;
          const ny = this.player.y + delta.dy;
          if (!this.isPassable(nx, ny) || (this.boss && this.boss.hp > 0 && this.boss.x === nx && this.boss.y === ny)) {
            if (moved === 0) {
              return failTurn('E_RT_WALL_CRASH', `Строка ${req.line}: «рывок» невозможен — впереди препятствие.`, true);
            }
            break;
          }
          this.player.x = nx;
          this.player.y = ny;
          moved++;
        }
        this.player.dashCooldown = this.mask === 'tony' ? 1 : 2;
        this.player.stepsTaken += moved;
        events.push({
          type: 'ROBOT_DASHED',
          line: req.line,
          fromX,
          fromY,
          x: this.player.x,
          y: this.player.y,
          dir,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'PAINT': {
        const key = `${this.player.x},${this.player.y}`;
        const wasNew = !this.paintedSet.has(key);
        this.paintedSet.add(key);
        let relayMsg: string | undefined;
        if (wasNew && this.requiredPaintKeys.has(key)) {
          const singleSpec = this.levelDef.relayEffects?.find(
            (r) =>
              (r.x === undefined || r.x === this.player.x) &&
              (r.y === undefined || r.y === this.player.y)
          );
          if (singleSpec) {
            this.applyRelayEffect(singleSpec, events);
            relayMsg = singleSpec.message;
          }
          if (this.levelDef.allRelaysEffect && this.areAllRequiredRelaysPainted()) {
            this.applyRelayEffect(this.levelDef.allRelaysEffect, events);
            relayMsg = this.levelDef.allRelaysEffect.message;
          }
          this.refreshTelegraphs();
        }
        events.push({
          type: 'TILE_PAINTED',
          line: req.line,
          x: this.player.x,
          y: this.player.y,
          label: relayMsg,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'SHOOT': {
        if (!this.player.weaponsEnabled) {
          return failTurn(
            'E_RT_NO_WEAPON',
            `Строка ${req.line}: импульсный пистолет выдаётся только на финальном штурме крыши (Уровень 6).`
          );
        }
        if (this.player.ammo <= 0) {
          return failTurn(
            'E_RT_NO_AMMO',
            `Строка ${req.line}: обойма пуста! Выполни «перезарядка» или атакуй «нож» вплотную (+2 патрона).`
          );
        }
        const dir = this.resolveCombatAimDir(req.dir, 'shoot');
        this.player.facing = dir;
        this.player.crouched = false;
        this.player.ammo--;

        const d = DIR_DELTAS[dir];
        let endX = this.player.x;
        let endY = this.player.y;
        let hitPylon = null as typeof this.boss extends null ? never : NonNullable<typeof this.boss>['pylons'][number] | null;
        let hitBoss = false;

        for (let dist = 1; dist <= 9; dist++) {
          const cx = this.player.x + d.dx * dist;
          const cy = this.player.y + d.dy * dist;
          if (this.blocksLos(cx, cy)) break;
          endX = cx;
          endY = cy;
          if (this.boss && this.boss.hp > 0) {
            const pylon = this.boss.pylons.find((p) => p.active && p.x === cx && p.y === cy);
            if (pylon) {
              hitPylon = pylon;
              break;
            }
            if (this.boss.x === cx && this.boss.y === cy) {
              hitBoss = true;
              break;
            }
          }
        }

        events.push({
          type: 'PLAYER_SHOT',
          line: req.line,
          fromX: this.player.x,
          fromY: this.player.y,
          x: endX,
          y: endY,
          dir,
          moodAfter: this.getAudioMood(),
        });

        if (hitPylon && this.boss) {
          hitPylon.active = false;
          hitPylon.respawnTurns = 5;
          this.boss.shieldActive = false;
          events.push({
            type: 'PYLON_DESTROYED',
            line: req.line,
            x: hitPylon.x,
            y: hitPylon.y,
            label: 'Энергопилон сбит — щит босса отключён!',
            moodAfter: this.getAudioMood(),
          });
        } else if (hitBoss && this.boss) {
          const shieldBlocks =
            this.boss.shieldActive &&
            this.boss.stance !== 'OVERHEAT' &&
            this.boss.stance !== 'STAGGERED';
          if (shieldBlocks) {
            events.push({
              type: 'BOSS_SHIELD_BLOCK',
              line: req.line,
              x: this.boss.x,
              y: this.boss.y,
              blocked: true,
              label: 'Рикошет от щита босса! Жди перегрева, бей ножом или сбей пилон.',
              moodAfter: this.getAudioMood(),
            });
          } else {
            this.boss.hp = Math.max(0, this.boss.hp - 1);
            events.push({
              type: 'BOSS_HIT',
              line: req.line,
              x: this.boss.x,
              y: this.boss.y,
              damage: 1,
              label: `Попадание из пистолета (−1 HP, осталось ${this.boss.hp}/${this.boss.maxHp})`,
              moodAfter: this.getAudioMood(),
            });
            this.checkBossPhaseTransition(events);
          }
        }
        break;
      }

      case 'RELOAD': {
        if (!this.player.weaponsEnabled) {
          return failTurn(
            'E_RT_NO_WEAPON',
            `Строка ${req.line}: перезарядка доступна только с боевым комплектом на Уровне 6.`
          );
        }
        this.player.ammo = this.player.maxAmmo;
        events.push({
          type: 'PLAYER_RELOAD',
          line: req.line,
          x: this.player.x,
          y: this.player.y,
          label: `Обойма перезаряжена (${this.player.ammo}/${this.player.maxAmmo})`,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'KNIFE': {
        if (!this.player.weaponsEnabled) {
          return failTurn(
            'E_RT_NO_WEAPON',
            `Строка ${req.line}: тактический нож доступен только на финальном штурме (Уровень 6).`
          );
        }
        const dir = this.resolveCombatAimDir(req.dir, 'knife');
        this.player.facing = dir;
        this.player.crouched = false;
        const d = DIR_DELTAS[dir];
        const tx = this.player.x + d.dx;
        const ty = this.player.y + d.dy;

        events.push({
          type: 'KNIFE_SLASH',
          line: req.line,
          fromX: this.player.x,
          fromY: this.player.y,
          x: tx,
          y: ty,
          dir,
          moodAfter: this.getAudioMood(),
        });

        if (this.boss && this.boss.hp > 0) {
          const hitPylon = this.boss.pylons.find((p) => p.active && p.x === tx && p.y === ty);
          if (hitPylon) {
            hitPylon.active = false;
            hitPylon.respawnTurns = 5;
            this.boss.shieldActive = false;
            events.push({
              type: 'PYLON_DESTROYED',
              line: req.line,
              x: hitPylon.x,
              y: hitPylon.y,
              label: 'Энергопилон перерезан ножом — щит босса снят!',
              moodAfter: this.getAudioMood(),
            });
            break;
          }

          if (this.boss.x === tx && this.boss.y === ty) {
            const dmg =
              this.boss.stance === 'STAGGERED' ? 3 : this.boss.stance === 'OVERHEAT' ? 2 : 1;
            const ammoGain = dmg >= 2 ? 2 : 1;
            if (this.boss.shieldActive) {
              this.boss.shieldActive = false;
            }
            this.boss.hp = Math.max(0, this.boss.hp - dmg);
            this.player.ammo = Math.min(this.player.maxAmmo, this.player.ammo + ammoGain);
            events.push({
              type: 'BOSS_HIT',
              line: req.line,
              x: this.boss.x,
              y: this.boss.y,
              damage: dmg,
              label: `Удар ножом (−${dmg} HP, +${ammoGain} патр., осталось ${this.boss.hp}/${this.boss.maxHp})`,
              moodAfter: this.getAudioMood(),
            });
            this.checkBossPhaseTransition(events);
          }
        }
        break;
      }

      case 'DODGE': {
        if (!this.player.weaponsEnabled) {
          return failTurn(
            'E_RT_NO_WEAPON',
            `Строка ${req.line}: перекат-уворот используется на Уровне 6; на уровнях 1–5 применяй «рывок».`
          );
        }
        const dir = req.dir || this.player.facing;
        this.player.facing = dir;
        this.player.crouched = false;
        const delta = DIR_DELTAS[dir];
        const fromX = this.player.x;
        const fromY = this.player.y;

        if (this.player.dodgeCooldown > 0) {
          const nx = this.player.x + delta.dx;
          const ny = this.player.y + delta.dy;
          const bossHere = this.boss && this.boss.hp > 0 && this.boss.x === nx && this.boss.y === ny;
          if (this.isPassable(nx, ny) && !bossHere) {
            this.player.x = nx;
            this.player.y = ny;
            this.player.stepsTaken++;
          }
          events.push({
            type: 'ROBOT_MOVED',
            line: req.line,
            fromX,
            fromY,
            x: this.player.x,
            y: this.player.y,
            dir,
            label: 'Уворот на КД — сдвиг на 1 кл. без неуязвимости',
            moodAfter: this.getAudioMood(),
          });
          break;
        }

        let moved = 0;
        for (let step = 0; step < 2; step++) {
          const nx = this.player.x + delta.dx;
          const ny = this.player.y + delta.dy;
          const bossHere = this.boss && this.boss.hp > 0 && this.boss.x === nx && this.boss.y === ny;
          if (!this.isPassable(nx, ny) || bossHere) break;
          this.player.x = nx;
          this.player.y = ny;
          moved++;
        }
        this.dodgingThisTick = true;
        this.dodgeSetThisTick = true;
        this.player.dodgeCooldown = this.mask === 'tony' ? 1 : 2;
        this.player.stepsTaken += moved;
        events.push({
          type: 'PLAYER_DODGE',
          line: req.line,
          fromX,
          fromY,
          x: this.player.x,
          y: this.player.y,
          dir,
          label: 'Уворот (i-frames)',
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'WAIT':
        break;

      case 'CROUCH': {
        this.player.crouched = true;
        const covered = this.isNearCover(this.player.x, this.player.y);
        events.push({
          type: 'ROBOT_CROUCHED',
          line: req.line,
          x: this.player.x,
          y: this.player.y,
          label: covered ? 'Укрылся за стойкой C' : 'Присел на открытом месте (рядом нет C)',
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'HACK': {
        if (manhattan(this.player.x, this.player.y, this.terminalPos.x, this.terminalPos.y) > 1) {
          return failTurn(
            'E_RT_NO_TERMINAL',
            `Строка ${req.line}: рядом нет ПК (T) для команды «подключиться / взломать».`
          );
        }
        this.enterTerminal();
        openedTerminal = true;
        events.push({
          type: 'TERMINAL_OPENED',
          line: req.line,
          x: this.terminalPos.x,
          y: this.terminalPos.y,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'DISABLE': {
        const dir = this.resolveTargetDir(req.dir, 'device');
        const d = DIR_DELTAS[dir];
        const tx = this.player.x + d.dx;
        const ty = this.player.y + d.dy;
        let hit = false;
        for (const cam of this.cameras) {
          if (cam.x === tx && cam.y === ty && cam.enabled) {
            cam.enabled = false;
            cam.disabledTurns = 4;
            hit = true;
            events.push({ type: 'CAMERA_DISABLED', x: tx, y: ty, moodAfter: this.getAudioMood() });
          }
        }
        for (const l of this.lasers) {
          if (l.enabled && l.cells.some((c) => c.x === tx && c.y === ty)) {
            l.enabled = false;
            l.disabledTurns = 4;
            hit = true;
            events.push({ type: 'LASER_DISABLED', x: tx, y: ty, moodAfter: this.getAudioMood() });
          }
        }
        if (!hit) {
          return failTurn('E_RT_NO_TARGET', `Строка ${req.line}: рядом в направлении нет щитка камеры или лазера.`);
        }
        break;
      }

      case 'BREACH_DOOR': {
        const dir = this.resolveTargetDir(req.dir, 'door');
        const d = DIR_DELTAS[dir];
        const tx = this.player.x + d.dx;
        const ty = this.player.y + d.dy;
        const door = this.doors.find((dr) => dr.x === tx && dr.y === ty);
        if (!door) {
          return failTurn('E_RT_NO_TARGET', `Строка ${req.line}: рядом нет двери для «выбить дверь».`);
        }
        door.open = true;
        door.broken = true;
        events.push({ type: 'DOOR_BROKEN', line: req.line, x: tx, y: ty, moodAfter: this.getAudioMood() });
        // Knock out anyone right behind the door
        const beyond = this.findEnemyAt(tx + d.dx, ty + d.dy) || this.findEnemyAt(tx, ty);
        if (beyond) {
          beyond.status = 'stunned';
          beyond.shielded = false;
          beyond.stunTurns = this.mask === 'tony' ? 4 : 3;
          events.push({ type: 'ENEMY_STUNNED', x: beyond.x, y: beyond.y, label: beyond.id, moodAfter: this.getAudioMood() });
        }
        this.triggerAlarm('Выбита электродверь — сработала тревога', events);
        break;
      }

      case 'THROW': {
        const dir = this.resolveTargetDir(req.dir, 'throw');
        this.player.facing = dir;
        const d = DIR_DELTAS[dir];
        let landX = this.player.x;
        let landY = this.player.y;
        let hitEnemy: EnemyState | undefined;
        for (let dist = 1; dist <= 3; dist++) {
          const cx = this.player.x + d.dx * dist;
          const cy = this.player.y + d.dy * dist;
          if (!this.isPassable(cx, cy)) break;
          landX = cx;
          landY = cy;
          const found = this.findEnemyAt(cx, cy);
          if (found) {
            hitEnemy = found;
            break;
          }
        }

        events.push({
          type: 'DECOY_THROWN',
          line: req.line,
          fromX: this.player.x,
          fromY: this.player.y,
          x: landX,
          y: landY,
          dir,
          label: 'ЭМИ-маячок брошен',
          moodAfter: this.getAudioMood(),
        });

        if (hitEnemy && hitEnemy.shielded) {
          hitEnemy.shielded = false;
          hitEnemy.distractedTurns = 2;
          events.push({
            type: 'ENEMY_SHIELD_BROKEN',
            line: req.line,
            x: hitEnemy.x,
            y: hitEnemy.y,
            label: 'Щит Медведя сбит ЭМИ-маячком',
            moodAfter: this.getAudioMood(),
          });
        }

        // Area decoy distraction: all active enemies within Chebyshev radius 2 turn toward decoy & pause
        for (const e of this.enemies) {
          if (e.status !== 'active') continue;
          const cheb = Math.max(Math.abs(e.x - landX), Math.abs(e.y - landY));
          if (cheb > 2) continue;
          if (e === hitEnemy && e.distractedTurns >= 2) continue;

          if (e.shielded && manhattan(e.x, e.y, landX, landY) <= 1) {
            e.shielded = false;
            e.distractedTurns = Math.max(e.distractedTurns, 2);
            events.push({
              type: 'ENEMY_SHIELD_BROKEN',
              line: req.line,
              x: e.x,
              y: e.y,
              label: 'Щит Медведя сбит ЭМИ-маячком',
              moodAfter: this.getAudioMood(),
            });
          } else {
            e.distractedTurns = Math.max(e.distractedTurns, 2);
            const dx = landX - e.x;
            const dy = landY - e.y;
            if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
              e.facing = dx > 0 ? 'RIGHT' : 'LEFT';
            } else if (dy !== 0) {
              e.facing = dy > 0 ? 'DOWN' : 'UP';
            }
            events.push({
              type: 'ENEMY_STUNNED',
              line: req.line,
              x: e.x,
              y: e.y,
              label: 'Противник отвлечён ЭМИ-маячком',
              moodAfter: this.getAudioMood(),
            });
          }
        }
        break;
      }

      case 'STRIKE': {
        const dir = this.resolveTargetDir(req.dir, 'enemy');
        this.player.facing = dir;
        const d = DIR_DELTAS[dir];
        const tx = this.player.x + d.dx;
        const ty = this.player.y + d.dy;
        const target = this.findEnemyAt(tx, ty);
        if (!target) {
          return failTurn('E_RT_NO_TARGET', `Строка ${req.line}: на соседней клетке нет врага для удара.`);
        }
        if (target.shielded && target.facing !== dir) {
          return failTurn(
            'E_RT_NO_TARGET',
            `Строка ${req.line}: силовой щит «Медведя» отразил удар! Сначала примените «бросить».`
          );
        }
        target.status = 'stunned';
        target.shielded = false;
        let stunTurns = this.mask === 'tony' ? 4 : 3;
        if (req.fromConditionBranch) {
          stunTurns += 1;
          this.lastAlgoPerkMessage = 'Тактическое «если»: оглушение усилено (+1 такт)';
          events.push({
            type: 'ALGO_PERK',
            line: req.line,
            x: target.x,
            y: target.y,
            label: this.lastAlgoPerkMessage,
            moodAfter: this.getAudioMood(),
          });
        }
        target.stunTurns = stunTurns;
        events.push({
          type: 'ENEMY_STUNNED',
          line: req.line,
          x: target.x,
          y: target.y,
          label: `${target.kind} оглушён ЭМИ-разрядом`,
          moodAfter: this.getAudioMood(),
        });
        break;
      }

      case 'FINISH': {
        const dir = this.resolveTargetDir(req.dir, 'enemy');
        const d = DIR_DELTAS[dir];
        const tx = this.player.x + d.dx;
        const ty = this.player.y + d.dy;
        const target = this.enemies.find((e) => e.x === tx && e.y === ty && e.status === 'stunned');
        if (!target) {
          return failTurn('E_RT_NO_TARGET', `Строка ${req.line}: рядом нет оглушённого врага для команды «обезвредить».`);
        }
        target.status = 'offline';
        events.push({
          type: 'ENEMY_OFFLINE',
          line: req.line,
          x: target.x,
          y: target.y,
          label: `${target.kind} выведен из строя (OFFLINE)`,
          moodAfter: this.getAudioMood(),
        });
        break;
      }
    }

    // Check victory right after player's movement onto E!
    if (this.player.x === this.exitPos.x && this.player.y === this.exitPos.y && this.isExitUnlocked()) {
      this.finalizeProgramTurn(events, false);
      this.finalizeVictory(events);
      return { done: true, openedTerminal: false, openedHelp: false, events, error: null, snapshot: this.getSnapshot() };
    }

    if (req.action !== 'HACK') {
      this.advanceWorldEntities(events);
    } else if (openedTerminal) {
      this.finalizeProgramTurn(events, false);
      this.activeProgramGen = null;
    }

    // Check again in case mission KO happened
    if (this.phase === 'MISSION_KO') {
      this.finalizeProgramTurn(events, false);
      this.activeProgramGen = null;
      return { done: true, openedTerminal, openedHelp: false, events, error: null, snapshot: this.getSnapshot() };
    }

    return {
      done: false,
      openedTerminal,
      openedHelp: false,
      events,
      error: null,
      snapshot: this.getSnapshot(),
    };
  }

  runProgramImmediate(source: string): {
    compiledOk: boolean;
    openedTerminal: boolean;
    openedHelp: boolean;
    helpTopic?: string;
    events: WorldEvent[];
    errors: KumirError[];
    snapshot: WorldSnapshot;
  } {
    const prep = this.prepareProgramTurn(source);
    if (!prep.ok) {
      return {
        compiledOk: false,
        openedTerminal: false,
        openedHelp: false,
        events: [],
        errors: prep.errors,
        snapshot: this.getSnapshot(),
      };
    }

    const allEvents: WorldEvent[] = [];
    let openedTerminal = false;
    let openedHelp = false;
    let helpTopic: string | undefined;
    while (true) {
      const step = this.stepNextAction();
      allEvents.push(...step.events);
      if (step.openedTerminal) openedTerminal = true;
      if (step.openedHelp) {
        openedHelp = true;
        helpTopic = step.helpTopic;
      }
      if (step.openedTerminal || step.openedHelp) {
        // Keep remainder paused or finish cleanly after terminal/help opens
        this.activeProgramGen = null;
        break;
      }
      if (step.done) break;
    }

    return {
      compiledOk: true,
      openedTerminal,
      openedHelp,
      helpTopic,
      events: allEvents,
      errors: this.lastError ? [this.lastError] : [],
      snapshot: this.getSnapshot(),
    };
  }

  handleTurnTimeout(): { events: WorldEvent[]; snapshot: WorldSnapshot } {
    const events: WorldEvent[] = [];
    if (this.phase === 'EXTRACTION' || this.phase === 'MISSION_KO' || this.phase === 'BRIEFING') {
      return { events, snapshot: this.getSnapshot() };
    }
    this.turnIndex++;
    this.totalStepsSession++;
    events.push({
      type: 'TURN_TIMEOUT',
      x: this.player.x,
      y: this.player.y,
      label: 'Время хода вышло — выполнен 1 такт ожидания',
      moodAfter: this.getAudioMood(),
    });
    this.advanceWorldEntities(events);
    this.decrementTurnEtaAndTick(events);
    return { events, snapshot: this.getSnapshot() };
  }

  getSnapshot(): WorldSnapshot {
    return {
      levelId: this.levelDef.id,
      levelTitle: this.levelDef.title,
      missionSummary: this.levelDef.missionSummary || this.levelDef.briefingText,
      briefingText: this.levelDef.briefingText,
      relayLabel: this.levelDef.relayLabel,
      relayPurpose: this.levelDef.relayPurpose,
      exitLabel: this.levelDef.exitLabel,
      terminalTaskLabel: this.levelDef.terminalTaskLabel,
      lastRelayMessage: this.lastRelayMessage,
      missingLinuxFlags: this.linux.getMissingFlags(),
      theme: this.levelDef.theme,
      mask: this.mask,
      phase: this.phase,
      audioMood: this.getAudioMood(),
      seed: this.seed,
      turnIndex: this.turnIndex,
      turnTimeLeftSec: this.turnTimeLeftSec,
      turnTimeMaxSec: this.turnTimeMaxSec,
      alarmTriggered: this.alarmTriggered,
      alarmReason: this.alarmReason,
      gbrSpawned: this.gbrSpawned,
      gbrEtaTurns: this.gbrEtaTurns,
      gbrEtaMaxTurns: this.gbrEtaMaxTurns,
      gbrEtaSec: this.gbrEtaSec,
      idsNoise: this.idsNoise,
      idsMaxNoise: this.idsMaxNoise,
      hackCompleted: this.hackCompleted,
      paintedCount: this.paintedSet.size,
      requiredPaintCount: this.requiredPaintKeys.size,
      interactables: this.interactables.map((item) => ({ ...item })),
      inspectedCount: this.interactables.filter((item) => item.inspected).length,
      requiredInteractableCount: this.interactables.filter((item) => item.required).length,
      lastInspectMessage: this.lastInspectMessage,
      collectedIntel: this.collectedIntel.map((entry) => ({ ...entry })),
      inventory: this.inventory.map((entry) => ({ ...entry })),
      exitUnlocked: this.isExitUnlocked(),
      activeLine: this.activeLine,
      width: this.width,
      height: this.height,
      tiles: this.tiles.map((r) => [...r]),
      paintedTiles: Array.from(this.paintedSet).map((k) => {
        const [x, y] = k.split(',').map(Number);
        return { x, y };
      }),
      player: { ...this.player },
      doors: this.doors.map((d) => ({ ...d })),
      cameras: this.cameras.map((c) => ({
        ...c,
        phases: c.phases.map((ph) => ph.map((pt) => ({ ...pt }))),
      })),
      lasers: this.lasers.map((l) => ({ ...l, cells: l.cells.map((pt) => ({ ...pt })) })),
      enemies: this.enemies.map((e) => ({
        ...e,
        patrolRoute: e.patrolRoute.map((pt) => ({ ...pt })),
        telegraphNext: e.telegraphNext ? { ...e.telegraphNext } : null,
        telegraphAttackCells: e.telegraphAttackCells.map((pt) => ({ ...pt })),
      })),
      terminalPos: { ...this.terminalPos },
      exitPos: { ...this.exitPos },
      gbrSpawnPos: { ...this.gbrSpawnPos },
      scene: this.levelDef.scene,
      lastError: this.lastError ? { ...this.lastError } : null,
      lastResult: this.lastResult ? { ...this.lastResult } : null,
      radioTransmissions: this.radioTransmissions,
      cleanRadioBudget: this.levelDef.cleanRadioBudget,
      algoContractLabel: this.levelDef.algoContract.label,
      algoContractRequiredForS: this.levelDef.algoContract.requiredForRankS,
      algoContractCompleted: this.isAlgoContractCompleted(),
      lastAlgoPerkMessage: this.lastAlgoPerkMessage,
      totalLocCount: this.totalLocCount,
      isBossLevel: this.isBossLevel(),
      boss: this.boss
        ? {
            ...this.boss,
            telegraphCells: this.boss.telegraphCells.map((c) => ({ ...c })),
            pylons: this.boss.pylons.map((p) => ({ ...p })),
            turrets: this.boss.turrets.map((t) => ({ ...t })),
          }
        : null,
    };
  }
}

export { HOTLINE_KUMIR_LEVELS };
