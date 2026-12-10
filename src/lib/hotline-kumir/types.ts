export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type SensorDirection = Direction | 'FRONT' | 'ANY';

export interface SourceSpan {
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

export type ActionCommandKind =
  | 'MOVE'
  | 'PAINT'
  | 'WAIT'
  | 'CROUCH'
  | 'HACK'
  | 'DISABLE'
  | 'BREACH_DOOR'
  | 'DASH'
  | 'STRIKE'
  | 'THROW'
  | 'FINISH'
  | 'INTERACT'
  | 'SHOOT'
  | 'RELOAD'
  | 'KNIFE'
  | 'DODGE'
  | 'HELP';

export type SensorKind =
  | 'IS_CLEAR'
  | 'IS_WALL'
  | 'IS_PAINTED'
  | 'IS_DANGER'
  | 'HAS_ENEMY'
  | 'HAS_DOOR'
  | 'HAS_INTERACTABLE'
  | 'NEAR_TERMINAL'
  | 'IS_ALARM'
  | 'GBR_INSIDE'
  | 'ENEMY_STUNNED'
  | 'DASH_READY'
  | 'UNDER_FIRE'
  | 'BOSS_VULNERABLE'
  | 'BOSS_STUNNED'
  | 'BOSS_SHIELDED'
  | 'BOSS_IN_SIGHT'
  | 'BOSS_ADJACENT'
  | 'HAS_AMMO'
  | 'DODGE_READY';

export type BoolExprNode =
  | { kind: 'BINARY'; op: 'AND' | 'OR'; left: BoolExprNode; right: BoolExprNode; span: SourceSpan }
  | { kind: 'NOT'; operand: BoolExprNode; span: SourceSpan }
  | { kind: 'SENSOR'; sensor: SensorKind; dir?: SensorDirection; negatePainted?: boolean; span: SourceSpan };

export type StmtNode =
  | { kind: 'ACTION'; action: ActionCommandKind; dir?: Direction; topic?: string; span: SourceSpan }
  | { kind: 'IF'; cond: BoolExprNode; thenBranch: StmtNode[]; elseBranch?: StmtNode[]; span: SourceSpan }
  | { kind: 'WHILE'; cond: BoolExprNode; body: StmtNode[]; span: SourceSpan }
  | { kind: 'REPEAT'; count: number; body: StmtNode[]; span: SourceSpan }
  | { kind: 'CALL'; algName: string; span: SourceSpan };

export interface AlgDeclNode {
  name: string;
  body: StmtNode[];
  span: SourceSpan;
}

export type AlgoContractKind =
  | 'REPEAT_BONUS'
  | 'CONDITION'
  | 'WHILE_LOOP'
  | 'NESTED_LOOP_OR_IF'
  | 'SUBPROGRAM_AND_LOGIC'
  | 'BOSS_REACTIVE_AI';

export interface AlgoContractSpec {
  kind: AlgoContractKind;
  label: string;
  requiredForRankS: boolean;
}

export interface ProgramNode {
  entryAlg: string;
  algorithms: Record<string, AlgDeclNode>;
  isSpeedWrapped: boolean;
  locCount: number;
  usedLoops: boolean;
  usedConditions: boolean;
  usedSubprograms: boolean;
  usedRepeatLoop: boolean;
  usedWhileLoop: boolean;
  usedNestedLoopCondition: boolean;
  maxConsecutiveSameMove: number;
  repeatedMoveDir?: Direction;
}

export interface KumirActionRequest {
  action: ActionCommandKind;
  dir?: Direction;
  topic?: string;
  line: number;
  inLoop?: boolean;
  fromConditionBranch?: boolean;
  inSubprogram?: boolean;
}

export type KumirErrorCode =
  | 'E_LEX_TOO_LARGE'
  | 'E_LEX_UNKNOWN_TOKEN'
  | 'E_PARSE_UNEXPECTED_TOKEN'
  | 'E_PARSE_MISSING_END'
  | 'E_PARSE_BAD_EXPRESSION'
  | 'E_PARSE_AST_LIMIT'
  | 'E_SEM_UNKNOWN_ALG'
  | 'E_SEM_DUPLICATE_ALG'
  | 'E_SEM_LOOP_BOUND'
  | 'E_RT_STACK_OVERFLOW'
  | 'E_RT_INFINITE_LOOP'
  | 'E_RT_WALL_CRASH'
  | 'E_RT_NO_TERMINAL'
  | 'E_RT_DASH_COOLDOWN'
  | 'E_RT_NO_TARGET'
  | 'E_RT_NO_WEAPON'
  | 'E_RT_NO_AMMO'
  | 'E_BOSS_REACTIVE_REQUIRED';

export interface KumirError {
  code: KumirErrorCode;
  line: number;
  column: number;
  messageRu: string;
  isFatalToTurn: boolean;
}

export type StepResult =
  | { status: 'YIELD_ACTION'; request: KumirActionRequest; line: number; callStack: string[] }
  | { status: 'COMPLETED'; ticksUsed: number; vmOpsUsed: number }
  | { status: 'PAUSED_TURN_LIMIT'; ticksUsed: number; line: number }
  | { status: 'RUNTIME_ERROR'; error: KumirError; ticksUsed: number };

export interface KumirSensorReader {
  evalSensor(sensor: SensorKind, dir?: SensorDirection): boolean;
}

export type MaskId = 'richard' | 'rasmus' | 'tony' | 'sprint';
export type LevelThemeId =
  | 'kpp_street'
  | 'lobby_hall'
  | 'analytics_office'
  | 'server_hall'
  | 'master_vault'
  | 'rooftop_boss';

export type GamePhase =
  | 'BRIEFING'
  | 'STEALTH'
  | 'TERMINAL_HACK'
  | 'ALERT_DISPATCH'
  | 'ESCAPE_RACE'
  | 'GBR_BREACH_COMBAT'
  | 'BOSS_COMBAT'
  | 'EXTRACTION'
  | 'MISSION_KO';

export type OutcomeBranch = 'stealth' | 'escape_before_gbr' | 'combat_gbr';
export type StyleBadge = 'GHOST' | 'ESCAPE' | 'COMBAT';
export type RankGrade = 'S' | 'A' | 'B' | 'C';
export type AudioMood = 'SILENT' | 'STEALTH' | 'ALERT' | 'COMBAT';

export type TileKind = 'WALL' | 'WINDOW' | 'FLOOR' | 'COVER' | 'EXIT' | 'TERMINAL' | 'RELAY' | 'GBR_SPAWN';

export type FloorKind =
  | 'asphalt'
  | 'sidewalk'
  | 'grass'
  | 'gravel'
  | 'kpp_concrete'
  | 'lobby_marble'
  | 'lobby_rug'
  | 'office_carpet'
  | 'wood_parquet'
  | 'server_grate'
  | 'vault_obsidian'
  | 'vault_crimson'
  | 'bathroom_tile';

export interface WorldRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SceneZone {
  x: number;
  y: number;
  w: number;
  h: number;
  floor: FloorKind;
  label?: string;
  indoor?: boolean;
}

export interface SceneProp {
  sprite: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  rot?: 0 | 90 | 180 | 270;
  layer?: 'floor' | 'prop' | 'overhead';
  flipX?: boolean;
}

export interface SceneLight {
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity?: number;
  kind?: 'lamp' | 'neon' | 'monitor' | 'headlight' | 'ceiling';
}

export interface LevelScene {
  exteriorMargin: number;
  buildingBounds: { x: number; y: number; w: number; h: number };
  zones: SceneZone[];
  props: SceneProp[];
  lights: SceneLight[];
  coupePos: { x: number; y: number; rot: 0 | 90 | 180 | 270 };
  gbrVanPos: { x: number; y: number; rot: 0 | 90 | 180 | 270 };
  neonSignPos?: { x: number; y: number; text: string; color: string };
}

export interface DoorState {
  id: string;
  x: number;
  y: number;
  open: boolean;
  broken: boolean;
}

export interface CameraState {
  id: string;
  x: number;
  y: number;
  enabled: boolean;
  disabledTurns: number;
  phases: Array<Array<{ x: number; y: number }>>;
  phaseIndex: number;
}

export interface LaserState {
  id: string;
  cells: Array<{ x: number; y: number }>;
  enabled: boolean;
  disabledTurns: number;
}

export type EnemyKind = 'patrol_rat' | 'patrol_raven' | 'gbr_dog' | 'gbr_boar' | 'gbr_bear';
export type EnemyStatus = 'active' | 'stunned' | 'offline';

export interface EnemyState {
  id: string;
  kind: EnemyKind;
  isGbr: boolean;
  x: number;
  y: number;
  facing: Direction;
  status: EnemyStatus;
  stunTurns: number;
  shielded: boolean;
  patrolRoute: Array<{ x: number; y: number }>;
  patrolIndex: number;
  patrolForward: boolean;
  telegraphNext: { x: number; y: number } | null;
  telegraphAttackCells: Array<{ x: number; y: number }>;
  alertedTurns: number;
  distractedTurns: number;
}

export interface PlayerState {
  x: number;
  y: number;
  facing: Direction;
  crouched: boolean;
  dashCooldown: number;
  hp: number;
  stepsTaken: number;
  ammo: number;
  maxAmmo: number;
  dodgeCooldown: number;
  weaponsEnabled: boolean;
}

export type BossStance = 'BARRAGE' | 'OVERHEAT' | 'CHARGE_TELEGRAPH' | 'STAGGERED' | 'DEFEATED';

export interface BossTelegraphCell {
  x: number;
  y: number;
  kind: 'FIRE' | 'CHARGE' | 'TURRET';
}

export interface BossPylonState {
  id: string;
  x: number;
  y: number;
  active: boolean;
  respawnTurns: number;
}

export interface BossTurretState {
  id: string;
  x: number;
  y: number;
  laneX: number;
  active: boolean;
}

export interface BossState {
  id: string;
  name: string;
  x: number;
  y: number;
  facing: Direction;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  stance: BossStance;
  stanceTurnsLeft: number;
  heat: number;
  maxHeat: number;
  shieldActive: boolean;
  chargeDir: Direction | null;
  telegraphCells: BossTelegraphCell[];
  pylons: BossPylonState[];
  turrets: BossTurretState[];
}

export interface BossLevelConfig {
  bossId: string;
  bossName: string;
  startX: number;
  startY: number;
  maxHp: number;
  playerMaxHp: number;
  maxAmmo: number;
  pylons: Array<{ id: string; x: number; y: number }>;
  turrets: Array<{ id: string; x: number; y: number; laneX: number }>;
}

export type WorldEventType =
  | 'ROBOT_MOVED'
  | 'ROBOT_DASHED'
  | 'ROBOT_CROUCHED'
  | 'TILE_PAINTED'
  | 'OBJECT_INSPECTED'
  | 'HELP_OPENED'
  | 'DOOR_OPENED'
  | 'DOOR_BROKEN'
  | 'CAMERA_DISABLED'
  | 'LASER_DISABLED'
  | 'TERMINAL_OPENED'
  | 'TERMINAL_HACKED'
  | 'ENEMY_STUNNED'
  | 'ENEMY_SHIELD_BROKEN'
  | 'ENEMY_OFFLINE'
  | 'DECOY_THROWN'
  | 'ENEMY_MOVED'
  | 'ENEMY_ATTACK'
  | 'WALL_CRASH'
  | 'ALERT_TRIGGERED'
  | 'GBR_ARRIVED'
  | 'EXTRACTION'
  | 'PLAYER_KO'
  | 'TURN_TIMEOUT'
  | 'ALGO_PERK'
  | 'RADIO_INTERCEPT'
  | 'PLAYER_SHOT'
  | 'PLAYER_RELOAD'
  | 'KNIFE_SLASH'
  | 'PLAYER_DODGE'
  | 'BOSS_SHIELD_BLOCK'
  | 'BOSS_HIT'
  | 'BOSS_FIRE'
  | 'BOSS_CHARGE'
  | 'BOSS_STAGGER'
  | 'BOSS_PHASE_SHIFT'
  | 'BOSS_DEFEATED'
  | 'PYLON_DESTROYED'
  | 'COVER_DESTROYED';

export interface WorldEvent {
  type: WorldEventType;
  line?: number;
  x?: number;
  y?: number;
  fromX?: number;
  fromY?: number;
  dir?: Direction;
  beams?: Array<{ fromX: number; fromY: number; x: number; y: number; kind?: 'FIRE' | 'TURRET' }>;
  label?: string;
  damage?: number;
  blocked?: boolean;
  moodAfter: AudioMood;
}

export type {
  VfsFileNode,
  VfsDirNode,
  VfsNode,
  LinuxWorldEffect,
  LinuxExecResult,
  LinuxCustomCommandContext,
  LinuxCustomCommandResult,
  LinuxLevelConfig,
} from '../linux-sandbox/types.ts';

export interface LevelResult {
  levelId: number;
  mask: MaskId;
  styleBadge: StyleBadge;
  outcomeBranch: OutcomeBranch;
  grade: RankGrade;
  score: number;
  baseClear: number;
  timeBonus: number;
  styleBonus: number;
  algoBonus: number;
  alarmPenalty: number;
  locCount: number;
  parLoc: number;
  usedLoops: boolean;
  usedConditions: boolean;
  usedSubprograms: boolean;
  algoContractCompleted: boolean;
  algoContractLabel: string;
  radioTransmissions: number;
  cleanRadioBudget: number | null;
  linuxCommandsCount: number;
  turnsUsed: number;
  timeSpentSec: number;
}

export type InteractableCategory = 'crate' | 'plant' | 'urn' | 'furniture' | 'item';

export type ArtifactKind = 'document' | 'note' | 'badge' | 'schematic' | 'gear' | 'thought' | 'data';

export type ArtifactOrigin = 'starter' | 'found' | 'hack';

export interface ArtifactDefinition {
  id: string;
  title: string;
  kind: ArtifactKind;
  icon: string;
  sourceLabel?: string;
  documentHeader?: string;
  documentText?: string;
  thoughtText?: string;
  required?: boolean;
}

export interface InventoryArtifact extends ArtifactDefinition {
  origin: ArtifactOrigin;
  collectedAtTurn: number;
}

export interface InteractableDefinition {
  id: string;
  x: number;
  y: number;
  category: InteractableCategory;
  name: string;
  inspectText: string;
  intelCode?: string;
  required?: boolean;
  drawIcon?: 'urn';
  artifact?: Omit<ArtifactDefinition, 'id' | 'required'>;
}

export interface InteractableState extends InteractableDefinition {
  inspected: boolean;
}

export interface RelayEffectSpec {
  x?: number;
  y?: number;
  disableCameraId?: string;
  disableLaserId?: string;
  unlockDoorId?: string;
  reduceNoise?: number;
  distractPatrolId?: string;
  message: string;
}

export interface LevelDefinition {
  id: number;
  slug: string;
  theme: LevelThemeId;
  title: string;
  subtitle: string;
  curriculumRef: string;
  ccs: number;
  tpr: number;
  briefingTime: string;
  briefingText: string;
  briefingAdaptive?: {
    afterGhost: string;
    afterAlert: string;
  };
  debriefings: Record<StyleBadge, string>;
  missionSummary?: string;
  relayLabel: string;
  relayPurpose: string;
  relayEffects?: RelayEffectSpec[];
  allRelaysEffect?: RelayEffectSpec;
  exitLabel: string;
  terminalTaskLabel: string;
  asciiMap: string[];
  turnTimerStealthSec: number;
  turnTimerAlertSec: number;
  gbrEtaTurns: number;
  gbrEtaSec: number;
  gbrSquad: Array<'gbr_dog' | 'gbr_boar' | 'gbr_bear'>;
  parLoc: number;
  cleanRadioBudget: number | null;
  algoContract: AlgoContractSpec;
  starterCode: string;
  hints: string[];
  snippetPreset: string[];
  doors: Array<{ id: string; x: number; y: number }>;
  cameras: Array<{ id: string; x: number; y: number; phases: Array<Array<{ x: number; y: number }>> }>;
  lasers: Array<{ id: string; cells: Array<{ x: number; y: number }> }>;
  patrols: Array<{
    id: string;
    kind: 'patrol_rat' | 'patrol_raven';
    route: Array<{ x: number; y: number }>;
    facing: Direction;
  }>;
  interactables?: InteractableDefinition[];
  hackArtifact?: ArtifactDefinition;
  isBossLevel?: boolean;
  bossConfig?: BossLevelConfig;
  linuxConfig: LinuxLevelConfig;
  scene: LevelScene;
}

export interface WorldSnapshot {
  levelId: number;
  levelTitle: string;
  missionSummary: string;
  briefingText: string;
  relayLabel: string;
  relayPurpose: string;
  exitLabel: string;
  terminalTaskLabel: string;
  lastRelayMessage: string | null;
  missingLinuxFlags: string[];
  theme: LevelThemeId;
  mask: MaskId;
  phase: GamePhase;
  audioMood: AudioMood;
  seed: number;
  turnIndex: number;
  turnTimeLeftSec: number;
  turnTimeMaxSec: number;
  alarmTriggered: boolean;
  alarmReason: string | null;
  gbrSpawned: boolean;
  gbrEtaTurns: number;
  gbrEtaMaxTurns: number;
  gbrEtaSec: number;
  idsNoise: number;
  idsMaxNoise: number;
  hackCompleted: boolean;
  paintedCount: number;
  requiredPaintCount: number;
  interactables: InteractableState[];
  inspectedCount: number;
  requiredInteractableCount: number;
  lastInspectMessage: string | null;
  collectedIntel: Array<{ id: string; name: string; text: string; code?: string; category?: InteractableCategory }>;
  inventory: InventoryArtifact[];
  exitUnlocked: boolean;
  activeLine: number | null;
  width: number;
  height: number;
  tiles: TileKind[][];
  paintedTiles: Array<{ x: number; y: number }>;
  player: PlayerState;
  doors: DoorState[];
  cameras: CameraState[];
  lasers: LaserState[];
  enemies: EnemyState[];
  terminalPos: { x: number; y: number };
  exitPos: { x: number; y: number };
  gbrSpawnPos: { x: number; y: number };
  scene: LevelScene;
  lastError: KumirError | null;
  lastResult: LevelResult | null;
  radioTransmissions: number;
  cleanRadioBudget: number | null;
  algoContractLabel: string;
  algoContractRequiredForS: boolean;
  algoContractCompleted: boolean;
  lastAlgoPerkMessage: string | null;
  totalLocCount: number;
  isBossLevel: boolean;
  boss: BossState | null;
}
