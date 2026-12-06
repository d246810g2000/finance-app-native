import React, { useState, useMemo, useCallback, useEffect, useLayoutEffect } from 'react';
import { useIsFocused } from 'expo-router/react-navigation';
import { View, StyleSheet, RefreshControl, Alert } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from 'expo-router/react-navigation';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useFinanceUI } from '../../context/FinanceUIContext';
import { calculateBudgetStatus } from '../../services/budget/budgetService';
import { BudgetRule } from '../../types';
import { AppColors } from '../../theme';
import { formatNumber } from '../../utils/format';
import { useAppTheme } from '../../context/ThemeContext';
import { BudgetProgressCard, OtherExpensesCard } from './components/BudgetProgressCard';
import BudgetSettingModal from './components/BudgetSettingModal';
import { DetailModalHost } from '../detail';
import { detectExpenseSpikes } from '../../services/ledger/expenseSpikeService';
import { expensesInMonth, presentCountedExpense } from '../../services/ledger/monthExpenseLedger';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useSortKey } from '../../hooks/useSortKey';
import { useMonthNavigator } from '../../hooks/useMonthNavigator';
import { useRefreshableRecords } from '../../hooks/useRefreshableRecords';
import { useDetailModal } from '../../hooks/useDetailModal';
import MonthPickerModal from '../../components/layout/MonthPickerModal';
import { MonthPageHeader } from '../../components/layout/PageDateHeader';
import BudgetListHeader from './components/BudgetListHeader';
import BudgetListFooter from './components/BudgetListFooter';
import BudgetHeaderAddButton from './components/BudgetHeaderAddButton';
import { DailyRow } from './components/budgetListTypes';
import { BudgetSortKey, sortBudgetStatuses } from './components/budgetSort';

export default function BudgetScreen() {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { records, recordIndex } = useFinanceRecords();
    const {
        budgets,
        saveBudgets,
        budgetConfig: config,
        customMappings,
    } = useFinanceSettings();
    const navigation = useNavigation();
    const isFocused = useIsFocused();
    const { pageAction, clearPageAction } = useFinanceUI();

    const {
        targetMonth,
        monthLabel,
        showMonthPicker,
        goPrev,
        goNext,
        openMonthPicker,
        closeMonthPicker,
        selectMonth,
    } = useMonthNavigator();

    const [isModalOpen, setIsModalOpen] = useState(false);

    const { sortKey, activeKey, direction, handleSortChange } = useSortKey<BudgetSortKey>('pct_desc');

    const [editingId, setEditingId] = useState<string | null>(null);
    const [formCategory, setFormCategory] = useState('');
    const [formLimit, setFormLimit] = useState('');

    const { refreshing, onRefresh } = useRefreshableRecords();

    const budgetCalc = useFocusedMemo(
        isFocused,
        () => calculateBudgetStatus(records, budgets, targetMonth, config),
        [records, budgets, targetMonth, config],
    );

    const sortedDailyStatuses = useMemo(
        () => sortBudgetStatuses(budgetCalc.dailyStatuses, sortKey),
        [budgetCalc.dailyStatuses, sortKey],
    );

    const dailyRows = useMemo(() => {
        const rows: DailyRow[] = sortedDailyStatuses.map(status => ({ kind: 'status', status }));
        if (budgetCalc.dailyUnbudgetedSpent > 0) {
            rows.push({ kind: 'other', amount: budgetCalc.dailyUnbudgetedSpent });
        }
        return rows;
    }, [sortedDailyStatuses, budgetCalc.dailyUnbudgetedSpent]);

    const totalBudget = budgetCalc.totalDailyBudget;
    const disposableDailyBudget = totalBudget - budgetCalc.totalFixedSpent;
    const dailyRemaining = disposableDailyBudget - budgetCalc.totalDailySpent;
    const fixedColor = colors.textSecondary;
    const dailyColor = colors.primary;

    const spikes = useMemo(() => {
        if (records.length === 0) return [];
        const start = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
        const end = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);

        const projectFilter = config.includedProjects && config.includedProjects.length > 0
            ? config.includedProjects
            : null;

        return detectExpenseSpikes(
            records,
            start,
            end,
            null,
            customMappings || {},
            projectFilter,
            config.splitProjects,
            recordIndex,
        );
    }, [records, recordIndex, targetMonth, config, customMappings]);

    const computeUniqueCategories = useCallback(() => {
        const cats = new Set<string>();
        records.forEach(r => {
            if (r['付款(轉出)'] && !r['收款(轉入)'] && r['分類'] && r['分類'] !== 'SYSTEM' && r['分類'] !== '代付') {
                cats.add(r['分類']);
            }
        });
        return Array.from(cats).sort();
    }, [records]);

    const uniqueCategories = useMemo(
        () => (isModalOpen ? computeUniqueCategories() : []),
        [isModalOpen, computeUniqueCategories]
    );

    const openModal = useCallback((rule?: BudgetRule) => {
        if (rule) {
            setEditingId(rule.id);
            setFormCategory(rule.category);
            setFormLimit(rule.monthlyLimit.toString());
        } else {
            setEditingId(null);
            setFormCategory(computeUniqueCategories()[0] || '');
            setFormLimit('');
        }
        setIsModalOpen(true);
    }, [computeUniqueCategories]);

    const handleSaveBudget = async (category: string, limit: number, isEdit: boolean) => {
        let updated: BudgetRule[] = [];
        if (isEdit && editingId) {
            updated = budgets.map(b => b.id === editingId ? { ...b, category, monthlyLimit: limit } : b);
        } else {
            if (budgets.some(b => b.category === category)) {
                Alert.alert('提示', '此類別已設定預算，請使用編輯功能。');
                return;
            }
            updated = [...budgets, {
                id: Date.now().toString(),
                category,
                monthlyLimit: limit
            }];
        }
        try {
            await saveBudgets(updated);
            setIsModalOpen(false);
        } catch {
            // FinanceContext 已 Alert；保留 Modal 讓使用者可重試
        }
    };

    const handleDeleteBudget = useCallback((id: string) => {
        Alert.alert('刪除預算', '確定要刪除此預算設定嗎？', [
            { text: '取消', style: 'cancel' },
            { text: '刪除', style: 'destructive', onPress: async () => {
                const updated = budgets.filter(b => b.id !== id);
                try {
                    await saveBudgets(updated);
                } catch {
                    // FinanceContext 已 Alert
                }
            }}
        ]);
    }, [budgets, saveBudgets]);

    const { detailModal, openDetailModal, closeDetailModal } = useDetailModal();

    const handleCardClick = useCallback((categoryName: string, isOther: boolean = false) => {
        const budgetedCats = new Set(budgets.map(b => b.category));
        const matched = expensesInMonth(records, targetMonth, config).filter((expense) => {
            if (!expense.inBudget || expense.group !== 'daily') return false;
            if (isOther) return !budgetedCats.has(expense.category);
            return expense.category === categoryName;
        });
        const transformedData = matched.map(presentCountedExpense);
        const total = Math.round(matched.reduce((sum, expense) => sum + expense.amount, 0));
        openDetailModal(
            `${isOther ? '其他 (未歸類)' : categoryName} 支出明細`,
            transformedData,
            `${transformedData.length} 筆 · $${formatNumber(total)}`,
        );
    }, [budgets, records, targetMonth, config, openDetailModal]);

    const handleFixedProjectClick = useCallback((projectName: string) => {
        const matched = expensesInMonth(records, targetMonth, config)
            .filter((expense) => expense.inBudget && expense.project === projectName);
        const transformedData = matched.map(presentCountedExpense);
        const total = Math.round(matched.reduce((sum, expense) => sum + expense.amount, 0));
        openDetailModal(
            `${projectName} 固定支出明細`,
            transformedData,
            `${transformedData.length} 筆 · $${formatNumber(total)}`,
        );
    }, [records, targetMonth, config, openDetailModal]);

    const handleSpikePress = useCallback((category: string, topTransactions: Parameters<typeof openDetailModal>[1]) => {
        openDetailModal(`${category} 異常消費明細 (Top 5)`, topTransactions);
    }, [openDetailModal]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => <BudgetHeaderAddButton onPress={() => openModal()} />,
        });
    }, [navigation, openModal]);

    useEffect(() => {
        if (!isFocused || pageAction?.kind !== 'add-budget') return;
        openModal();
        clearPageAction();
    }, [isFocused, pageAction, openModal, clearPageAction]);

    const showEmptyState =
        budgetCalc.dailyStatuses.length === 0 &&
        budgetCalc.fixedProjectStatuses.length === 0 &&
        budgetCalc.dailyUnbudgetedSpent === 0;

    const listHeader = useMemo(() => (
        <BudgetListHeader
            totalBudget={totalBudget}
            totalFixedSpent={budgetCalc.totalFixedSpent}
            totalDailySpent={budgetCalc.totalDailySpent}
            disposableDailyBudget={disposableDailyBudget}
            dailyRemaining={dailyRemaining}
            fixedColor={fixedColor}
            dailyColor={dailyColor}
            fixedProjectStatuses={budgetCalc.fixedProjectStatuses}
            onFixedProjectPress={handleFixedProjectClick}
            activeKey={activeKey}
            sortDirection={direction}
            onSortChange={handleSortChange}
        />
    ), [
        totalBudget,
        budgetCalc.totalFixedSpent,
        budgetCalc.totalDailySpent,
        budgetCalc.fixedProjectStatuses,
        disposableDailyBudget,
        dailyRemaining,
        fixedColor,
        dailyColor,
        handleFixedProjectClick,
        activeKey,
        direction,
        handleSortChange,
    ]);

    const listFooter = useMemo(() => (
        <BudgetListFooter
            showEmptyState={showEmptyState}
            spikes={spikes}
            onSpikePress={handleSpikePress}
        />
    ), [showEmptyState, spikes, handleSpikePress]);

    const handleBudgetCardClick = useCallback(
        (rule: BudgetRule) => handleCardClick(rule.category),
        [handleCardClick],
    );
    const handleOtherCardClick = useCallback(
        () => handleCardClick('OTHER', true),
        [handleCardClick],
    );

    const renderItem = useCallback(({ item }: { item: DailyRow }) => {
        if (item.kind === 'status') {
            return (
                <BudgetProgressCard
                    status={item.status}
                    onEdit={openModal}
                    onDelete={handleDeleteBudget}
                    onClick={handleBudgetCardClick}
                />
            );
        }
        return (
            <OtherExpensesCard
                amount={item.amount}
                onClick={handleOtherCardClick}
            />
        );
    }, [handleBudgetCardClick, handleDeleteBudget, handleOtherCardClick, openModal]);

    const keyExtractor = useCallback((item: DailyRow) => {
        if (item.kind === 'status') return item.status.rule.id;
        return 'other-expenses';
    }, []);

    const getItemType = useCallback((row: DailyRow) => row.kind, []);

    const refreshControl = useMemo(
        () => <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />,
        [refreshing, onRefresh],
    );

    return (
        <View style={styles.container}>
            <MonthPageHeader
                dateLabel={monthLabel}
                subLabel={`總預算 $${formatNumber(totalBudget)}`}
                onPrev={goPrev}
                onNext={goNext}
                onCenterPress={openMonthPicker}
            />

            <FlashList
                data={dailyRows}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                getItemType={getItemType}
                ListHeaderComponent={listHeader}
                ListFooterComponent={listFooter}
                style={styles.list}
                contentContainerStyle={styles.scrollContent}
                refreshControl={refreshControl}
                drawDistance={320}
            />

            {isModalOpen ? (
                <BudgetSettingModal
                    visible
                    onClose={() => setIsModalOpen(false)}
                    onSave={handleSaveBudget}
                    editingId={editingId}
                    initialCategory={formCategory}
                    initialLimit={formLimit}
                    uniqueCategories={uniqueCategories}
                    allRawRecords={records}
                />
            ) : null}

            {showMonthPicker ? (
                <MonthPickerModal
                    visible
                    selected={targetMonth}
                    onClose={closeMonthPicker}
                    onSelect={selectMonth}
                />
            ) : null}

            <DetailModalHost modal={detailModal} onClose={closeDetailModal} />
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surface },
    list: { flex: 1 },
    scrollContent: { paddingVertical: 12, paddingHorizontal: 16, paddingBottom: 40, gap: 4 },
});