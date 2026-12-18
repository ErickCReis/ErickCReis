export type StatModule<T> = {
  start: () => void;
  getLatest: () => T;
  getHistory: () => T[];
  getVersion: () => number;
};
