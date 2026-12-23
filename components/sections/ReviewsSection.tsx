"use client";

import { TOP_FIVE_REVIEWS } from "@/lib/data/reviews";
import Carousel from "../Carousel";
import Modal from "../Modal";
import { useEffect, useMemo, useState } from "react";
import { Review } from "@/types";
import ReviewCardPreview from "../ReviewCardPreview";
import ReviewCardFull from "../ReviewCardFull";
import SectionHeader from "../ui/SectionHeader";
import { LoadingSpinner } from "../LoadingSpinner";
import { updateHelpfulCount } from "@/lib/supabase/mutations/updateReview";

export default function ReviewsSection() {
  const [reviews, setReviews] = useState<Review[]>(TOP_FIVE_REVIEWS);
  const [isFullReviewModalOpen, setIsFullReviewModalOpen] = useState(false);
  const [selectedReviewId, setSelectedReviewId] = useState<number | null>(null);
  const [hasMounted, setHasMounted] = useState(false);
  const [helpfulMap, setHelpfulMap] = useState<Record<number, boolean>>({});

  const handleToggleHelpful = (clickedId: number) => {
    const target = reviews.find((review) => review.id === clickedId);
    if (!target) return;

    const nextIsHelpful = !helpfulMap[clickedId];
    const nextCount = Math.max(0, target.helpfulCount + (nextIsHelpful ? 1 : -1));
    const nextMap = { ...helpfulMap, [clickedId]: nextIsHelpful };

    setHelpfulMap(nextMap);
    setReviews((prev) =>
      prev.map((review) =>
        review.id === clickedId ? { ...review, helpfulCount: nextCount } : review
      )
    );

    try {
      localStorage.setItem("helpfulVotes", JSON.stringify(nextMap));
    } catch (error) {
      console.error("Failed to save helpful votes to localStorage", error);
    }

    updateHelpfulCount(clickedId, nextCount);
  };

  const handleCardClick = (id: number) => {
    setSelectedReviewId(id);
    setIsFullReviewModalOpen(true);
  };

  const closeFullReviewModal = () => {
    setIsFullReviewModalOpen(false);
    setSelectedReviewId(null);
  };

  const reviewsForDisplay = useMemo(
    () =>
      reviews.map((review) => ({
        ...review,
        isHelpful: Boolean(helpfulMap[review.id]),
      })),
    [reviews, helpfulMap]
  );

  const selectedReview = reviewsForDisplay.find(
    (review) => review.id === selectedReviewId
  );

  useEffect(() => {
    try {
      const storedMap = localStorage.getItem("helpfulVotes");
      if (storedMap) {
        const parsed = JSON.parse(storedMap);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          setHelpfulMap(parsed);
        }
      }
    } catch (error) {
      console.error("Failed to parse helpful votes", error);
    }
    setHasMounted(true);
  }, []);

  if (!hasMounted) {
    return (
      <section aria-labelledby="reviews-heading" className="overflow-x-clip bg-gray-200/60 py-16 sm:py-24">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-10 px-4 sm:px-8 lg:px-16">
          <SectionHeader
            index="02"
            label="Reviews"
            title="What our renters say."
            subtitle="Reviews from renters across Bukidnon and beyond."
            headingId="reviews-heading"
          />
          <LoadingSpinner />
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="reviews-heading" className="overflow-x-clip bg-gray-200/60 py-16 sm:py-24">
      <div className="flex flex-col gap-10">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-16">
          <SectionHeader
            index="02"
            label="Reviews"
            title="What our renters say."
            subtitle="Reviews from renters across Bukidnon and beyond."
            headingId="reviews-heading"
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[15px] font-medium">
              <a
                href="/compose-review"
                className="inline-flex min-h-11 items-center text-forest hover:text-forest-hover"
              >
                Write a review
              </a>
              <a
                href="/reviews"
                className="inline-flex min-h-11 items-center text-forest hover:text-forest-hover"
              >
                All reviews →
              </a>
            </div>
          </SectionHeader>
        </div>

        <div className="w-full sm:mx-auto sm:max-w-[1440px] sm:px-8 lg:px-16">
          {reviewsForDisplay.length > 0 ? (
            <Carousel label="Customer reviews" itemLabel="review">
              {reviewsForDisplay.map((review) => (
                <ReviewCardPreview
                  key={review.id}
                  review={review}
                  onCardClick={handleCardClick}
                  onToggleHelpful={handleToggleHelpful}
                />
              ))}
            </Carousel>
          ) : (
            <p className="px-4 font-display text-2xl text-ink-2 sm:px-0">
              No reviews yet. Be the first to leave one.
            </p>
          )}
        </div>

        <Modal isOpen={isFullReviewModalOpen} onClose={closeFullReviewModal}>
          {selectedReview && (
            <ReviewCardFull
              review={selectedReview}
              onToggleHelpful={handleToggleHelpful}
            />
          )}
        </Modal>
      </div>
    </section>
  );
}
