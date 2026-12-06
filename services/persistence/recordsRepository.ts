import * as FileSystem from 'expo-file-system/legacy';
import type { RawRecord } from '../../types';
import { sanitizeRawRecords } from '../core/rawRecord';
import { usesWebJsonStore } from './jsonFileStore';

export interface FileSystemRecordsClient {
  documentDirectory?: string | null;
  cacheDirectory?: string | null;
  getInfoAsync(fileUri: string): Promise<{ exists: boolean }>;
  readAsStringAsync(fileUri: string): Promise<string>;
  writeAsStringAsync(fileUri: string, contents: string): Promise<void>;
  deleteAsync(fileUri: string, options?: { idempotent?: boolean }): Promise<void>;
}

export type ReconciliationWrite = { id: string; isReconciled?: boolean };

export interface RecordsRepository {
  load: () => Promise<RawRecord[]>;
  save: (records: RawRecord[]) => Promise<void>;
  clear: () => Promise<void>;
  /** 對帳增量寫入；未實作時呼叫端應改走全量 save。 */
  patchReconciled?: (updates: ReconciliationWrite[]) => Promise<void>;
  fileUri: string;
}

export type RecordsRepositoryOptions = {
  fileName?: string;
  client?: FileSystemRecordsClient;
};

/** @deprecated 改用 `sanitizeRawRecords`（`services/core/rawRecord`）。 */
export function sanitizeRecordsForStorage(records: RawRecord[]): RawRecord[] {
  return sanitizeRawRecords(records);
}

function createBrowserStorageClient(fileName: string): FileSystemRecordsClient {
  const key = `finance-app:${fileName}`;
  return {
    async getInfoAsync() {
      return { exists: localStorage.getItem(key) != null };
    },
    async readAsStringAsync() {
      return localStorage.getItem(key) ?? '';
    },
    async writeAsStringAsync(_fileUri, contents) {
      localStorage.setItem(key, contents);
    },
    async deleteAsync() {
      localStorage.removeItem(key);
    },
  };
}

export function createFileSystemRecordsRepository(
  options: RecordsRepositoryOptions = {},
): RecordsRepository {
  const fileName = options.fileName ?? 'finance_records.json';
  const client = options.client ?? (usesWebJsonStore() ? createBrowserStorageClient(fileName) : FileSystem);
  const directory = FileSystem.documentDirectory || FileSystem.cacheDirectory || '';
  const fileUri = usesWebJsonStore() && !options.client
    ? `localStorage://${fileName}`
    : `${directory}${fileName}`;

  return {
    fileUri,
    async load() {
      const info = await client.getInfoAsync(fileUri);
      if (!info.exists) return [];

      const content = await client.readAsStringAsync(fileUri);
      if (!content) return [];
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed)) throw new Error('Records file must contain an array');
      return sanitizeRawRecords(parsed as RawRecord[]);
    },
    async save(records) {
      await client.writeAsStringAsync(fileUri, JSON.stringify(sanitizeRawRecords(records)));
    },
    async clear() {
      await client.deleteAsync(fileUri, { idempotent: true });
    },
  };
}
