import type Database from 'better-sqlite3';

export interface HotlineProgressRecord {
  firstName: string;
  lastName: string;
  className: string;
  levelId: number;
  grade: 'S' | 'A' | 'B' | 'C';
  score: number;
  styleBadge: 'GHOST' | 'ESCAPE' | 'COMBAT';
  maskId: string;
  locCount: number;
  usedLoops: boolean;
  usedConditions: boolean;
  usedSubprograms: boolean;
  linuxCommandsCount: number;
  timeSpentSec: number;
}

export interface HotlineLevelProgressRow {
  levelId: number;
  bestRank: string;
  bestScore: number;
  bestStyle: string;
  maskId: string;
  kumirLoc: number;
  usedLoops: boolean;
  usedConditions: boolean;
  usedSubprograms: boolean;
  linuxCommandsCount: number;
  bestTimeSec: number;
  attempts: number;
  updatedAt: string;
}

export interface StudentHotlineProgressSummary {
  completedCount: number;
  totalLevels: number;
  currentLevel: number;
  campaignCompleted: boolean;
  selectedMask: string;
  levels: HotlineLevelProgressRow[];
}

const RANK_WEIGHT: Record<string, number> = { S: 4, A: 3, B: 2, C: 1 };
export const TOTAL_CAMPAIGN_LEVELS = 6;

export function normalizeStudentNameToken(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase().replace(/ё/g, 'е');
}

export function isHotlineTestAccount(firstName: string, lastName: string): boolean {
  const fn = normalizeStudentNameToken(firstName);
  const ln = normalizeStudentNameToken(lastName);
  if ((fn === 'темный' && ln === 'лорд') || (fn === 'лорд' && ln === 'темный')) {
    return true;
  }
  const combined = `${fn} ${ln}`.trim();
  return combined === 'темный лорд' || combined === 'лорд темный';
}

interface IdentityPair {
  firstName: string;
  lastName: string;
}

function isMatchingIdentity(a: IdentityPair, b: IdentityPair): boolean {
  const aFirst = normalizeStudentNameToken(a.firstName);
  const aLast = normalizeStudentNameToken(a.lastName);
  const bFirst = normalizeStudentNameToken(b.firstName);
  const bLast = normalizeStudentNameToken(b.lastName);
  if (!aFirst || !aLast || !bFirst || !bLast) return false;
  return (aFirst === bFirst && aLast === bLast) || (aFirst === bLast && aLast === bFirst);
}

function findMatchedIdentities(
  db: Database.Database,
  student: { firstName: string; lastName: string; className: string }
): IdentityPair[] {
  const target: IdentityPair = {
    firstName: student.firstName.trim(),
    lastName: student.lastName.trim(),
  };
  const className = student.className.trim();
  const matched = new Map<string, IdentityPair>();

  const progressPairs = db
    .prepare(
      `SELECT DISTINCT first_name, last_name
       FROM hotline_kumir_progress
       WHERE student_class = ?`
    )
    .all(className) as Array<{ first_name: string; last_name: string }>;

  for (const row of progressPairs) {
    const candidate = { firstName: row.first_name, lastName: row.last_name };
    if (isMatchingIdentity(target, candidate)) {
      matched.set(`${candidate.firstName}\u0000${candidate.lastName}`, candidate);
    }
  }

  if (hasHotlineKumirStateTable(db)) {
    const statePairs = db
      .prepare(
        `SELECT DISTINCT first_name, last_name
         FROM hotline_kumir_state
         WHERE student_class = ?`
      )
      .all(className) as Array<{ first_name: string; last_name: string }>;
    for (const row of statePairs) {
      const candidate = { firstName: row.first_name, lastName: row.last_name };
      if (isMatchingIdentity(target, candidate)) {
        matched.set(`${candidate.firstName}\u0000${candidate.lastName}`, candidate);
      }
    }
  }

  return Array.from(matched.values());
}

function resolveCanonicalIdentity(
  db: Database.Database,
  student: { firstName: string; lastName: string; className: string }
): IdentityPair {
  const exact: IdentityPair = {
    firstName: student.firstName.trim(),
    lastName: student.lastName.trim(),
  };
  const matches = findMatchedIdentities(db, student);
  const hasExact = matches.some((m) => m.firstName === exact.firstName && m.lastName === exact.lastName);
  if (hasExact || matches.length === 0) {
    return exact;
  }
  return matches[0];
}

export function ensureHotlineKumirProgressSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hotline_kumir_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      student_class TEXT NOT NULL,
      level_id INTEGER NOT NULL,
      best_rank TEXT NOT NULL,
      best_score INTEGER NOT NULL DEFAULT 0,
      best_style TEXT NOT NULL,
      mask_id TEXT NOT NULL,
      kumir_loc INTEGER DEFAULT 0,
      used_loops BOOLEAN DEFAULT 0,
      used_conditions BOOLEAN DEFAULT 0,
      used_subprograms BOOLEAN DEFAULT 0,
      linux_commands_count INTEGER DEFAULT 0,
      best_time_sec INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 1,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(first_name, last_name, student_class, level_id)
    );
    CREATE INDEX IF NOT EXISTS idx_hk_progress_student
      ON hotline_kumir_progress(first_name, last_name, student_class);

    CREATE TABLE IF NOT EXISTS hotline_kumir_state (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      student_class TEXT NOT NULL,
      current_level INTEGER NOT NULL DEFAULT 1,
      selected_mask TEXT NOT NULL DEFAULT 'richard',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(first_name, last_name, student_class)
    );
    CREATE INDEX IF NOT EXISTS idx_hk_state_student
      ON hotline_kumir_state(first_name, last_name, student_class);
  `);
}

export function hasHotlineKumirProgressTable(db: Database.Database): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='hotline_kumir_progress'")
    .get() as { name?: string } | undefined;
  return Boolean(row?.name);
}

function hasHotlineKumirStateTable(db: Database.Database): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='hotline_kumir_state'")
    .get() as { name?: string } | undefined;
  return Boolean(row?.name);
}

function computeNextLevel(completedLevelIds: Iterable<number>): { currentLevel: number; campaignCompleted: boolean } {
  const done = new Set(completedLevelIds);
  for (let lvl = 1; lvl <= TOTAL_CAMPAIGN_LEVELS; lvl++) {
    if (!done.has(lvl)) {
      return { currentLevel: lvl, campaignCompleted: false };
    }
  }
  return { currentLevel: TOTAL_CAMPAIGN_LEVELS, campaignCompleted: true };
}

export function upsertHotlineKumirProgress(
  db: Database.Database,
  rec: HotlineProgressRecord
): StudentHotlineProgressSummary {
  if (!hasHotlineKumirProgressTable(db) || !hasHotlineKumirStateTable(db)) {
    ensureHotlineKumirProgressSchema(db);
  }

  const runTx = db.transaction(() => {
    const firstName = rec.firstName.trim();
    const lastName = rec.lastName.trim();
    const className = rec.className.trim();

    const beforeSummary = getStudentHotlineProgress(db, { firstName, lastName, className });
    const maxAllowedLevel = beforeSummary.campaignCompleted ? TOTAL_CAMPAIGN_LEVELS : beforeSummary.currentLevel;
    if (!isHotlineTestAccount(firstName, lastName) && rec.levelId > maxAllowedLevel) {
      const err = new Error('LEVEL_LOCKED') as Error & { currentLevel?: number };
      err.currentLevel = beforeSummary.currentLevel;
      throw err;
    }

    const canonical = resolveCanonicalIdentity(db, { firstName, lastName, className });
    const writeFirstName = canonical.firstName;
    const writeLastName = canonical.lastName;

    const existing = db
      .prepare(
        `SELECT id, best_rank, best_score, best_style, mask_id, kumir_loc,
                used_loops, used_conditions, used_subprograms, linux_commands_count,
                best_time_sec, attempts
         FROM hotline_kumir_progress
         WHERE first_name = ? AND last_name = ? AND student_class = ? AND level_id = ?`
      )
      .get(writeFirstName, writeLastName, className, rec.levelId) as
      | {
          id: number;
          best_rank: string;
          best_score: number;
          best_style: string;
          mask_id: string;
          kumir_loc: number;
          used_loops: number;
          used_conditions: number;
          used_subprograms: number;
          linux_commands_count: number;
          best_time_sec: number;
          attempts: number;
        }
      | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO hotline_kumir_progress (
          first_name, last_name, student_class, level_id, best_rank, best_score, best_style,
          mask_id, kumir_loc, used_loops, used_conditions, used_subprograms,
          linux_commands_count, best_time_sec, attempts
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      ).run(
        writeFirstName,
        writeLastName,
        className,
        rec.levelId,
        rec.grade,
        rec.score,
        rec.styleBadge,
        rec.maskId,
        rec.locCount,
        rec.usedLoops ? 1 : 0,
        rec.usedConditions ? 1 : 0,
        rec.usedSubprograms ? 1 : 0,
        rec.linuxCommandsCount,
        rec.timeSpentSec
      );
    } else {
      const newRankBetter = (RANK_WEIGHT[rec.grade] || 0) > (RANK_WEIGHT[existing.best_rank] || 0);
      const bestRank = newRankBetter ? rec.grade : existing.best_rank;
      const bestScore = Math.max(existing.best_score, rec.score);
      const bestStyle = rec.score >= existing.best_score ? rec.styleBadge : existing.best_style;
      const maskId = rec.score >= existing.best_score ? rec.maskId : existing.mask_id;
      const bestTime =
        existing.best_time_sec > 0 ? Math.min(existing.best_time_sec, rec.timeSpentSec) : rec.timeSpentSec;

      db.prepare(
        `UPDATE hotline_kumir_progress
         SET best_rank = ?,
             best_score = ?,
             best_style = ?,
             mask_id = ?,
             kumir_loc = ?,
             used_loops = ?,
             used_conditions = ?,
             used_subprograms = ?,
             linux_commands_count = ?,
             best_time_sec = ?,
             attempts = attempts + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).run(
        bestRank,
        bestScore,
        bestStyle,
        maskId,
        rec.locCount || existing.kumir_loc,
        rec.usedLoops || existing.used_loops ? 1 : 0,
        rec.usedConditions || existing.used_conditions ? 1 : 0,
        rec.usedSubprograms || existing.used_subprograms ? 1 : 0,
        Math.max(existing.linux_commands_count, rec.linuxCommandsCount),
        bestTime,
        existing.id
      );
    }

    const completedIds = new Set(beforeSummary.levels.map((l) => l.levelId));
    completedIds.add(rec.levelId);
    const { currentLevel: nextLevel } = computeNextLevel(completedIds);

    db.prepare(
      `INSERT INTO hotline_kumir_state (first_name, last_name, student_class, current_level, selected_mask, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(first_name, last_name, student_class) DO UPDATE SET
         current_level = excluded.current_level,
         selected_mask = excluded.selected_mask,
         updated_at = CURRENT_TIMESTAMP`
    ).run(writeFirstName, writeLastName, className, nextLevel, rec.maskId || 'richard');

    return getStudentHotlineProgress(db, { firstName: writeFirstName, lastName: writeLastName, className });
  });

  return runTx();
}

export function getStudentHotlineProgress(
  db: Database.Database,
  student: { firstName: string; lastName: string; className: string }
): StudentHotlineProgressSummary {
  if (!hasHotlineKumirProgressTable(db)) {
    return {
      completedCount: 0,
      totalLevels: TOTAL_CAMPAIGN_LEVELS,
      currentLevel: 1,
      campaignCompleted: false,
      selectedMask: 'richard',
      levels: [],
    };
  }

  const firstName = student.firstName.trim();
  const lastName = student.lastName.trim();
  const className = student.className.trim();
  const matchedIdentities = findMatchedIdentities(db, { firstName, lastName, className });

  if (matchedIdentities.length === 0) {
    return {
      completedCount: 0,
      totalLevels: TOTAL_CAMPAIGN_LEVELS,
      currentLevel: 1,
      campaignCompleted: false,
      selectedMask: 'richard',
      levels: [],
    };
  }

  type RawProgressRow = {
    level_id: number;
    best_rank: string;
    best_score: number;
    best_style: string;
    mask_id: string;
    kumir_loc: number;
    used_loops: number;
    used_conditions: number;
    used_subprograms: number;
    linux_commands_count: number;
    best_time_sec: number;
    attempts: number;
    updated_at: string;
  };

  const selectStmt = db.prepare(
    `SELECT level_id, best_rank, best_score, best_style, mask_id, kumir_loc,
            used_loops, used_conditions, used_subprograms, linux_commands_count,
            best_time_sec, attempts, updated_at
     FROM hotline_kumir_progress
     WHERE first_name = ? AND last_name = ? AND student_class = ?
     ORDER BY level_id ASC`
  );

  const byLevel = new Map<number, HotlineLevelProgressRow>();
  for (const idPair of matchedIdentities) {
    const rows = selectStmt.all(idPair.firstName, idPair.lastName, className) as RawProgressRow[];
    for (const r of rows) {
      const lvlId = Number(r.level_id);
      const nextRow: HotlineLevelProgressRow = {
        levelId: lvlId,
        bestRank: r.best_rank,
        bestScore: Number(r.best_score),
        bestStyle: r.best_style,
        maskId: r.mask_id,
        kumirLoc: Number(r.kumir_loc),
        usedLoops: Boolean(r.used_loops),
        usedConditions: Boolean(r.used_conditions),
        usedSubprograms: Boolean(r.used_subprograms),
        linuxCommandsCount: Number(r.linux_commands_count),
        bestTimeSec: Number(r.best_time_sec),
        attempts: Number(r.attempts),
        updatedAt: r.updated_at,
      };
      const prev = byLevel.get(lvlId);
      if (!prev) {
        byLevel.set(lvlId, nextRow);
      } else {
        const useNextRank = (RANK_WEIGHT[nextRow.bestRank] || 0) > (RANK_WEIGHT[prev.bestRank] || 0);
        const useNextScore = nextRow.bestScore >= prev.bestScore;
        const bestTime =
          prev.bestTimeSec > 0 && nextRow.bestTimeSec > 0
            ? Math.min(prev.bestTimeSec, nextRow.bestTimeSec)
            : Math.max(prev.bestTimeSec, nextRow.bestTimeSec);
        byLevel.set(lvlId, {
          levelId: lvlId,
          bestRank: useNextRank ? nextRow.bestRank : prev.bestRank,
          bestScore: Math.max(prev.bestScore, nextRow.bestScore),
          bestStyle: useNextScore ? nextRow.bestStyle : prev.bestStyle,
          maskId: useNextScore ? nextRow.maskId : prev.maskId,
          kumirLoc: prev.kumirLoc > 0 && nextRow.kumirLoc > 0 ? Math.min(prev.kumirLoc, nextRow.kumirLoc) : Math.max(prev.kumirLoc, nextRow.kumirLoc),
          usedLoops: prev.usedLoops || nextRow.usedLoops,
          usedConditions: prev.usedConditions || nextRow.usedConditions,
          usedSubprograms: prev.usedSubprograms || nextRow.usedSubprograms,
          linuxCommandsCount: Math.max(prev.linuxCommandsCount, nextRow.linuxCommandsCount),
          bestTimeSec: bestTime,
          attempts: prev.attempts + nextRow.attempts,
          updatedAt: nextRow.updatedAt > prev.updatedAt ? nextRow.updatedAt : prev.updatedAt,
        });
      }
    }
  }

  const levels = Array.from(byLevel.values()).sort((a, b) => a.levelId - b.levelId);
  const { currentLevel, campaignCompleted } = computeNextLevel(levels.map((l) => l.levelId));

  let selectedMask = 'richard';
  if (hasHotlineKumirStateTable(db)) {
    const stateStmt = db.prepare(
      `SELECT selected_mask, updated_at FROM hotline_kumir_state
       WHERE first_name = ? AND last_name = ? AND student_class = ?`
    );
    const exactState = stateStmt.get(firstName, lastName, className) as
      | { selected_mask?: string; updated_at?: string }
      | undefined;
    if (exactState?.selected_mask) {
      selectedMask = exactState.selected_mask;
    } else {
      let latestUpdatedAt = '';
      for (const idPair of matchedIdentities) {
        const stateRow = stateStmt.get(idPair.firstName, idPair.lastName, className) as
          | { selected_mask?: string; updated_at?: string }
          | undefined;
        if (stateRow?.selected_mask && (stateRow.updated_at || '') >= latestUpdatedAt) {
          latestUpdatedAt = stateRow.updated_at || '';
          selectedMask = stateRow.selected_mask;
        }
      }
    }
  }

  return {
    completedCount: levels.length,
    totalLevels: TOTAL_CAMPAIGN_LEVELS,
    currentLevel,
    campaignCompleted,
    selectedMask,
    levels,
  };
}
