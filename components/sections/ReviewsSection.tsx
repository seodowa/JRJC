import { fetchTopFiveReviews } from "@/lib/supabase/queries/client/fetchReviews";
import ReviewsSectionClient from "./ReviewsSectionClient";

export default async function ReviewsSection() {
  const reviews = await fetchTopFiveReviews();
  return <ReviewsSectionClient initialReviews={reviews} />;
}
