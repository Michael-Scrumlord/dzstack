/** A retry timer. The callback must run after after() returns. */
export interface RetryClock {
  after(delayMs: number, callback: () => void): () => void;
}

export const systemClock: RetryClock = {
  after(delayMs, callback) {
    const timer = setTimeout(callback, delayMs);
    return () => clearTimeout(timer);
  },
};
