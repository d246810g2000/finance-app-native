/** 帳戶明細 Stack 路徑（與旅遊明細同模式）。 */
export function accountDetailPath(accountName: string): string {
  return `/account/${encodeURIComponent(accountName)}`;
}
