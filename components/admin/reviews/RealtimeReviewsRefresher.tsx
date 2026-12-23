'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';

const REFRESH_DEBOUNCE_MS = 500;

export const RealtimeReviewsRefresher = () => {
  const router = useRouter();
  const supabase = createClient();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const scheduleRefresh = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        router.refresh();
      }, REFRESH_DEBOUNCE_MS);
    };

    const channel = supabase
      .channel('reviews-page-refresh')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'Reviews' }, scheduleRefresh)
      // Reviews page also fetches and displays car information, so listen to Car_Models too
      .on('postgres_changes', { event: '*', schema: 'public', table: 'Car_Models' }, scheduleRefresh)
      .subscribe();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      supabase.removeChannel(channel).then(() => {});
    };
  }, [supabase, router]);

  return null;
};
