"use client";

import React, { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

interface CarouselProps {
  children: ReactNode;
  label?: string;
  itemLabel?: string;
}

export default function Carousel({
  children,
  label = "Carousel",
  itemLabel = "slide",
}: CarouselProps) {
  const items = React.Children.toArray(children);
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rafRef = useRef<number | null>(null);
  const programmaticTargetRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const count = items.length;
  const safeActiveIndex = count > 0 ? Math.min(activeIndex, count - 1) : 0;

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const cancelProgrammaticScroll = useCallback(() => {
    programmaticTargetRef.current = null;
    clearSettleTimer();
  }, [clearSettleTimer]);

  const syncActiveSlide = useCallback(() => {
    const track = trackRef.current;
    if (!track || count === 0) return;

    const trackRect = track.getBoundingClientRect();
    const trackCenter = trackRect.left + trackRect.width / 2;

    let closestIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;

    for (let i = 0; i < count; i++) {
      const slide = slideRefs.current[i];
      if (!slide) continue;
      const slideRect = slide.getBoundingClientRect();
      const slideCenter = slideRect.left + slideRect.width / 2;
      const distance = Math.abs(slideCenter - trackCenter);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = i;
      }
    }

    setActiveIndex((prev) => (prev === closestIndex ? prev : closestIndex));
  }, [count]);

  const scheduleSettle = useCallback(
    (delayMs: number) => {
      clearSettleTimer();
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        programmaticTargetRef.current = null;
        syncActiveSlide();
      }, delayMs);
    },
    [clearSettleTimer, syncActiveSlide]
  );

  const handleScroll = useCallback(() => {
    if (programmaticTargetRef.current !== null) {
      scheduleSettle(150);
      return;
    }
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      syncActiveSlide();
    });
  }, [scheduleSettle, syncActiveSlide]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const handleScrollEnd = () => {
      cancelProgrammaticScroll();
      syncActiveSlide();
    };

    track.addEventListener("scrollend", handleScrollEnd);
    return () => {
      track.removeEventListener("scrollend", handleScrollEnd);
    };
  }, [count, cancelProgrammaticScroll, syncActiveSlide]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      clearSettleTimer();
    };
  }, [clearSettleTimer]);

  const goToSlide = useCallback(
    (targetIndex: number, options?: { instant?: boolean }) => {
      if (count === 0) return;
      const wrappedIndex = ((targetIndex % count) + count) % count;
      const track = trackRef.current;
      const slide = slideRefs.current[wrappedIndex];
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const useInstant = Boolean(options?.instant) || prefersReducedMotion;

      if (useInstant) {
        cancelProgrammaticScroll();
      } else {
        programmaticTargetRef.current = wrappedIndex;
        scheduleSettle(600);
      }

      if (track && slide) {
        const trackRect = track.getBoundingClientRect();
        const slideRect = slide.getBoundingClientRect();
        const delta =
          slideRect.left + slideRect.width / 2 - (trackRect.left + trackRect.width / 2);

        track.scrollTo({
          left: track.scrollLeft + delta,
          behavior: useInstant ? "instant" : "smooth",
        });
      }

      setActiveIndex(wrappedIndex);
    },
    [count, cancelProgrammaticScroll, scheduleSettle]
  );

  const prevSlide = useCallback(() => {
    const current = programmaticTargetRef.current ?? safeActiveIndex;
    const isWrap = count > 2 && current === 0;
    goToSlide(current - 1, { instant: isWrap });
  }, [count, goToSlide, safeActiveIndex]);

  const nextSlide = useCallback(() => {
    const current = programmaticTargetRef.current ?? safeActiveIndex;
    const isWrap = count > 2 && current === count - 1;
    goToSlide(current + 1, { instant: isWrap });
  }, [count, goToSlide, safeActiveIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || count <= 1) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      prevSlide();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      nextSlide();
    }
  };

  if (count === 0) return null;

  return (
    <div
      className="w-full"
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div
        ref={trackRef}
        tabIndex={0}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        onTouchStart={cancelProgrammaticScroll}
        onPointerDown={cancelProgrammaticScroll}
        onWheel={cancelProgrammaticScroll}
        className="scrollbar-none motion-safe:scroll-smooth relative flex w-full snap-x snap-mandatory items-stretch gap-3 overflow-x-auto py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest sm:gap-5 lg:gap-6"
      >
        {items.map((item, index) => (
          <div
            key={index}
            ref={(el) => {
              slideRefs.current[index] = el;
            }}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${count}`}
            className={`flex w-[min(84%,440px)] shrink-0 snap-center snap-always transition-opacity duration-200 first:ms-[max(8%,calc((100%-440px)/2))] last:me-[max(8%,calc((100%-440px)/2))] md:w-[520px] md:first:ms-[max(0px,calc((100%-520px)/2))] md:last:me-[max(0px,calc((100%-520px)/2))] lg:w-[560px] lg:first:ms-[max(0px,calc((100%-560px)/2))] lg:last:me-[max(0px,calc((100%-560px)/2))] ${
              index === safeActiveIndex ? "opacity-100" : "opacity-65 hover:opacity-85"
            }`}
          >
            {item}
          </div>
        ))}
      </div>

      {count > 1 && (
        <div className="mt-4 flex flex-col items-center gap-2 px-4 sm:mt-6">
          <div className="flex flex-wrap items-center justify-center">
            {items.map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => goToSlide(index)}
                aria-label={`Go to ${itemLabel} ${index + 1}`}
                aria-current={index === safeActiveIndex ? "true" : undefined}
                className="inline-flex h-11 min-w-11 items-center justify-center rounded-md transition-colors hover:bg-ink/5"
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    index === safeActiveIndex ? "w-6 bg-ink" : "w-2 bg-line-strong"
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={prevSlide}
              aria-label={`Previous ${itemLabel}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-surface text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper"
            >
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" focusable="false" />
            </button>
            <span
              className="num min-w-[4.5rem] text-center text-xs text-ink-2"
              aria-live="polite"
            >
              {safeActiveIndex + 1} / {count}
            </span>
            <button
              type="button"
              onClick={nextSlide}
              aria-label={`Next ${itemLabel}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-surface text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper"
            >
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" focusable="false" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
