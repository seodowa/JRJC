import { fetchAllReviews } from "@/lib/supabase/queries/client/fetchReviews";
import ReviewsClient from "./ReviewsClient";

export default async function ReviewsPage() {
  const reviews = await fetchAllReviews();
  return <ReviewsClient initialReviews={reviews} />;
}
