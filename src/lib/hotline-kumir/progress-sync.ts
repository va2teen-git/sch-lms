import type { MaskId } from './types.ts';

export type SyncStatus = 'idle' | 'online' | 'saving' | 'saved' | 'offline_queued' | 'error';

export interface SyncSnapshot {
  status: SyncStatus;
  pendingCount: number;
  message: string;
  lastError?: string;
}

export interface PendingProgressItem {
  levelId: number;
  progressBody: Record<string, unknown>;
  telemetryPayload: Record<string, unknown>;
  queuedAt: number;
}

export interface SavedProgressSummary {
  currentLevel: number;
  completedCount: number;
  campaignCompleted: boolean;
  selectedMask?: MaskId;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface HotlineProgressSyncOptions {
  firstName: string;
  lastName: string;
  studentClass: string;
  storage?: StorageLike;
  fetchImpl?: typeof fetch;
  retryDelaysMs?: number[];
  backgroundRetryIntervalMs?: number;
  getIsOnline?: () => boolean;
  sleepFn?: (ms: number) => Promise<void>;
  sendTelemetryFallback?: (payload: Record<string, unknown>) => boolean;
}

export interface FlushResult {
  ok: boolean;
  pendingCount: number;
  currentLevel?: number;
  error?: string;
}

function clampLevel(lvl: number): number {
  if (!Number.isFinite(lvl)) return 1;
  return Math.min(6, Math.max(1, Math.trunc(lvl)));
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createHotlineProgressSync(options: HotlineProgressSyncOptions) {
  const firstName = options.firstName.trim();
  const lastName = options.lastName.trim();
  const studentClass = options.studentClass.trim();
  const studentStorageKey = `${studentClass}:${lastName}:${firstName}`;
  const levelStorageKey = `cyber_boy_level:${studentStorageKey}`;
  const maskStorageKey = `cyber_boy_mask:${studentStorageKey}`;
  const pendingStorageKey = `cyber_boy_pending:${studentStorageKey}`;

  const storage: StorageLike =
    options.storage ??
    (typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        });

  const fetchImpl: typeof fetch =
    options.fetchImpl ?? ((input, init) => fetch(input, init));
  const retryDelaysMs = options.retryDelaysMs ?? [350, 1000];
  const backgroundRetryIntervalMs = options.backgroundRetryIntervalMs ?? 15000;
  const sleepFn = options.sleepFn ?? defaultSleep;
  const getIsOnline =
    options.getIsOnline ??
    (() => (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true));

  const readPending = (): PendingProgressItem[] => {
    try {
      const raw = storage.getItem(pendingStorageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is PendingProgressItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            Number.isFinite(Number((item as PendingProgressItem).levelId)) &&
            typeof (item as PendingProgressItem).progressBody === 'object'
        )
        .sort((a, b) => a.levelId - b.levelId);
    } catch {
      return [];
    }
  };

  const writePending = (items: PendingProgressItem[]) => {
    const sorted = [...items].sort((a, b) => a.levelId - b.levelId);
    try {
      if (sorted.length === 0) {
        if (storage.removeItem) storage.removeItem(pendingStorageKey);
        else storage.setItem(pendingStorageKey, '[]');
      } else {
        storage.setItem(pendingStorageKey, JSON.stringify(sorted));
      }
    } catch {
      // Ignore quota errors
    }
  };

  const maxPendingNextLevel = (items: PendingProgressItem[]): number => {
    if (items.length === 0) return 1;
    const maxCompleted = Math.max(...items.map((i) => clampLevel(i.levelId)));
    return clampLevel(maxCompleted + 1);
  };

  const initialPending = readPending();
  let currentSnapshot: SyncSnapshot =
    initialPending.length > 0
      ? {
          status: 'offline_queued',
          pendingCount: initialPending.length,
          message: `В очереди сохранения: ${initialPending.length} ур. Ожидание связи с сервером.`,
        }
      : {
          status: 'idle',
          pendingCount: 0,
          message: 'Синхронизация с сервером активна',
        };

  const listeners = new Set<(snap: SyncSnapshot) => void>();
  const emit = (next: SyncSnapshot) => {
    currentSnapshot = next;
    for (const listener of listeners) {
      listener(next);
    }
  };

  const subscribe = (listener: (snap: SyncSnapshot) => void): (() => void) => {
    listeners.add(listener);
    listener(currentSnapshot);
    return () => {
      listeners.delete(listener);
    };
  };

  const getSnapshot = (): SyncSnapshot => currentSnapshot;

  const getInitialCachedState = (): { initialLevel: number; initialMask: MaskId; pendingCount: number } => {
    const pending = readPending();
    const cachedRaw = parseInt(storage.getItem(levelStorageKey) || '1', 10);
    const cachedLevel = Number.isFinite(cachedRaw) ? clampLevel(cachedRaw) : 1;
    const initialLevel = clampLevel(Math.max(cachedLevel, maxPendingNextLevel(pending)));
    const initialMask = (storage.getItem(maskStorageKey) || 'richard') as MaskId;
    return { initialLevel, initialMask, pendingCount: pending.length };
  };

  const setCachedLevel = (levelId: number, mask: MaskId) => {
    const pending = readPending();
    const safeLevel = clampLevel(Math.max(levelId, maxPendingNextLevel(pending)));
    try {
      storage.setItem(levelStorageKey, String(safeLevel));
      storage.setItem(maskStorageKey, mask);
    } catch {
      // Ignore storage errors
    }
  };

  const postWithRetry = async (
    item: PendingProgressItem
  ): Promise<
    | { kind: 'ok'; currentLevel?: number }
    | { kind: 'locked'; currentLevel?: number }
    | { kind: 'bad_request'; error: string }
    | { kind: 'transient_error'; error: string }
  > => {
    let lastError = 'Ошибка сети';
    const maxAttempts = retryDelaysMs.length + 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetchImpl('/api/hotline-kumir/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.progressBody),
          keepalive: true,
          cache: 'no-store',
        });

        if (res.ok) {
          let currentLevel: number | undefined;
          try {
            const data = await res.json();
            if (data?.currentLevel) {
              currentLevel = clampLevel(Number(data.currentLevel));
            }
          } catch {
            // Ignore JSON parse fallback
          }
          return { kind: 'ok', currentLevel };
        }

        let errJson: { error?: string; currentLevel?: number } = {};
        try {
          errJson = await res.json();
        } catch {
          // Ignore non-JSON error body
        }

        if (res.status === 403) {
          return {
            kind: 'locked',
            currentLevel: errJson.currentLevel ? clampLevel(Number(errJson.currentLevel)) : undefined,
          };
        }

        if (res.status >= 400 && res.status < 500) {
          return {
            kind: 'bad_request',
            error: errJson.error || `HTTP ${res.status}`,
          };
        }

        lastError = errJson.error || `HTTP ${res.status}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Сбой сети';
      }

      if (attempt < retryDelaysMs.length) {
        await sleepFn(retryDelaysMs[attempt]);
      }
    }

    return { kind: 'transient_error', error: lastError };
  };

  const sendTelemetryBestEffort = async (payload: Record<string, unknown>) => {
    try {
      if (options.sendTelemetryFallback?.(payload)) {
        return;
      }
      await fetchImpl('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
        cache: 'no-store',
      });
    } catch {
      // Telemetry log failure must never block or undo progress save
    }
  };

  let flushingPromise: Promise<FlushResult> | null = null;

  const flushPendingQueue = async (): Promise<FlushResult> => {
    if (flushingPromise) return flushingPromise;

    flushingPromise = (async (): Promise<FlushResult> => {
      let lastServerLevel: number | undefined;

      while (true) {
        const queue = readPending();
        if (queue.length === 0) {
          emit({
            status: 'saved',
            pendingCount: 0,
            message: 'Прогресс сохранён на сервере ✓',
          });
          return { ok: true, pendingCount: 0, currentLevel: lastServerLevel };
        }

        emit({
          status: 'saving',
          pendingCount: queue.length,
          message: `⏳ Сохраняем прогресс на сервере (очередь: ${queue.length})...`,
        });

        const head = queue[0];
        const outcome = await postWithRetry(head);

        if (outcome.kind === 'ok') {
          const remaining = readPending().filter((i) => i.levelId !== head.levelId);
          writePending(remaining);
          if (outcome.currentLevel !== undefined) {
            lastServerLevel = outcome.currentLevel;
            const effective = clampLevel(Math.max(outcome.currentLevel, maxPendingNextLevel(remaining)));
            try {
              storage.setItem(levelStorageKey, String(effective));
            } catch {
              // Ignore storage errors
            }
          }
          await sendTelemetryBestEffort(head.telemetryPayload);
          continue;
        }

        if (outcome.kind === 'bad_request') {
          const remaining = readPending().filter((i) => i.levelId !== head.levelId);
          writePending(remaining);
          emit({
            status: 'error',
            pendingCount: remaining.length,
            message: `Ошибка сохранения уровня ${head.levelId}: ${outcome.error}`,
            lastError: outcome.error,
          });
          return { ok: false, pendingCount: remaining.length, error: outcome.error };
        }

        if (outcome.kind === 'locked') {
          const expectedText = outcome.currentLevel ? ` (ожидается ур. ${outcome.currentLevel})` : '';
          const msg = `Сервер требует сдать предыдущий уровень${expectedText}`;
          emit({
            status: 'error',
            pendingCount: queue.length,
            message: msg,
            lastError: msg,
          });
          return { ok: false, pendingCount: queue.length, error: msg };
        }

        // transient_error: keep item in queue and notify user clearly
        const count = readPending().length;
        const offlineMsg = `Нет связи с сервером — прогресс в локальной очереди (${count}). Не закрывай вкладку или нажми «Повторить».`;
        emit({
          status: 'offline_queued',
          pendingCount: count,
          message: offlineMsg,
          lastError: outcome.error,
        });
        return { ok: false, pendingCount: count, error: outcome.error };
      }
    })();

    try {
      return await flushingPromise;
    } finally {
      flushingPromise = null;
    }
  };

  const saveLevelCompletion = async (
    progressBody: Record<string, unknown>,
    telemetryPayload: Record<string, unknown>
  ): Promise<FlushResult> => {
    const levelId = clampLevel(Number(progressBody.levelId || 1));
    const maskId = String(progressBody.maskId || 'richard') as MaskId;
    const existing = readPending().filter((item) => item.levelId !== levelId);
    existing.push({
      levelId,
      progressBody,
      telemetryPayload,
      queuedAt: Date.now(),
    });
    writePending(existing);

    const optimisticNext = clampLevel(levelId + 1);
    const cachedNow = clampLevel(parseInt(storage.getItem(levelStorageKey) || '1', 10));
    try {
      storage.setItem(levelStorageKey, String(Math.max(cachedNow, optimisticNext)));
      storage.setItem(maskStorageKey, maskId);
    } catch {
      // Ignore storage errors
    }

    emit({
      status: 'saving',
      pendingCount: existing.length,
      message: '⏳ Сохраняем прогресс на сервере...',
    });

    return flushPendingQueue();
  };

  const loadSavedProgress = async (): Promise<SavedProgressSummary | null> => {
    const initialQueue = readPending();
    if (initialQueue.length > 0) {
      await flushPendingQueue();
    }

    try {
      const res = await fetchImpl(
        `/api/hotline-kumir/progress?firstName=${encodeURIComponent(firstName)}&lastName=${encodeURIComponent(lastName)}&className=${encodeURIComponent(studentClass)}`,
        { cache: 'no-store' }
      );

      if (!res.ok) {
        const pendingCount = readPending().length;
        emit(
          pendingCount > 0
            ? {
                status: 'offline_queued',
                pendingCount,
                message: `Нет связи с сервером — в очереди ${pendingCount} ур.`,
                lastError: `HTTP ${res.status}`,
              }
            : {
                status: 'error',
                pendingCount: 0,
                message: 'Нет связи с сервером — загружен локальный кэш',
                lastError: `HTTP ${res.status}`,
              }
        );
        return null;
      }

      const data = await res.json();
      if (!data || data.success === false) {
        const pendingCount = readPending().length;
        emit({
          status: pendingCount > 0 ? 'offline_queued' : 'error',
          pendingCount,
          message: 'Ошибка ответа сервера — загружен локальный кэш',
          lastError: String(data?.error || 'Invalid response'),
        });
        return null;
      }

      const serverLevel = clampLevel(Number(data.currentLevel || 1));
      const pending = readPending();
      const effectiveLevel =
        pending.length > 0 ? clampLevel(Math.max(serverLevel, maxPendingNextLevel(pending))) : serverLevel;

      try {
        storage.setItem(levelStorageKey, String(effectiveLevel));
        if (data.selectedMask) {
          storage.setItem(maskStorageKey, String(data.selectedMask));
        }
      } catch {
        // Ignore storage errors
      }

      if (pending.length > 0) {
        emit({
          status: 'offline_queued',
          pendingCount: pending.length,
          message: `Нет связи с сервером — прогресс в локальной очереди (${pending.length}).`,
        });
      } else {
        emit({
          status: 'online',
          pendingCount: 0,
          message: 'Синхронизация с сервером ОК',
        });
      }

      return {
        currentLevel: effectiveLevel,
        completedCount: Number(data.completedCount || 0),
        campaignCompleted: Boolean(data.campaignCompleted),
        selectedMask: data.selectedMask as MaskId | undefined,
      };
    } catch (err) {
      const pendingCount = readPending().length;
      const errMsg = err instanceof Error ? err.message : 'Сбой сети';
      emit(
        pendingCount > 0
          ? {
              status: 'offline_queued',
              pendingCount,
              message: `Нет связи с сервером — в очереди ${pendingCount} ур.`,
              lastError: errMsg,
            }
          : {
              status: 'error',
              pendingCount: 0,
              message: 'Нет связи с сервером — загружен локальный кэш',
              lastError: errMsg,
            }
      );
      return null;
    }
  };

  const bindWindowListeners = (onServerRecovered?: () => Promise<void> | void): (() => void) => {
    if (typeof window === 'undefined') return () => {};

    const onOnline = () => {
      if (readPending().length > 0) {
        void flushPendingQueue().then((res) => {
          if (res.ok) {
            void onServerRecovered?.();
          }
        });
      } else {
        void onServerRecovered?.();
      }
    };

    const onOffline = () => {
      const count = readPending().length;
      if (count > 0) {
        emit({
          status: 'offline_queued',
          pendingCount: count,
          message: `Сеть отключена — в очереди ${count} ур. Не закрывай вкладку!`,
        });
      } else {
        emit({
          status: 'error',
          pendingCount: 0,
          message: 'Сеть отключена — прогресс не сохраняется на сервер',
        });
      }
    };

    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void onServerRecovered?.();
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (readPending().length > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('beforeunload', onBeforeUnload);

    const retryTimer = window.setInterval(() => {
      if (readPending().length > 0 && getIsOnline()) {
        void flushPendingQueue();
      }
    }, backgroundRetryIntervalMs);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.clearInterval(retryTimer);
    };
  };

  return {
    keys: {
      levelStorageKey,
      maskStorageKey,
      pendingStorageKey,
    },
    getInitialCachedState,
    setCachedLevel,
    getSnapshot,
    subscribe,
    getPendingItems: readPending,
    saveLevelCompletion,
    flushPendingQueue,
    loadSavedProgress,
    bindWindowListeners,
  };
}
