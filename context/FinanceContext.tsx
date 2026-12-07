import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
  useMemo,
} from 'react';
import {
  RawRecord,
  CustomAccountMappings,
  BudgetRule,
  BudgetGlobalConfig,
  CreditCardSettingsMap,
  TransformedRecord,
} from '../types';
import { AppState, AppStateStatus } from 'react-native';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS } from '../config/constants';
import {
  loadCustomAccountMappings,
  saveCustomAccountMappings,
  loadExcludedAccounts,
  saveExcludedAccounts as saveExcludedAccountsService,
} from '../services/account/accountConfigService';
import {
  loadBudgetConfig,
  saveBudgetConfig as saveBudgetConfigService,
  loadBudgets,
  saveBudgets as saveBudgetsService,
} from '../services/budget/budgetService';
import {
  loadCreditCardSettings,
  saveCreditCardSettings as saveCreditCardSettingsService,
} from '../services/reconciliation/creditCardSettingsService';
import {
  loadProjectPrefs,
  saveGlobalExcludeTravel as saveGlobalExcludeTravelService,
} from '../services/project/projectPrefsService';
import {
  loadRecurringPrefs,
  setRecurringChargeStatus as setRecurringChargeStatusService,
  type RecurringManageStatus,
  type RecurringPrefs,
} from '../services/health/recurringPrefsService';
import {
  loadDataQualityPrefs,
  setDataQualityItemStatus as setDataQualityItemStatusService,
  type DataQualityPrefs,
  type DataQualityReviewStatus,
} from '../services/health/dataQualityPrefsService';
import {
  loadFinancialGoals,
  saveFinancialGoals as saveFinancialGoalsService,
} from '../services/goals/goalsPrefsService';
import {
  removeGoal as removeGoalState,
  upsertGoal as upsertGoalState,
} from '../services/goals/goalsService';
import type { FinancialGoal, FinancialGoalsState } from '../services/goals/goalsTypes';
import {
  syncSnapshotByUid,
  hasSnapshotLedgerChanges,
  type UpsertResult,
} from '../services/records/csvImportService';
import { transformRecordsForExport } from '../services/records/recordTransform';
import { createPersistenceQueue } from '../services/persistence/persistenceQueue';
import { createFileSystemRecordsRepository } from '../services/persistence/recordsRepository';
import { createSQLiteRecordsRepository } from '../services/persistence/sqliteRecordsRepository';
import { showPersistenceIssueAlert } from '../services/persistence/persistenceFeedback';
import { createRecordSynchronizer } from '../services/records/recordSyncService';
import { buildRecordIndex, type RecordIndex } from '../services/core/recordIndex';
import { applyReconciliationPatches } from '../services/core/reconciliationState';
import { parseFormattedDate } from '../utils/dateUtils';
import { FinanceUIProvider, useFinanceUI } from './FinanceUIContext';
import type { SearchFilters } from './FinanceUIContext';

export type { SearchFilters };
export { useFinanceUI };

/** 記錄本體與 CRUD — 變更時不應拖垮只訂閱設定的畫面 */
export interface FinanceRecordsContextType {
  records: RawRecord[];
  recordIndex: RecordIndex;
  /**
   * 全量轉換結果（轉帳拆成轉入／轉出）。
   * 只在帳務內容變更時重建；純對帳勾選不重算。
   */
  transformedRecords: TransformedRecord[];
  /**
   * 帳務內容世代：匯入／合併／清空／重整時遞增。
   * 財務聚合請依賴此值或 `recordIndex`，勿只依賴 `records`（對帳也會換新陣列）。
   */
  ledgerEpoch: number;
  /** 對帳勾選世代；僅對帳 UI 需要追蹤。 */
  reconciliationRevision: number;
  isLoading: boolean;
  persistenceError: string | null;
  loadRecords: (records: RawRecord[]) => void;
  /**
   * 完整歷史 CSV 快照同步：依 UID 新增／更新／刪除，永遠保留本機 isReconciled。
   * 呼叫前應已通過 parse／validate（缺 UID／重複 UID 會丟 SnapshotSyncError）。
   */
  syncSnapshot: (records: RawRecord[]) => UpsertResult;
  /** @deprecated 改用 syncSnapshot */
  mergeRecords: (records: RawRecord[], options?: { syncDelete?: boolean }) => UpsertResult;
  clearRecords: () => void;
  /**
   * 產品唯讀：僅允許對帳標記寫入（isReconciled）。
   * 帳務欄位修正請回 AndroMoney 再匯入。
   */
  updateRecords: (updates: Array<{ id: string; patch: { isReconciled?: boolean } }>) => void;
  refreshRecords: () => Promise<void>;
}

/** 帳戶／預算／信用卡等設定 — 變更時不應拖垮只訂閱 records 的畫面 */
export interface FinanceSettingsContextType {
  globalExcludeTravel: boolean;
  setGlobalExcludeTravel: (value: boolean) => void;
  customMappings: CustomAccountMappings;
  saveCustomMappings: (mappings: CustomAccountMappings) => Promise<void>;
  personalAccounts: string[];
  sharedAccounts: string[];
  excludedAccounts: string[];
  saveExcludedAccounts: (exclusions: string[]) => Promise<void>;
  budgetConfig: BudgetGlobalConfig;
  saveBudgetConfig: (config: BudgetGlobalConfig) => Promise<void>;
  budgets: BudgetRule[];
  saveBudgets: (budgets: BudgetRule[]) => Promise<void>;
  creditCardSettings: CreditCardSettingsMap;
  saveCreditCardSettings: (settings: CreditCardSettingsMap) => Promise<void>;
  recurringPrefs: RecurringPrefs;
  setRecurringChargeStatus: (chargeId: string, status: RecurringManageStatus) => Promise<void>;
  dataQualityPrefs: DataQualityPrefs;
  setDataQualityItemStatus: (
    itemId: string,
    status: DataQualityReviewStatus,
    fingerprint?: string,
  ) => Promise<void>;
  financialGoals: FinancialGoalsState;
  upsertFinancialGoal: (goal: FinancialGoal) => Promise<void>;
  removeFinancialGoal: (goalId: string) => Promise<void>;
}

export type FinanceContextType = FinanceRecordsContextType & FinanceSettingsContextType;

export interface SearchMetadata {
  categories: string[];
  accounts: string[];
  projects: string[];
  minDate: Date;
  maxDate: Date;
}

const FinanceRecordsContext = createContext<FinanceRecordsContextType | undefined>(undefined);
const FinanceSettingsContext = createContext<FinanceSettingsContextType | undefined>(undefined);

/** 僅在搜尋 Modal 開啟時計算，避免 records 變動時全 App 承擔 Set/Date 掃描 */
export function buildSearchMetadata(records: RawRecord[]): SearchMetadata {
  const cats = new Set<string>();
  const accs = new Set<string>();
  const projs = new Set<string>();
  let min = new Date();
  let max = new Date(0);

  if (records.length > 0) {
    records.forEach((r) => {
      const cat = r['分類'] || r['主類別'];
      if (cat && cat !== 'SYSTEM') cats.add(cat);
      if (r['收款(轉入)']) accs.add(r['收款(轉入)']);
      if (r['付款(轉出)']) accs.add(r['付款(轉出)']);
      if (r['專案']) projs.add(r['專案']);

      const dateStr = (r['日期'] || '').toString();
      if (dateStr.length >= 8) {
        const d = parseFormattedDate(dateStr);
        if (d && !isNaN(d.getTime())) {
          if (d < min) min = d;
          if (d > max) max = d;
        }
      }
    });
  }

  if (max.getTime() === 0) max = new Date();

  return {
    categories: Array.from(cats).sort(),
    accounts: Array.from(accs).sort(),
    projects: Array.from(projs).sort(),
    minDate: min,
    maxDate: max,
  };
}

function FinanceDataProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<RawRecord[]>([]);
  const [ledgerEpoch, setLedgerEpoch] = useState(0);
  const [reconciliationRevision, setReconciliationRevision] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [globalExcludeTravel, setGlobalExcludeTravel] = useState(false);
  const [recurringPrefs, setRecurringPrefs] = useState<RecurringPrefs>({ byId: {} });
  const [dataQualityPrefs, setDataQualityPrefs] = useState<DataQualityPrefs>({ byId: {} });
  const [financialGoals, setFinancialGoals] = useState<FinancialGoalsState>({ goals: [] });
  const [customMappings, setCustomMappings] = useState<CustomAccountMappings>({});
  const [excludedAccounts, setExcludedAccounts] = useState<string[]>([]);
  const [budgetConfig, setBudgetConfig] = useState<BudgetGlobalConfig>({
    includedProjects: [],
    splitProjects: [],
    projectGroups: {},
  });
  const [budgets, setBudgets] = useState<BudgetRule[]>([]);
  const [creditCardSettings, setCreditCardSettings] = useState<CreditCardSettingsMap>({});

  const pendingSaveRef = useRef<RawRecord[] | null>(null);
  const recordsRef = useRef<RawRecord[]>([]);
  const ledgerRecordsRef = useRef<RawRecord[]>([]);
  recordsRef.current = records;

  const commitLedger = useCallback((next: RawRecord[]) => {
    ledgerRecordsRef.current = next;
    recordsRef.current = next;
    setRecords(next);
    setLedgerEpoch((epoch) => epoch + 1);
  }, []);

  const [recordsRepository] = useState(() => createSQLiteRecordsRepository({
    legacyRepository: createFileSystemRecordsRepository(),
  }));
  const [recordSynchronizer] = useState(() => createRecordSynchronizer());
  const [persistenceQueue] = useState(() => createPersistenceQueue<RawRecord[]>({
    save: async (newRecords) => {
      setPersistenceError(null);
      await recordsRepository.save(newRecords);
      await recordSynchronizer.sync(newRecords);
      if (pendingSaveRef.current === newRecords) {
        pendingSaveRef.current = null;
      }
    },
    clear: () => recordsRepository.clear(),
    onError: (error) => {
      console.error('Failed to persist finance records', error);
      showPersistenceIssueAlert('無法儲存記錄。');
      setPersistenceError('無法儲存記錄。');
    },
  }));

  useEffect(() => {
    Promise.all([
      loadCustomAccountMappings(),
      loadExcludedAccounts(),
      loadBudgetConfig(),
      loadBudgets(),
      loadCreditCardSettings(),
      loadProjectPrefs(),
      loadRecurringPrefs(),
      loadDataQualityPrefs(),
      loadFinancialGoals(),
    ]).then(([mappings, exclusions, config, rules, cards, projectPrefs, recurring, qualityPrefs, goals]) => {
      setCustomMappings(mappings);
      setExcludedAccounts(exclusions);
      setBudgetConfig(config);
      setBudgets(rules);
      setCreditCardSettings(cards);
      setGlobalExcludeTravel(projectPrefs.globalExcludeTravel);
      setRecurringPrefs(recurring);
      setDataQualityPrefs(qualityPrefs);
      setFinancialGoals(goals);
    });
  }, []);

  const saveCustomMappings = useCallback(async (newMappings: CustomAccountMappings) => {
    try {
      await saveCustomAccountMappings(newMappings);
      setCustomMappings(newMappings);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save custom account mappings', error);
      showPersistenceIssueAlert('無法儲存帳戶對應。');
      setPersistenceError('無法儲存帳戶對應。');
      throw error;
    }
  }, []);

  const saveExcludedAccounts = useCallback(async (exclusions: string[]) => {
    try {
      await saveExcludedAccountsService(exclusions);
      setExcludedAccounts(exclusions);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save excluded accounts', error);
      showPersistenceIssueAlert('無法儲存排除帳戶。');
      setPersistenceError('無法儲存排除帳戶。');
      throw error;
    }
  }, []);

  const saveBudgetConfig = useCallback(async (newConfig: BudgetGlobalConfig) => {
    try {
      await saveBudgetConfigService(newConfig);
      setBudgetConfig(newConfig);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save budget config', error);
      showPersistenceIssueAlert('無法儲存預算設定。');
      setPersistenceError('無法儲存預算設定。');
      throw error;
    }
  }, []);

  const saveBudgets = useCallback(async (newBudgets: BudgetRule[]) => {
    try {
      await saveBudgetsService(newBudgets);
      setBudgets(newBudgets);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save budgets', error);
      showPersistenceIssueAlert('無法儲存預算。');
      setPersistenceError('無法儲存預算。');
      throw error;
    }
  }, []);

  const saveCreditCardSettings = useCallback(async (newSettings: CreditCardSettingsMap) => {
    try {
      await saveCreditCardSettingsService(newSettings);
      setCreditCardSettings(newSettings);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save credit card settings', error);
      showPersistenceIssueAlert('無法儲存信用卡設定。');
      setPersistenceError('無法儲存信用卡設定。');
      throw error;
    }
  }, []);

  const setGlobalExcludeTravelStable = useCallback((value: boolean) => {
    setGlobalExcludeTravel(value);
    saveGlobalExcludeTravelService(value).catch((error) => {
      console.error('Failed to save globalExcludeTravel', error);
      showPersistenceIssueAlert('無法儲存「排除旅遊」設定。');
      setPersistenceError('無法儲存「排除旅遊」設定。');
    });
  }, []);

  const setRecurringChargeStatus = useCallback(async (chargeId: string, status: RecurringManageStatus) => {
    try {
      const next = await setRecurringChargeStatusService(chargeId, status);
      setRecurringPrefs(next);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save recurring charge status', error);
      showPersistenceIssueAlert('無法儲存固定支出狀態。');
      setPersistenceError('無法儲存固定支出狀態。');
      throw error;
    }
  }, []);

  const setDataQualityItemStatus = useCallback(async (
    itemId: string,
    status: DataQualityReviewStatus,
    fingerprint?: string,
  ) => {
    try {
      const next = await setDataQualityItemStatusService(itemId, status, fingerprint);
      setDataQualityPrefs(next);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save data quality status', error);
      showPersistenceIssueAlert('無法儲存資料品質複核狀態。');
      setPersistenceError('無法儲存資料品質複核狀態。');
      throw error;
    }
  }, []);

  const upsertFinancialGoal = useCallback(async (goal: FinancialGoal) => {
    try {
      const next = upsertGoalState(financialGoals, {
        ...goal,
        updatedAt: new Date().toISOString(),
      });
      await saveFinancialGoalsService(next);
      setFinancialGoals(next);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to save financial goal', error);
      showPersistenceIssueAlert('無法儲存財務目標。');
      setPersistenceError('無法儲存財務目標。');
      throw error;
    }
  }, [financialGoals]);

  const removeFinancialGoal = useCallback(async (goalId: string) => {
    try {
      const next = removeGoalState(financialGoals, goalId);
      await saveFinancialGoalsService(next);
      setFinancialGoals(next);
      setPersistenceError(null);
    } catch (error) {
      console.error('Failed to remove financial goal', error);
      showPersistenceIssueAlert('無法刪除財務目標。');
      setPersistenceError('無法刪除財務目標。');
      throw error;
    }
  }, [financialGoals]);

  const personalAccounts = useMemo(() => {
    const base = PERSONAL_ACCOUNTS.filter((acc) => {
      const mapping = customMappings[acc];
      return !mapping || mapping.type !== 'shared';
    });
    Object.entries(customMappings).forEach(([acc, config]) => {
      if (config.type === 'personal' && !base.includes(acc)) {
        base.push(acc);
      }
    });
    return base;
  }, [customMappings]);

  const sharedAccounts = useMemo(() => {
    const base = SHARED_ACCOUNTS.filter((acc) => {
      const mapping = customMappings[acc];
      return !mapping || mapping.type !== 'personal';
    });
    Object.entries(customMappings).forEach(([acc, config]) => {
      if (config.type === 'shared' && !base.includes(acc)) {
        base.push(acc);
      }
    });
    return base;
  }, [customMappings]);

  // 對帳不bump ledgerEpoch → 資產／投資／月支衍生不重算。
  const transformedRecords = useMemo(
    () => transformRecordsForExport(ledgerRecordsRef.current),
    [ledgerEpoch],
  );
  const recordIndex = useMemo(
    () => buildRecordIndex(ledgerRecordsRef.current),
    [ledgerEpoch],
  );

  const enqueueSave = useCallback((recordsToSave: RawRecord[], immediate = false) => {
    pendingSaveRef.current = recordsToSave;
    persistenceQueue.enqueue(recordsToSave, immediate);
  }, []);

  const refreshRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const storedRecords = await recordsRepository.load();
      const withIds = storedRecords.map((r) => ({
        ...r,
        id: r.id || Math.random().toString(36).substring(2, 11) + Date.now().toString(36),
      }));
      commitLedger(withIds);
      recordSynchronizer.sync(withIds).catch((error: unknown) => {
        console.error('Failed to synchronize notifications', error);
      });
    } catch (error) {
      console.error('Failed to restore records from file storage', error);
      showPersistenceIssueAlert('無法讀取記錄檔案。');
      setPersistenceError('無法讀取記錄檔案。');
    } finally {
      setIsLoading(false);
    }
  }, [commitLedger]);

  useEffect(() => {
    refreshRecords();
  }, [refreshRecords]);

  const appState = useRef(AppState.currentState);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && nextState === 'active') {
        recordSynchronizer.sync(recordsRef.current);
      }
      if (nextState.match(/inactive|background/) && pendingSaveRef.current) {
        enqueueSave(pendingSaveRef.current, true);
      }
      appState.current = nextState;
    });
    return () => subscription.remove();
  }, [enqueueSave]);

  useEffect(
    () => () => {
      if (pendingSaveRef.current) {
        enqueueSave(pendingSaveRef.current, true);
      }
      persistenceQueue.dispose();
    },
    [enqueueSave],
  );

  const loadRecords = useCallback(
    (newRecords: RawRecord[]) => {
      const withIds = newRecords.map((r) => ({
        ...r,
        id: r.id || Math.random().toString(36).substr(2, 9) + Date.now().toString(36),
      }));
      commitLedger(withIds);
      enqueueSave(withIds, true);
    },
    [commitLedger, enqueueSave],
  );

  const syncSnapshot = useCallback(
    (incoming: RawRecord[]): UpsertResult => {
      // 計算與 enqueue 不進 setState updater，避免 Strict Mode 雙呼叫造成重複寫入。
      const result = syncSnapshotByUid(recordsRef.current, incoming);
      // 相同快照：不 bump ledgerEpoch、不整表重寫 SQLite
      if (!hasSnapshotLedgerChanges(result)) {
        return result;
      }
      commitLedger(result.records);
      enqueueSave(result.records, true);
      return result;
    },
    [commitLedger, enqueueSave],
  );

  const mergeRecords = useCallback(
    (incoming: RawRecord[], _options?: { syncDelete?: boolean }): UpsertResult =>
      syncSnapshot(incoming),
    [syncSnapshot],
  );

  const clearRecords = useCallback(() => {
    commitLedger([]);
    pendingSaveRef.current = null;
    persistenceQueue.clear();
  }, [commitLedger]);

  const updateRecords = useCallback(
    (updates: Array<{ id: string; patch: { isReconciled?: boolean } }>) => {
      if (!updates.length) return;
      const { records: next, changed, applied } = applyReconciliationPatches(
        recordsRef.current,
        updates,
      );
      if (!changed) return;

      // 只更新 records／對帳世代；不 bump ledgerEpoch，避免重建 index／資產聚合。
      recordsRef.current = next;
      setRecords(next);
      setReconciliationRevision((revision) => revision + 1);

      const writes = applied.map((item) => ({
        id: item.id,
        isReconciled: item.patch.isReconciled,
      }));

      // 若已有待寫全量 snapshot，併入最新 records，避免之後全量寫覆蓋對帳。
      if (persistenceQueue.hasPending() || !recordsRepository.patchReconciled) {
        enqueueSave(next, false);
        return;
      }

      persistenceQueue.runExclusive(async () => {
        try {
          await recordsRepository.patchReconciled!(writes);
        } catch (error) {
          console.error('Failed to patch reconciliation flags', error);
          showPersistenceIssueAlert('無法儲存對帳狀態。');
          setPersistenceError('無法儲存對帳狀態。');
          throw error;
        }
      });
    },
    [enqueueSave, persistenceQueue, recordsRepository],
  );

  const recordsValue = useMemo<FinanceRecordsContextType>(
    () => ({
      records,
      recordIndex,
      transformedRecords,
      ledgerEpoch,
      reconciliationRevision,
      isLoading,
      persistenceError,
      loadRecords,
      syncSnapshot,
      mergeRecords,
      clearRecords,
      updateRecords,
      refreshRecords,
    }),
    [
      records,
      recordIndex,
      transformedRecords,
      ledgerEpoch,
      reconciliationRevision,
      isLoading,
      persistenceError,
      loadRecords,
      syncSnapshot,
      mergeRecords,
      clearRecords,
      updateRecords,
      refreshRecords,
    ],
  );

  const settingsValue = useMemo<FinanceSettingsContextType>(
    () => ({
      globalExcludeTravel,
      setGlobalExcludeTravel: setGlobalExcludeTravelStable,
      customMappings,
      saveCustomMappings,
      personalAccounts,
      sharedAccounts,
      excludedAccounts,
      saveExcludedAccounts,
      budgetConfig,
      saveBudgetConfig,
      budgets,
      saveBudgets,
      creditCardSettings,
      saveCreditCardSettings,
      recurringPrefs,
      setRecurringChargeStatus,
      dataQualityPrefs,
      setDataQualityItemStatus,
      financialGoals,
      upsertFinancialGoal,
      removeFinancialGoal,
    }),
    [
      globalExcludeTravel,
      setGlobalExcludeTravelStable,
      customMappings,
      saveCustomMappings,
      personalAccounts,
      sharedAccounts,
      excludedAccounts,
      saveExcludedAccounts,
      budgetConfig,
      saveBudgetConfig,
      budgets,
      saveBudgets,
      creditCardSettings,
      saveCreditCardSettings,
      recurringPrefs,
      setRecurringChargeStatus,
      dataQualityPrefs,
      setDataQualityItemStatus,
      financialGoals,
      upsertFinancialGoal,
      removeFinancialGoal,
    ],
  );

  return (
    <FinanceSettingsContext.Provider value={settingsValue}>
      <FinanceRecordsContext.Provider value={recordsValue}>{children}</FinanceRecordsContext.Provider>
    </FinanceSettingsContext.Provider>
  );
}

export const FinanceProvider = ({ children }: { children: ReactNode }) => (
  <FinanceUIProvider>
    <FinanceDataProvider>{children}</FinanceDataProvider>
  </FinanceUIProvider>
);

/** 只訂閱 records／轉換／CRUD（設定變更不會重渲染） */
export const useFinanceRecords = () => {
  const context = useContext(FinanceRecordsContext);
  if (!context) {
    throw new Error('useFinanceRecords must be used within a FinanceProvider');
  }
  return context;
};

/** 只訂閱帳戶／預算／信用卡設定（records 變更不會重渲染） */
export const useFinanceSettings = () => {
  const context = useContext(FinanceSettingsContext);
  if (!context) {
    throw new Error('useFinanceSettings must be used within a FinanceProvider');
  }
  return context;
};

/**
 * 同時訂閱 records + 設定。能拆則優先用 useFinanceRecords / useFinanceSettings，
 * 減少無關 state 變更造成的重渲染。
 */
export const useFinance = (): FinanceContextType => {
  const records = useFinanceRecords();
  const settings = useFinanceSettings();
  return useMemo(() => ({ ...records, ...settings }), [records, settings]);
};
