import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AccountDetailModal from './AccountDetailModal';

/** 帳戶明細 Stack 路由：全頁呈現（非 bottom sheet）。 */
export default function AccountDetailRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const router = useRouter();
  const raw = Array.isArray(name) ? name[0] : name;
  const accountName = raw ? decodeURIComponent(raw) : '';

  if (!accountName) {
    router.back();
    return null;
  }

  return (
    <AccountDetailModal
      visible
      presentation="page"
      accountName={accountName}
      onClose={() => router.back()}
      onOpenInvestment={(account) => {
        router.replace({ pathname: '/investment', params: { account } });
      }}
    />
  );
}
