/** Small external store: stage labels update without re-rendering the app's study tree. */
export function createModulationTransitionStatus() {
  let cycle = 1;
  let stage: number | null = null;
  const listeners = new Set<() => void>();
  return {
    getCycle: () => cycle,
    setCycle: (value: number) => {
      if (cycle === value) return;
      cycle = value;
      listeners.forEach(listener => listener());
    },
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
