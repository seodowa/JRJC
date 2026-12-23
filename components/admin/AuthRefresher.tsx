'use client';

import { useEffect } from 'react';
import { createClient } from '@/utils/supabase/client';

interface AuthRefresherProps {
  userId: number | undefined;
}

const AuthRefresher = ({ userId }: AuthRefresherProps) => {
  useEffect(() => {
    if (!userId) {
      return;
    }

    const supabase = createClient();

    const channel = supabase
      .channel(`account-changes-for-user-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'Accounts',
          filter: `ID=eq.${userId}`,
        },
        (payload) => {
          console.log('Detected a change in your account details. Refreshing session.', payload);
          window.location.reload();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return null;
};

export default AuthRefresher;
