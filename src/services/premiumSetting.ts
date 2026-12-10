import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'hide_premium_translations_v1';

/**
 * Настройка «Скрыть Premium-озвучки». Premium без подписки отдаёт только минутный
 * промо-ролик, поэтому такие озвучки можно убрать из списка совсем.
 * Меняется и в «Настройках», и в меню экрана фильма — оба места видят одно значение.
 */
let hidePremium = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

export function subscribeHidePremium(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getHidePremium(): boolean {
  return hidePremium;
}

export async function loadHidePremium(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(KEY);
    if (stored !== null && (stored === '1') !== hidePremium) {
      hidePremium = stored === '1';
      notify();
    }
  } catch {
    // Не прочиталось — остаётся значение по умолчанию
  }
}

export function setHidePremium(value: boolean): void {
  if (value === hidePremium) return;
  hidePremium = value;
  notify();
  AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => {});
}

/** Текущее значение настройки; компонент перерисуется при её изменении */
export function useHidePremium(): boolean {
  return useSyncExternalStore(subscribeHidePremium, getHidePremium);
}

/**
 * Озвучки для показа: без Premium, если он скрыт. Выбранная остаётся в списке,
 * даже если она Premium, — иначе непонятно, что сейчас играет.
 * Если бесплатных озвучек нет совсем, показываем все.
 */
export function visibleTranslations<T extends { id: string; premium?: boolean }>(
  translations: T[],
  hide: boolean,
  selectedId?: string,
): T[] {
  if (!hide) return translations;
  const visible = translations.filter((t) => !t.premium || t.id === selectedId);
  return visible.some((t) => !t.premium) ? visible : translations;
}
