'use client';

import { buttonClass } from "@/components/ui/button";
import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Review, Car } from '@/types';
import ReviewsTableView from './ReviewsTableView';
import FilterDropdown from './FilterDropdown';

interface ReviewsPageClientProps {
  reviews: Review[];
  totalCount: number;
  page: number;
  pageSize: number;
  initialFilters: { rating: string; car: string; date: string };
  cars: Car[];
}

const ReviewsPageClient = ({
  reviews,
  totalCount,
  page,
  pageSize,
  initialFilters,
  cars,
}: ReviewsPageClientProps) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const applyFilters = (newFilters: { rating: string; car: string; date: string }) => {
    const params = new URLSearchParams(searchParams);
    if (newFilters.rating) params.set('rating', newFilters.rating);
    else params.delete('rating');
    if (newFilters.car) params.set('car', newFilters.car);
    else params.delete('car');
    if (newFilters.date) params.set('date', newFilters.date);
    else params.delete('date');
    params.delete('page');
    router.replace(`${pathname}?${params.toString()}`);
    setIsDropdownOpen(false);
  };

  const resetFilters = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('rating');
    params.delete('car');
    params.delete('date');
    params.delete('page');
    router.replace(`${pathname}?${params.toString()}`);
    setIsDropdownOpen(false);
  };

  const handlePageChange = (nextPage: number) => {
    const params = new URLSearchParams(searchParams);
    if (nextPage > 1) params.set('page', String(nextPage));
    else params.delete('page');
    router.replace(`${pathname}?${params.toString()}`);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, page * pageSize);

  return (
    <div className="flex h-full flex-col gap-7">
      <header className="flex items-end justify-between">
        <h1 className="text-4xl leading-none font-normal tracking-[-0.03em] md:text-5xl">Reviews</h1>
        <div className="relative">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className={buttonClass("secondary", "sm")}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V19l-4 2v-5.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
            </svg>
            Filter
          </button>
          {isDropdownOpen && (
            <FilterDropdown
              cars={cars}
              onApply={applyFilters}
              onReset={resetFilters}
              initialFilters={initialFilters}
            />
          )}
        </div>
      </header>
      <div className="flex-grow overflow-y-auto rounded-md border border-line bg-surface custom-scrollbar">
        <div className="num hidden grid-cols-12 gap-x-6 border-b border-ink px-6 py-3.5 text-[11px] font-medium tracking-[0.1em] text-ink-2 uppercase md:grid">
          <div className="col-span-6">Review</div>
          <div className="col-span-2">Rating</div>
          <div className="col-span-4">Details</div>
        </div>
        {reviews.length > 0 ? (
          <ReviewsTableView reviews={reviews} />
        ) : (
          <p className="p-12 text-center text-ink-2">No reviews found.</p>
        )}
      </div>

      {totalCount > pageSize && (
        <nav
          aria-label="Reviews pagination"
          className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="num text-xs text-ink-2">
            Showing {rangeStart}–{rangeEnd} of {totalCount}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePageChange(page - 1)}
              disabled={page <= 1}
              className={buttonClass("secondary", "sm", "min-h-11 px-4 disabled:opacity-50")}
            >
              Previous
            </button>
            <span className="num px-2 text-xs text-ink-2">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => handlePageChange(page + 1)}
              disabled={page >= totalPages}
              className={buttonClass("secondary", "sm", "min-h-11 px-4 disabled:opacity-50")}
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};

export default ReviewsPageClient;
