// The tank is kept in this browser only. Storage can be missing or full, and the tank works without it.
import type { FishData } from './dogfish';

const KEY = 'dogfish-tank-v1';
export const MAX_FISH = 40;

export const loadFish = (): FishData[] | null => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? (list as FishData[]) : null;
  } catch {
    return null;
  }
};

export const saveFish = (list: FishData[]): boolean => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
};
