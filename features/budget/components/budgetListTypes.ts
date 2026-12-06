import { BudgetStatus } from '../../../types';

export type DailyRow =
    | { kind: 'status'; status: BudgetStatus }
    | { kind: 'other'; amount: number };