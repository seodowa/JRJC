"use client";

import { buttonClass } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Filter, Star } from "lucide-react";
import ReviewCardFull from "@/components/ReviewCardFull";
import { Review } from "@/types";
import { incrementReviewHelpful } from "@/lib/supabase/mutations/updateReview";

interface ReviewsClientProps {
  initialReviews: Review[];
}

export default function ReviewsClient({ initialReviews }: ReviewsClientProps) {
  const [sortBy, setSortBy] = useState<'recent' | 'helpful'>('recent');
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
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
      localStorage.setItem('helpfulVotes', JSON.stringify(nextMap));
    } catch (error) {
      console.error('Failed to save helpful votes to localStorage', error);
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
        localStorage.setItem('helpfulVotes', JSON.stringify(previousMap));
      } catch (error) {
        console.error('Failed to rollback helpful votes in localStorage', error);
      }
      return;
    }

    setReviews((prev) =>
      prev.map((review) =>
        review.id === clickedId ? { ...review, helpfulCount: updatedCount } : review
      )
    );
  };

  const reviewsForDisplay = useMemo(
    () =>
      reviews.map((review) => ({
        ...review,
        isHelpful: Boolean(helpfulMap[review.id]),
      })),
    [reviews, helpfulMap]
  );

  const ratingStats = useMemo(() => {
    const stats = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviewsForDisplay.forEach((review) => {
      if (review.rating >= 1 && review.rating <= 5) {
        stats[review.rating as keyof typeof stats]++;
      }
    });
    const total = reviewsForDisplay.length;
    const average = total > 0
      ? reviewsForDisplay.reduce((sum, r) => sum + r.rating, 0) / total
      : 0;
    return { stats, total, average };
  }, [reviewsForDisplay]);

  const filteredReviews = useMemo(() => {
    const filtered = filterRating !== null
      ? reviewsForDisplay.filter((review) => review.rating === filterRating)
      : [...reviewsForDisplay];

    if (sortBy === 'recent') {
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sortBy === 'helpful') {
      filtered.sort((a, b) => b.helpfulCount - a.helpfulCount);
    }

    return filtered;
  }, [sortBy, filterRating, reviewsForDisplay]);

  useEffect(() => {
    try {
      const storedMap = localStorage.getItem('helpfulVotes');
      if (storedMap) {
        const parsed = JSON.parse(storedMap);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          setHelpfulMap(parsed);
        }
      }
    } catch (error) {
      console.error('Failed to parse helpful votes', error);
    }
  }, []);

  return (
    <div>
      {/* Header */}
      <div className="border-b border-line">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 pt-10 pb-10 sm:px-8 lg:px-16 lg:pt-14">
          <p className="eyebrow">Reviews</p>
          <h1 className="text-5xl leading-none font-normal tracking-[-0.03em] sm:text-6xl">What renters say.</h1>
          <p className="max-w-lg text-lg text-ink-2">Honest notes from people who rented with us.</p>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 lg:px-16">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Sidebar - Filters */}
          <div className="lg:col-span-1">
            <div className="sticky top-20 rounded-md border border-line bg-surface p-1 lg:p-6">
              {/* Mobile Filter Toggle */}
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="lg:hidden w-full flex items-center justify-between px-4 py-2.5 rounded-md hover:bg-gray-200"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Filter size={20} />
                  Filters
                </span>
                <ChevronDown size={20} className={`transform transition-transform ${showFilters ? 'rotate-180' : ''}`} />
              </button>

              <div className={`${showFilters ? 'block' : 'hidden'} p-4 lg:block lg:p-0`}>
                {/* Overall Rating */}
                <div className="mb-6">
                  <h3 className="eyebrow mb-3">Overall Rating</h3>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-display text-5xl text-ink">
                      {ratingStats.average.toFixed(1)}
                    </span>
                    <div>
                      <div className="flex">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            size={20}
                            className={i < Math.round(ratingStats.average) ? 'text-clay fill-current' : 'text-line-strong'}
                          />
                        ))}
                      </div>
                      <p className="text-sm text-gray-600">{ratingStats.total} reviews</p>
                    </div>
                  </div>
                </div>

                {/* Sort By */}
                <div className="mb-6">
                  <h3 className="eyebrow mb-3">Sort By</h3>
                  <div className="space-y-2">
                    <button
                      onClick={() => setSortBy('recent')}
                      className={`w-full text-left px-4 py-2 rounded-lg transition-colors ${
                        sortBy === 'recent'
                          ? 'bg-ink text-paper font-medium'
                          : 'hover:bg-gray-200 text-gray-700'
                      }`}
                    >
                      Most Recent
                    </button>
                    <button
                      onClick={() => setSortBy('helpful')}
                      className={`w-full text-left px-4 py-2 rounded-lg transition-colors ${
                        sortBy === 'helpful'
                          ? 'bg-ink text-paper font-medium'
                          : 'hover:bg-gray-200 text-gray-700'
                      }`}
                    >
                      Most Helpful
                    </button>
                  </div>
                </div>

                {/* Filter by Rating */}
                <div className="mb-6">
                  <h3 className="eyebrow mb-3">Filter by Rating</h3>
                  <div className="space-y-2">
                    <button
                      onClick={() => setFilterRating(null)}
                      className={`w-full text-left px-4 py-2 rounded-lg transition-colors ${
                        filterRating === null
                          ? 'bg-ink text-paper font-medium'
                          : 'hover:bg-gray-200 text-gray-700'
                      }`}
                    >
                      All Ratings ({ratingStats.total})
                    </button>
                    {[5, 4, 3, 2, 1].map((rating) => (
                      <button
                        key={rating}
                        onClick={() => setFilterRating(rating)}
                        className={`w-full flex items-center justify-between px-4 py-2 rounded-lg transition-colors ${
                          filterRating === rating
                            ? 'bg-ink text-paper font-medium'
                            : 'hover:bg-gray-200 text-gray-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Star size={16} className="text-clay fill-current" />
                          <span>{rating}</span>
                        </div>
                        <span className="text-sm">({ratingStats.stats[rating as keyof typeof ratingStats.stats]})</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clear Filters */}
                {filterRating !== null && (
                  <button
                    onClick={() => setFilterRating(null)}
                    className="w-full px-4 py-2 border border-ink bg-transparent hover:bg-gray-200 text-gray-700 font-medium rounded-md transition-colors"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Main Content - Reviews */}
          <div className="lg:col-span-3">
            {/* Results Summary */}
            <div className="mb-6">
              <p className="text-gray-600">
                Showing <strong>{filteredReviews.length}</strong> of <strong>{ratingStats.total}</strong> reviews
                {filterRating && ` with ${filterRating} stars`}
              </p>
            </div>

            {/* Reviews List */}
            {filteredReviews.length > 0 ? (
              <div className="space-y-6">
                {filteredReviews.map((review) => (
                  <ReviewCardFull key={review.id} review={review} onToggleHelpful={handleToggleHelpful} />
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-line-strong p-12 text-center">
                <p className="text-gray-600 text-lg">No reviews found with the selected filters.</p>
                <button
                  onClick={() => setFilterRating(null)}
                  className={buttonClass("primary", "md", "mt-4")}
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
