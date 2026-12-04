/** Small external store: stage labels update without re-rendering the app's study tree. */
export function createModulationTransitionStatus() {
  let stage: number | null = null;
  const listeners = new Set<() => void>();
  return {
    getStage: () => stage,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setStage: (next: number | null) => {
      if (stage === next) return;
      stage = next;
      listeners.forEach(listener => listener());
    },
  };
}
