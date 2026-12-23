"use client";

import Link from "next/link";
import Carousel from "../Carousel";
import Modal from "../Modal";
import { useEffect, useMemo, useState } from "react";
import { Review } from "@/types";
import ReviewCardPreview from "../ReviewCardPreview";
import ReviewCardFull from "../ReviewCardFull";
import SectionHeader from "../ui/SectionHeader";
import { incrementReviewHelpful } from "@/lib/supabase/mutations/updateReview";

interface ReviewsSectionClientProps {
  initialReviews: Review[];
}

export default function ReviewsSectionClient({ initialReviews }: ReviewsSectionClientProps) {
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [isFullReviewModalOpen, setIsFullReviewModalOpen] = useState(false);
  const [selectedReviewId, setSelectedReviewId] = useState<number | null>(null);
  const [helpfulMap, setHelpfulMap] = useState<Record<number, boolean>>({});

  const handleToggleHelpful = async (clickedId: number) => {
    if (helpfulMap[clickedId]) return;

    const target = reviews.find((review) => review.id === clickedId);
    if (!target) return;

    const previousMap = helpfulMap;
    const previousCount = target.helpfulCount;
    const nextMap = { ...helpfulMap, [clickedId]: true };

    setHelpfulMap(nextMap);
    setReviews((prev) =>
      prev.map((review) =>
        review.id === clickedId ? { ...review, helpfulCount: previousCount + 1 } : review
      )
    );

    try {
      localStorage.setItem("helpfulVotes", JSON.stringify(nextMap));
    } catch (error) {
      console.error("Failed to save helpful votes to localStorage", error);
    }

    const updatedCount = await incrementReviewHelpful(clickedId);

    if (updatedCount === null) {
      setHelpfulMap(previousMap);
      setReviews((prev) =>
        prev.map((review) =>
          review.id === clickedId ? { ...review, helpfulCount: previousCount } : review
        )
      );
      try {
        localStorage.setItem("helpfulVotes", JSON.stringify(previousMap));
      } catch (error) {
        console.error("Failed to rollback helpful votes in localStorage", error);
      }
      return;
    }

    setReviews((prev) =>
      prev.map((review) =>
        review.id === clickedId ? { ...review, helpfulCount: updatedCount } : review
      )
    );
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
  }, []);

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
              <Link
                href="/compose-review"
                className="inline-flex min-h-11 items-center text-forest hover:text-forest-hover"
              >
                Write a review
              </Link>
              <Link
                href="/reviews"
                className="inline-flex min-h-11 items-center text-forest hover:text-forest-hover"
              >
                All reviews →
              </Link>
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
