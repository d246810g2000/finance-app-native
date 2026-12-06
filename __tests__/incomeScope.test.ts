import {
  INCOME_RULES,
  classifyIncome,
  incomeRule,
  isReimbursementCategory,
  isSharedAccount,
  splitFactor,
} from '../services/ledger/incomeScope';

describe('incomeScope', () => {
  it('maps AndroMoney categories to income kinds', () => {
    expect(classifyIncome('一般收入', '公司薪資')).toBe('salary');
    expect(classifyIncome('一般收入', '獎金與分紅')).toBe('bonus');
    expect(classifyIncome('一般收入', '兼差')).toBe('side');
    expect(classifyIncome('一般收入', '打工')).toBe('side');
    expect(classifyIncome('一般收入', '紅包')).toBe('gift');
    expect(classifyIncome('一般收入', '零用錢')).toBe('gift');
    expect(classifyIncome('一般收入', '初始設定')).toBe('openingBalance');
    expect(classifyIncome('投資收入', '股票')).toBe('realizedGain');
    expect(classifyIncome('投資收入', '公司配股')).toBe('stockGrant');
    expect(classifyIncome('投資收入', '股息')).toBe('dividend');
    expect(classifyIncome('投資收入', '利息')).toBe('interest');
    expect(classifyIncome('投資收入', '回饋')).toBe('rebate');
    expect(classifyIncome('小伊轉帳', '轉帳')).toBe('householdTransfer');
    expect(classifyIncome('代付', '代付')).toBe('reimbursement');
    expect(classifyIncome('轉帳', '轉帳')).toBe('transfer');
    expect(classifyIncome('保險理賠', '保險理賠')).toBe('insuranceClaim');
    expect(classifyIncome('神秘分類', '神秘子分類')).toBe('other');
  });

  it('excludes reimbursements, opening balances and transfers from income', () => {
    expect(incomeRule('代付', '代付').countsAsIncome).toBe(false);
    expect(incomeRule('一般收入', '初始設定').countsAsIncome).toBe(false);
    expect(incomeRule('轉帳', '轉帳').countsAsIncome).toBe(false);
    expect(incomeRule('小伊轉帳', '轉帳').countsAsIncome).toBe(true);
    expect(incomeRule('保險理賠', '保險理賠').countsAsIncome).toBe(true);
  });

  it('marks one-off income as non-recurring', () => {
    expect(incomeRule('一般收入', '公司薪資').recurring).toBe(true);
    expect(incomeRule('投資收入', '股息').recurring).toBe(true);
    expect(incomeRule('一般收入', '獎金與分紅').recurring).toBe(false);
    expect(incomeRule('一般收入', '紅包').recurring).toBe(false);
    expect(incomeRule('保險理賠', '保險理賠').recurring).toBe(false);
    expect(incomeRule('投資收入', '股票').recurring).toBe(false);
  });

  it('does not treat stock grants as cash inflow', () => {
    expect(incomeRule('投資收入', '公司配股').cashIn).toBe(false);
    expect(incomeRule('投資收入', '股息').cashIn).toBe(true);
  });

  it('flags 代付 in both category shapes', () => {
    expect(isReimbursementCategory('代付', '代付')).toBe(true);
    expect(isReimbursementCategory('其他', '代付')).toBe(true);
    expect(isReimbursementCategory('餐飲', '晚餐')).toBe(false);
  });

  it('halves split projects for both income and expense', () => {
    const split = ['共同開銷', '住家支出'];
    expect(splitFactor('共同開銷', split)).toBe(0.5);
    expect(splitFactor('住家支出', split)).toBe(0.5);
    expect(splitFactor('正常開銷', split)).toBe(1);
    expect(splitFactor('', split)).toBe(1);
  });

  it('halves investment income when the money lands in a shared account', () => {
    expect(isSharedAccount('共享股票帳戶')).toBe(true);
    expect(isSharedAccount('共享樂天帳戶')).toBe(true);
    expect(isSharedAccount('股票')).toBe(false);
    expect(splitFactor('投資股票', [], '共享股票帳戶')).toBe(0.5);
    expect(splitFactor('投資股票', [], '共享樂天帳戶')).toBe(0.5);
    expect(splitFactor('投資股票', [], '股票')).toBe(1);
    expect(splitFactor('投資股票', [], 'Line bank')).toBe(1);
    expect(splitFactor('投資股票', [], '')).toBe(1);
  });

  it('keeps the policy table complete', () => {
    expect(Object.keys(INCOME_RULES)).toHaveLength(15);
    expect(INCOME_RULES.stockGrant.cashIn).toBe(false);
    expect(INCOME_RULES.reimbursement.countsAsIncome).toBe(false);
  });
});
