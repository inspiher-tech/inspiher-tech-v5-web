export interface ServerClockSnapshot {
  readonly isReady: boolean;
  readonly isSynced: boolean;
  readonly clockOffsetMs: number;
  readonly syncGeneration: number;
  readonly previewRegistrationOpen: boolean;
}

const SERVER_SNAPSHOT: ServerClockSnapshot = {
  isReady: false,
  isSynced: false,
  clockOffsetMs: 0,
  syncGeneration: 0,
  previewRegistrationOpen: false,
};

let snapshot: ServerClockSnapshot = SERVER_SNAPSHOT;
let syncedServerMs = 0;
let syncedPerfMs = 0;
let lastSyncAttemptPerfMs = -Infinity;
let inflightSync: Promise<void> | null = null;
let visibilityBound = false;

const listeners = new Set<() => void>();
const MIN_RESYNC_INTERVAL_MS = 30_000;

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function getServerClockSnapshot(): ServerClockSnapshot {
  return snapshot;
}

export function getServerClockServerSnapshot(): ServerClockSnapshot {
  return SERVER_SNAPSHOT;
}

/**
 * Returns the authoritative current epoch time in ms anchored to `/api/v1/time`
 * using a monotonic `performance.now()` delta so client clock skew or mid-session
 * OS clock changes never affect countdowns or scheduled unlock checks.
 */
export function getServerNowMs(): number {
  if (typeof performance !== "undefined" && snapshot.isSynced) {
    return Math.round(syncedServerMs + (performance.now() - syncedPerfMs));
  }
  return Date.now() + snapshot.clockOffsetMs;
}

export function syncServerClock(force = false): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }
  if (inflightSync) {
    return inflightSync;
  }

  const nowPerf = performance.now();
  if (
    !force &&
    snapshot.isSynced &&
    nowPerf - lastSyncAttemptPerfMs < MIN_RESYNC_INTERVAL_MS
  ) {
    return Promise.resolve();
  }

  lastSyncAttemptPerfMs = nowPerf;
  const t0 = Date.now();
  const p0 = performance.now();

  inflightSync = window
    .fetch("/api/v1/time", {
      method: "GET",
      cache: "no-store",
    })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        serverNow?: unknown;
        previewRegistrationOpen?: unknown;
      };
      const serverNow = data?.serverNow;
      if (typeof serverNow !== "number" || !Number.isFinite(serverNow)) {
        throw new Error("Invalid serverNow payload");
      }

      const t1 = Date.now();
      const p1 = performance.now();
      const halfRtt = Math.max(0, Math.min(2500, Math.round((p1 - p0) / 2)));
      const localMid = Math.round((t0 + t1) / 2);

      syncedServerMs = serverNow + halfRtt;
      syncedPerfMs = p1;
      snapshot = {
        isReady: true,
        isSynced: true,
        clockOffsetMs: serverNow - localMid,
        syncGeneration: snapshot.syncGeneration + 1,
        previewRegistrationOpen: data?.previewRegistrationOpen === true,
      };
      emit();
    })
    .catch(() => {
      // Preserve an existing synced anchor if re-sync fails; otherwise mark ready
      // so the UI degrades cleanly rather than stalling on "--" while offline.
      if (!snapshot.isReady) {
        snapshot = {
          ...snapshot,
          isReady: true,
        };
        emit();
      }
    })
    .finally(() => {
      inflightSync = null;
    });

  return inflightSync;
}

function handleVisibilityChange(): void {
  if (typeof document !== "undefined" && !document.hidden) {
    void syncServerClock(false);
  }
}

export function subscribeServerClock(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof document !== "undefined" && !visibilityBound) {
    visibilityBound = true;
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
  return () => {
    listeners.delete(listener);
    if (
      listeners.size === 0 &&
      typeof document !== "undefined" &&
      visibilityBound
    ) {
      visibilityBound = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  };
}

