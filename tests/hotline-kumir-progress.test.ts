import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {
  ensureHotlineKumirProgressSchema,
  getStudentHotlineProgress,
  isHotlineTestAccount,
  normalizeStudentNameToken,
  upsertHotlineKumirProgress,
} from '../src/lib/hotline-kumir-progress.ts';
import {
  createHotlineProgressSync,
  type StorageLike,
} from '../src/lib/hotline-kumir/progress-sync.ts';

function createMemoryStorage(): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function makeRecord(firstName: string, lastName: string, className: string, levelId: number) {
  return {
    firstName,
    lastName,
    className,
    levelId,
    grade: 'A' as const,
    score: 1720,
    styleBadge: 'GHOST' as const,
    maskId: 'tony',
    locCount: 5,
    usedLoops: true,
    usedConditions: false,
    usedSubprograms: false,
    linuxCommandsCount: 4,
    timeSpentSec: 45,
  };
}

test('SQLite progress: sequential progression, case/yo-insensitive and swapped First/Last name matching', () => {
  const db = new Database(':memory:');
  ensureHotlineKumirProgressSchema(db);

  upsertHotlineKumirProgress(db, makeRecord('Артём', 'Загребнев', '11-класс_углубленный', 1));
  upsertHotlineKumirProgress(db, makeRecord('Артём', 'Загребнев', '11-класс_углубленный', 2));
  const after3 = upsertHotlineKumirProgress(db, makeRecord('Артём', 'Загребнев', '11-класс_углубленный', 3));

  assert.equal(after3.completedCount, 3);
  assert.equal(after3.currentLevel, 4);
  assert.equal(after3.selectedMask, 'tony');

  // Lookup with lowercase & е instead of ё
  assert.equal(normalizeStudentNameToken('  Артём  '), 'артем');
  const lowerSummary = getStudentHotlineProgress(db, {
    firstName: 'артем',
    lastName: 'загребнев',
    className: '11-класс_углубленный',
  });
  assert.equal(lowerSummary.completedCount, 3);
  assert.equal(lowerSummary.currentLevel, 4);

  // Lookup and upsert with swapped First/Last name
  const swappedSummary = getStudentHotlineProgress(db, {
    firstName: 'Загребнев',
    lastName: 'артем',
    className: '11-класс_углубленный',
  });
  assert.equal(swappedSummary.completedCount, 3);
  assert.equal(swappedSummary.currentLevel, 4);

  // Upserting level 4 under swapped/lowercased name keeps canonical identity without splitting rows
  const after4 = upsertHotlineKumirProgress(db, makeRecord('загребнев', 'артем', '11-класс_углубленный', 4));
  assert.equal(after4.completedCount, 4);
  assert.equal(after4.currentLevel, 5);
  assert.equal(after4.campaignCompleted, false);

  // Level 6 is locked until Level 5 is completed
  assert.throws(
    () => upsertHotlineKumirProgress(db, makeRecord('Артём', 'Загребнев', '11-класс_углубленный', 6)),
    (err: Error & { currentLevel?: number }) => err.message === 'LEVEL_LOCKED' && err.currentLevel === 5
  );

  // Completing Level 5 unlocks Level 6; completing Level 6 finishes the 6-level campaign
  const after5 = upsertHotlineKumirProgress(db, makeRecord('Артём', 'Загребнев', '11-класс_углубленный', 5));
  assert.equal(after5.completedCount, 5);
  assert.equal(after5.currentLevel, 6);
  assert.equal(after5.campaignCompleted, false);

  const after6 = upsertHotlineKumirProgress(db, makeRecord('Артём', 'Загребнев', '11-класс_углубленный', 6));
  assert.equal(after6.completedCount, 6);
  assert.equal(after6.currentLevel, 6);
  assert.equal(after6.campaignCompleted, true);

  const distinctIdentities = db
    .prepare('SELECT DISTINCT first_name, last_name FROM hotline_kumir_progress')
    .all() as Array<{ first_name: string; last_name: string }>;
  assert.equal(distinctIdentities.length, 1);
  assert.equal(distinctIdentities[0].first_name, 'Артём');
  assert.equal(distinctIdentities[0].last_name, 'Загребнев');

  // LEVEL_LOCKED includes expected currentLevel
  assert.throws(
    () => upsertHotlineKumirProgress(db, makeRecord('Ульяна', 'Неборская', '10-класс_углубленный', 3)),
    (err: Error & { currentLevel?: number }) => err.message === 'LEVEL_LOCKED' && err.currentLevel === 1
  );

  db.close();
});

test('HotlineProgressSync: queues offline completions, flushes in order on recovery, and preserves cache on 503 GET', async () => {
  const storage = createMemoryStorage();
  let networkDown = true;
  const postedLevels: number[] = [];
  const callOrder: string[] = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    callOrder.push(`${method} ${url}`);

    if (url.includes('/api/hotline-kumir/progress') && method === 'POST') {
      if (networkDown) {
        throw new TypeError('Failed to fetch');
      }
      const body = JSON.parse(String(init?.body || '{}'));
      postedLevels.push(body.levelId);
      return new Response(
        JSON.stringify({
          success: true,
          currentLevel: Math.min(6, body.levelId + 1),
          completedCount: body.levelId,
          campaignCompleted: body.levelId >= 6,
          selectedMask: body.maskId,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('/api/telemetry') && method === 'POST') {
      if (networkDown) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/hotline-kumir/progress') && method === 'GET') {
      if (networkDown) {
        return new Response(JSON.stringify({ success: false, error: 'Database temporarily unavailable' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const nextLvl = postedLevels.length > 0 ? Math.min(6, Math.max(...postedLevels) + 1) : 3;
      return new Response(
        JSON.stringify({
          success: true,
          currentLevel: nextLvl,
          completedCount: nextLvl - 1,
          campaignCompleted: false,
          selectedMask: 'tony',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    throw new Error(`Unexpected fetch: ${method} ${url}`);
  };

  const sync = createHotlineProgressSync({
    firstName: 'Ульяна',
    lastName: 'Неборская',
    studentClass: '10-класс_углубленный',
    storage,
    fetchImpl: mockFetch,
    retryDelaysMs: [0],
    sleepFn: async () => {},
  });

  // 1. Save level 3 and level 4 while offline
  const res3 = await sync.saveLevelCompletion(
    { firstName: 'Ульяна', lastName: 'Неборская', className: '10-класс_углубленный', levelId: 3, maskId: 'tony' },
    { level: 3 }
  );
  assert.equal(res3.ok, false);
  assert.equal(res3.pendingCount, 1);
  assert.equal(sync.getSnapshot().status, 'offline_queued');

  const res4 = await sync.saveLevelCompletion(
    { firstName: 'Ульяна', lastName: 'Неборская', className: '10-класс_углубленный', levelId: 4, maskId: 'tony' },
    { level: 4 }
  );
  assert.equal(res4.ok, false);
  assert.equal(res4.pendingCount, 2);
  assert.equal(storage.getItem(sync.keys.levelStorageKey), '5');

  // 2. While server returns 503 on GET, localStorage level must NOT be wiped back to 1
  const failedLoad = await sync.loadSavedProgress();
  assert.equal(failedLoad, null);
  assert.equal(storage.getItem(sync.keys.levelStorageKey), '5');
  assert.equal(sync.getPendingItems().length, 2);

  // 3. Network comes back -> loadSavedProgress flushes queue in ascending order BEFORE GET
  networkDown = false;
  callOrder.length = 0;
  const loaded = await sync.loadSavedProgress();

  assert.deepEqual(postedLevels, [3, 4]);
  assert.equal(sync.getPendingItems().length, 0);
  assert.equal(sync.getSnapshot().status, 'online');
  assert.equal(loaded?.currentLevel, 5);
  assert.equal(storage.getItem(sync.keys.levelStorageKey), '5');

  const firstPostIdx = callOrder.findIndex((c) => c.startsWith('POST /api/hotline-kumir/progress'));
  const getIdx = callOrder.findIndex((c) => c.startsWith('GET /api/hotline-kumir/progress'));
  assert.ok(firstPostIdx >= 0 && getIdx > firstPostIdx, 'Pending POSTs must flush before GET');
});

test('HotlineProgressSync: HTTP 503 on GET with empty queue does not reset cached level', async () => {
  const storage = createMemoryStorage();
  const sync = createHotlineProgressSync({
    firstName: 'Анастасия',
    lastName: 'Заверина',
    studentClass: '10-класс_углубленный',
    storage,
    fetchImpl: async () =>
      new Response(JSON.stringify({ success: false, error: 'Database temporarily unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    retryDelaysMs: [],
    sleepFn: async () => {},
  });

  sync.setCachedLevel(4, 'tony');
  const loaded = await sync.loadSavedProgress();

  assert.equal(loaded, null);
  assert.equal(storage.getItem(sync.keys.levelStorageKey), '4');
  assert.equal(sync.getSnapshot().status, 'error');
});

test('isHotlineTestAccount: Dark Lord identity variants and DB LEVEL_LOCKED bypass', () => {
  assert.equal(isHotlineTestAccount('Темный', 'Лорд'), true);
  assert.equal(isHotlineTestAccount('Тёмный', 'Лорд'), true);
  assert.equal(isHotlineTestAccount('лорд', 'тёмный'), true);
  assert.equal(isHotlineTestAccount('  ТЕМНЫЙ  ', '  лорд '), true);
  assert.equal(isHotlineTestAccount('Иван', 'Петров'), false);
  assert.equal(isHotlineTestAccount('Боец', 'Ночной'), false);

  const db = new Database(':memory:');
  ensureHotlineKumirProgressSchema(db);

  // Regular student still cannot skip directly to Level 6
  assert.throws(
    () => upsertHotlineKumirProgress(db, makeRecord('Иван', 'Петров', '8-класс', 6)),
    (err: Error & { currentLevel?: number }) => err.message === 'LEVEL_LOCKED' && err.currentLevel === 1
  );

  // Dark Lord test account can save Level 6 progress directly without Levels 1..5
  const darkLordSummary = upsertHotlineKumirProgress(db, makeRecord('Тёмный', 'Лорд', '8-класс', 6));
  assert.equal(darkLordSummary.completedCount, 1);
  assert.equal(darkLordSummary.levels[0].levelId, 6);
  db.close();
});
