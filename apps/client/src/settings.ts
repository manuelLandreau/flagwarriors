import { useSyncExternalStore } from 'react';
import { type Lang, strings } from './i18n/strings';

export interface Settings {
  lang: Lang;
  sound: boolean;
}

const STORAGE_KEY = 'flagwarriors:settings';

function detectLang(): Lang {
  const preferred = navigator.language.slice(0, 2);
  return preferred in strings ? (preferred as Lang) : 'en';
}

function load(): Settings {
  const defaults: Settings = { lang: detectLang(), sound: true };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>;
    return {
      lang: saved.lang && saved.lang in strings ? saved.lang : defaults.lang,
      sound: typeof saved.sound === 'boolean' ? saved.sound : defaults.sound,
    };
  } catch {
    return defaults;
  }
}

let current = load();
const listeners = new Set<() => void>();

export const settings = {
  get: () => current,
  update(patch: Partial<Settings>) {
    current = { ...current, ...patch };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    document.documentElement.lang = current.lang;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

document.documentElement.lang = current.lang;

export const useSettings = () => useSyncExternalStore(settings.subscribe, settings.get);
