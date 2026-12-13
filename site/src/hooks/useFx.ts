import { useSyncExternalStore } from 'react';
import { PROFILES, getFx, setFxChoice, subscribeFx } from '../utils/effects';

/** Current effects level (and its profile); re-renders when it changes. */
export const useFx = () => {
  const state = useSyncExternalStore(subscribeFx, getFx, getFx);
  return { ...state, profile: PROFILES[state.tier], setChoice: setFxChoice };
};
