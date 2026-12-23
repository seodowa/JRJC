'use server'

import { createPublicClient } from "@/utils/supabase/public";
import { revalidatePath } from "next/cache";

export const incrementReviewHelpful = async (reviewId: number): Promise<number | null> => {
  if (!Number.isInteger(reviewId) || reviewId <= 0) {
    return null;
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("increment_review_helpful", {
    p_review_id: reviewId,
  });

  if (error) {
    console.error("Error incrementing helpful count:", error);
    return null;
  }

  revalidatePath("/");
  revalidatePath("/reviews");

  if (data === null || data === undefined) {
    return null;
  }

  const parsed = typeof data === "number" ? data : Number(data);
  return Number.isFinite(parsed) ? parsed : null;
};