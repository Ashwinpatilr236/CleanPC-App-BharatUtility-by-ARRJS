import type { cleanpcApi } from '../electron/preload';

declare global {
  interface Window {
    cleanpc: typeof cleanpcApi;
  }
}

export {};
