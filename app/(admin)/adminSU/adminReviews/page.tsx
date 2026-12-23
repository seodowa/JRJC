import { fetchAllReviews } from '@/lib/supabase/queries/admin/fetchReviews';
import ReviewsPageClient from '@/components/admin/reviews/ReviewsPageClient';
import { Suspense } from 'react';
import LoadingSpinner from '@/components/admin/LoadingSpinner';
import { fetchCars } from '@/lib/supabase/queries/admin/fetchCars';
import { RealtimeReviewsRefresher } from '@/components/admin/reviews/RealtimeReviewsRefresher';

export const dynamic = 'force-dynamic';

const AdminReviewsPage = async () => {
  const [reviews, cars] = await Promise.all([
    fetchAllReviews(),
    fetchCars(),
  ]);

  return (
    <Suspense fallback={<div className="flex justify-center items-center h-full w-full"><LoadingSpinner /></div>}>
      <RealtimeReviewsRefresher />
      <ReviewsPageClient reviews={reviews} cars={cars} />
    </Suspense>
  );
};

export default AdminReviewsPage;