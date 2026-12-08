import { useSettings } from '../settings';
import { type StringKey, strings } from './strings';

export function useT() {
  const { lang } = useSettings();
  return (key: StringKey) => strings[lang][key];
}

export type Translate = ReturnType<typeof useT>;
