import type { TransformedRecord } from './records';

export interface ExpenseSpike {
  category: string;
  currentSpent: number;
  avgSpent: number;
  ratio: number;
  difference: number;
  status: 'yellow' | 'red' | 'new';
  topTransactions: TransformedRecord[];
}
