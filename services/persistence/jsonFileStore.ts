import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

const KEY_PREFIX = 'finance-app:';

/** 瀏覽器沒有 expo-file-system，改把小型 JSON 放在 localStorage。 */
export function usesWebJsonStore(): boolean {
  return Platform.OS === 'web' && typeof localStorage !== 'undefined';
}

function storageKey(fileName: string): string {
  return `${KEY_PREFIX}${fileName}`;
}

function nativeUri(fileName: string): string {
  return `${FileSystem.documentDirectory || FileSystem.cacheDirectory || ''}${fileName}`;
}

export async function readStoredJson<T>(fileName: string): Promise<T | undefined> {
  if (usesWebJsonStore()) {
    const raw = localStorage.getItem(storageKey(fileName));
    if (raw == null || raw === '') return undefined;
    return JSON.parse(raw) as T;
  }

  const uri = nativeUri(fileName);
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) return undefined;
  const content = await FileSystem.readAsStringAsync(uri);
  if (!content) return undefined;
  return JSON.parse(content) as T;
}

export async function writeStoredJson(fileName: string, value: unknown): Promise<void> {
  const payload = JSON.stringify(value);
  if (usesWebJsonStore()) {
    localStorage.setItem(storageKey(fileName), payload);
    return;
  }
  await FileSystem.writeAsStringAsync(nativeUri(fileName), payload);
}
