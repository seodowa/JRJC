import { fetchAdminBookings, fetchBookingStatuses } from '@/lib/supabase/queries/admin/fetchBookings';
import BookingsPageClient from '@/components/admin/bookings/BookingsPageClient';
import { Suspense } from 'react';
import LoadingSpinner from '@/components/admin/LoadingSpinner';
import { RealtimeBookingsRefresher } from '@/components/admin/bookings/RealtimeBookingsRefresher';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

const ManageBookingsPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const resolvedSearchParams = await searchParams;
  const view = typeof resolvedSearchParams?.view === 'string' ? resolvedSearchParams.view : 'default';
  const query = typeof resolvedSearchParams?.query === 'string' ? resolvedSearchParams.query : '';
  const status = typeof resolvedSearchParams?.status === 'string' ? resolvedSearchParams.status : 'All';
  const rawPage = typeof resolvedSearchParams?.page === 'string' ? Number(resolvedSearchParams.page) : 1;
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;

  const [bookingsResult, bookingStatuses] = await Promise.all([
    fetchAdminBookings({ query, view, status, page, pageSize: PAGE_SIZE }),
    fetchBookingStatuses(),
  ]);

  return (
    <Suspense fallback={<div className="flex justify-center items-center h-full w-full"><LoadingSpinner /></div>}>
      <RealtimeBookingsRefresher />
      <BookingsPageClient
        bookings={bookingsResult.bookings}
        totalCount={bookingsResult.totalCount}
        page={bookingsResult.page}
        pageSize={bookingsResult.pageSize}
        activeStatus={status}
        view={view}
        bookingStatuses={bookingStatuses}
      />
    </Suspense>
  );
};

export default ManageBookingsPage;
