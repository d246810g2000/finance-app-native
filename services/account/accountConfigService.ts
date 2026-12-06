import { CustomAccountMappings } from '../../types';
import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';

const ACCOUNT_CONFIG_FILE_NAME = 'account_config.json';
const CUSTOM_MAPPINGS_FILE_NAME = 'custom_account_mappings.json';

export const loadExcludedAccounts = async (): Promise<string[]> => {
    try {
        const parsed = await readStoredJson<string[]>(ACCOUNT_CONFIG_FILE_NAME);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        console.error('Failed to load account config', e);
        return [];
    }
};

export const saveExcludedAccounts = async (excludedAccounts: string[]): Promise<void> => {
    await writeStoredJson(ACCOUNT_CONFIG_FILE_NAME, excludedAccounts);
};

export const loadCustomAccountMappings = async (): Promise<CustomAccountMappings> => {
    try {
        const parsed = await readStoredJson<CustomAccountMappings>(CUSTOM_MAPPINGS_FILE_NAME);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
        console.error('Failed to load custom account mappings', e);
        return {};
    }
};

export const saveCustomAccountMappings = async (mappings: CustomAccountMappings): Promise<void> => {
    await writeStoredJson(CUSTOM_MAPPINGS_FILE_NAME, mappings);
};
