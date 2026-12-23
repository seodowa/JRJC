"use client";

import { Car, ReviewForDisplay } from "@/types";
import { ThumbsUp } from "lucide-react";
import { getTimeAgo } from "@/utils/dateUtils";
import ReviewStars from "./ReviewStars";

interface ReviewCardPreviewProps {
  review: ReviewForDisplay;
  onCardClick: (id: number) => void;
  onToggleHelpful: (id: number) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatCarLabel(car?: Car): string | null {
  if (!car?.model) return null;
  const base = [car.brand, car.model].filter(Boolean).join(" ").trim();
  if (!base) return null;
  // fetchSpecificCar falls back to "Unknown" at runtime even though Car.transmission narrows it out
  const transmission: string | undefined = car.transmission;
  if (transmission && transmission !== "Unknown") {
    return `${base} · ${transmission}`;
  }
  return base;
}

function formatReviewTime(createdAt: Date | string): { label: string; iso?: string } {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return { label: "" };
  return { label: getTimeAgo(date), iso: date.toISOString() };
}

export default function ReviewCardPreview({
  review,
  onCardClick,
  onToggleHelpful,
}: ReviewCardPreviewProps) {
  const initials = getInitials(review.userName);
  const carLabel = formatCarLabel(review.car);
  const time = formatReviewTime(review.createdAt);

  const handleHelpful = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onToggleHelpful(review.id);
  };

  return (
    <article className="group relative flex h-full w-full flex-col justify-between gap-4 rounded-xl border border-line bg-surface p-5 shadow-[0_10px_28px_-22px_rgb(27_25_21_/_0.28)] transition-colors hover:border-line-strong sm:p-6">
      <button
        type="button"
        onClick={() => onCardClick(review.id)}
        aria-label={`Read full review by ${review.userName}`}
        className="absolute inset-0 z-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
      />

      <div className="flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-gray-200 text-xs font-semibold tracking-wide text-ink"
            >
              {initials}
            </span>
            <span className="truncate text-sm font-semibold text-ink sm:text-[15px]">
              {review.userName}
            </span>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1">
            <ReviewStars rating={review.rating} size={14} />
            {time.label && (
              <time dateTime={time.iso} className="num text-[11px] text-ink-3">
                {time.label}
              </time>
            )}
          </div>
        </div>

        {carLabel && (
          <span className="inline-flex w-fit max-w-full items-center truncate rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-medium tracking-wide text-ink-2">
            {carLabel}
          </span>
        )}

        <div className="flex flex-col gap-1.5">
          {review.title && (
            <h3 className="font-display text-lg font-semibold leading-snug tracking-tight text-ink sm:text-xl">
              {review.title}
            </h3>
          )}
          <p className="line-clamp-3 text-sm leading-relaxed text-ink-2 sm:text-[15px]">
            {review.comment}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end border-t border-line/70 pt-3">
        <button
          type="button"
          onClick={handleHelpful}
          disabled={Boolean(review.isHelpful)}
          aria-pressed={Boolean(review.isHelpful)}
          aria-label={
            review.isHelpful
              ? `Marked ${review.userName}'s review as helpful`
              : `Mark ${review.userName}'s review as helpful`
          }
          className={`relative z-10 inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3.5 text-xs font-medium transition-colors ${
            review.isHelpful
              ? "cursor-default border-green-300 bg-forest-tint text-forest"
              : "border-line bg-paper text-ink-2 hover:border-line-strong hover:bg-gray-200 hover:text-ink"
          }`}
        >
          <ThumbsUp
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            focusable="false"
            className={review.isHelpful ? "fill-current" : ""}
          />
          <span>Helpful</span>
          {review.helpfulCount > 0 && (
            <span className="num">({review.helpfulCount})</span>
          )}
        </button>
      </div>
    </article>
  );
}
