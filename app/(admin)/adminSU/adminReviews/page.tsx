import { fetchAdminReviewsPage } from '@/lib/supabase/queries/admin/fetchReviews';
import ReviewsPageClient from '@/components/admin/reviews/ReviewsPageClient';
import { Suspense } from 'react';
import LoadingSpinner from '@/components/admin/LoadingSpinner';
import { fetchCars } from '@/lib/supabase/queries/admin/fetchCars';
import { RealtimeReviewsRefresher } from '@/components/admin/reviews/RealtimeReviewsRefresher';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

const AdminReviewsPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) => {
  const resolved = await searchParams;
  const rawPage = typeof resolved?.page === 'string' ? Number(resolved.page) : 1;
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;

  const ratingStr = typeof resolved?.rating === 'string' ? resolved.rating : '';
  const carStr = typeof resolved?.car === 'string' ? resolved.car : '';
  const dateStr = typeof resolved?.date === 'string' ? resolved.date : '';

  const rating = ratingStr ? Number(ratingStr) : undefined;
  const carId = carStr ? Number(carStr) : undefined;

  const [reviewsResult, cars] = await Promise.all([
    fetchAdminReviewsPage({
      page,
      pageSize: PAGE_SIZE,
      rating: rating && Number.isFinite(rating) ? rating : undefined,
      carId: carId && Number.isFinite(carId) ? carId : undefined,
      date: dateStr || undefined,
    }),
    fetchCars(),
  ]);

  return (
    <Suspense fallback={<div className="flex justify-center items-center h-full w-full"><LoadingSpinner /></div>}>
      <RealtimeReviewsRefresher />
      <ReviewsPageClient
        reviews={reviewsResult.reviews}
        totalCount={reviewsResult.totalCount}
        page={reviewsResult.page}
        pageSize={reviewsResult.pageSize}
        initialFilters={{ rating: ratingStr, car: carStr, date: dateStr }}
        cars={cars}
      />
    </Suspense>
  );
};

export default AdminReviewsPage;
