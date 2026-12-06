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
    try {
        await writeStoredJson(ACCOUNT_CONFIG_FILE_NAME, excludedAccounts);
    } catch (e) {
        console.error('Failed to save account config', e);
    }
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
    try {
        await writeStoredJson(CUSTOM_MAPPINGS_FILE_NAME, mappings);
    } catch (e) {
        console.error('Failed to save custom account mappings', e);
    }
};
