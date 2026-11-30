/** Serialize async notification sync operations by key so concurrent effects cannot schedule duplicates. */
export function createKeyedLock() {
  const chains = new Map<string, Promise<unknown>>();

  return function runLocked<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = chains.get(key) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    const tail = next.then(() => undefined, () => undefined);
    chains.set(key, tail);
    void tail.then(() => {
      if (chains.get(key) === tail) chains.delete(key);
    });
    return next;
  };
}
