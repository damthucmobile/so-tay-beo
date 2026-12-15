'use client';

import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, ActivityTrackerProvider } from '@/core/firebase';
import { GlobalTeachingReminderScheduler } from '@/features/teaching-schedule';
import { GlobalHealthReminderScheduler } from '@/features/health/components/GlobalHealthReminderScheduler';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5, // 5 phút
            gcTime: 1000 * 60 * 30, // 30 phút
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ActivityTrackerProvider>
          <GlobalTeachingReminderScheduler />
          <GlobalHealthReminderScheduler />
          {children}
        </ActivityTrackerProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
