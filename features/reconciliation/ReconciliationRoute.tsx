import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ReconciliationModal from './components/ReconciliationModal';

/** 對帳 Stack 路由：全頁呈現。 */
export default function ReconciliationRoute() {
  const { card } = useLocalSearchParams<{ card: string }>();
  const router = useRouter();
  const raw = Array.isArray(card) ? card[0] : card;
  const cardName = raw ? decodeURIComponent(raw) : '';

  if (!cardName) {
    router.back();
    return null;
  }

  return (
    <ReconciliationModal
      visible
      presentation="page"
      cardName={cardName}
      onClose={() => router.back()}
    />
  );
}
