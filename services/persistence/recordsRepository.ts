import * as FileSystem from 'expo-file-system/legacy';
import type { RawRecord } from '../../types';
import { usesWebJsonStore } from './jsonFileStore';

export interface FileSystemRecordsClient {
  documentDirectory?: string | null;
  cacheDirectory?: string | null;
  getInfoAsync(fileUri: string): Promise<{ exists: boolean }>;
  readAsStringAsync(fileUri: string): Promise<string>;
  writeAsStringAsync(fileUri: string, contents: string): Promise<void>;
  deleteAsync(fileUri: string, options?: { idempotent?: boolean }): Promise<void>;
}

export interface RecordsRepository {
  load: () => Promise<RawRecord[]>;
  save: (records: RawRecord[]) => Promise<void>;
  clear: () => Promise<void>;
  fileUri: string;
}

export type RecordsRepositoryOptions = {
  fileName?: string;
  client?: FileSystemRecordsClient;
};

/** Derived dates and deprecated local-only fields never belong in storage. */
export function sanitizeRecordsForStorage(records: RawRecord[]): RawRecord[] {
  return records.map(record => {
    const persisted: RawRecord = { ...record };
    delete persisted.parsedDate;
    delete persisted.postponedToPeriod;
    return persisted;
  });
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
      return parsed as RawRecord[];
    },
    async save(records) {
      await client.writeAsStringAsync(fileUri, JSON.stringify(sanitizeRecordsForStorage(records)));
    },
    async clear() {
      await client.deleteAsync(fileUri, { idempotent: true });
    },
  };
}
