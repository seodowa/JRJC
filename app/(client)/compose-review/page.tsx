import { fetchCarOptions } from '@/lib/supabase/queries/client/fetchCars';
import ComposeReviewClient from './ComposeReviewClient';

export default async function ComposeReviewPage() {
  const cars = await fetchCarOptions();
  return <ComposeReviewClient cars={cars} />;
}
