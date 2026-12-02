import koreanMessages from './ko.json' with { type: 'json' };

export const defaultLocale = 'ko';

export function t(key, values = {}) {
  const message = koreanMessages[key];
  if (message === undefined) throw new Error(`Missing translation: ${key}`);
  return message.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}
