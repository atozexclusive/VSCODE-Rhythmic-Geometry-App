import { useSyncExternalStore } from 'react';

export interface ModulationTransitionStatus {
  getStage: () => number | null;
  subscribe: (listener: () => void) => () => void;
}
const subscribeIdle = () => () => {};
const getIdleStage = () => null;
export function useModulationTransitionStage(status?: ModulationTransitionStatus) {
  return useSyncExternalStore(status?.subscribe ?? subscribeIdle, status?.getStage ?? getIdleStage, getIdleStage);
}
