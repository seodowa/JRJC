"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ChevronDown, X } from "lucide-react";
import { Car } from "@/types";
import { isOptimizableImageSrc } from "@/utils/imageUtils";
import CarCard from "./CarCard";

interface SelectCarProps {
  selectedCar: number | null;
  setSelectedCar: React.Dispatch<React.SetStateAction<number | null>>;
  onCarSelect?: (car: Car | null) => void;
  cars: Car[]; // Required car data prop
  labelId?: string;
}

export default function SelectCar({ 
  selectedCar, 
  setSelectedCar, 
  onCarSelect, 
  cars,
  labelId,
}: SelectCarProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const scrollBy = (distance: number) => {
    scrollRef.current?.scrollBy({ left: distance, behavior: "smooth" });
  };

  // Filter out cars that are in maintenance - status is an object
  const availableCars = cars.filter(car => 
    car.status?.status !== "In Maintenance"
  );

  const selectedCarData = availableCars.find(car => car.id === selectedCar);

  const handleCarSelect = (car: Car) => {
    setSelectedCar(car.id);
    setIsOpen(false);
    onCarSelect?.(car);
  };

  const handleClearSelection = () => {
    setSelectedCar(null);
    onCarSelect?.(null);
  };

  // Close dropdown when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Dropdown trigger */}
      <div className="flex min-h-11 w-full items-stretch rounded-md border border-line-strong bg-surface transition-colors hover:border-ink-3 focus-within:border-forest focus-within:ring-1 focus-within:ring-forest">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-labelledby={labelId}
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[15px] text-ink"
        >
          <span className={`truncate ${selectedCarData ? "text-ink" : "text-ink-3"}`}>
            {selectedCarData
              ? `${selectedCarData.brand} ${selectedCarData.model} ${selectedCarData.year}`
              : "Select car"}
          </span>
          <ChevronDown
            size={16}
            aria-hidden="true"
            focusable="false"
            className={`shrink-0 text-ink-2 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
        {selectedCarData && (
          <button
            type="button"
            onClick={handleClearSelection}
            aria-label="Clear selected car"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-r-md border-l border-line text-ink-2 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <X size={16} aria-hidden="true" focusable="false" />
          </button>
        )}
      </div>

      {/* Dropdown content */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 z-20 mt-1 rounded-md border border-line-strong bg-surface p-3 shadow-lg sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-ink">Select a car</h3>
            {availableCars.length > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollBy(-252)}
                  aria-label="Scroll cars left"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-surface text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper"
                >
                  <ArrowLeft size={16} aria-hidden="true" focusable="false" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollBy(252)}
                  aria-label="Scroll cars right"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-surface text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper"
                >
                  <ArrowRight size={16} aria-hidden="true" focusable="false" />
                </button>
              </div>
            )}
          </div>

          {availableCars.length === 0 && (
            <div className="py-4 text-center">
              <p className="text-sm text-ink-2">No available cars</p>
              <p className="mt-1 text-xs text-ink-3">
                {cars.length > 0 ? "All cars are currently in maintenance" : "No car models available"}
              </p>
            </div>
          )}

          {availableCars.length > 0 && (
            <div
              ref={scrollRef}
              className="custom-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto p-1 pb-2"
              style={{ scrollBehavior: "smooth" }}
            >
              {availableCars.map((car) => {
                const isSelected = selectedCar === car.id;
                return (
                  <div
                    key={`car-${car.id}`}
                    onClick={() => handleCarSelect(car)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    className={`w-56 shrink-0 snap-start rounded-md border bg-surface p-3 text-left transition-colors cursor-pointer sm:w-60 ${
                      isSelected
                        ? "border-forest bg-forest-tint/40 ring-2 ring-forest/30"
                        : "border-line hover:border-ink-3"
                    }`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleCarSelect(car);
                      }
                    }}
                  >
                    <CarCard car={car} compact />
                  </div>
                );
              })}
            </div>
          )}

          {/* Selected car preview */}
          {selectedCarData && (
            <div className="mt-4 rounded-md border border-line bg-paper/60 p-3">
              <h4 className="mb-2 text-xs font-medium text-ink-2">Currently selected</h4>
              <div className="flex items-center gap-3">
                {selectedCarData.image && (
                  <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-sm">
                    <Image
                      src={selectedCarData.image}
                      alt={`${selectedCarData.brand} ${selectedCarData.model}`}
                      fill
                      sizes="64px"
                      unoptimized={!isOptimizableImageSrc(selectedCarData.image)}
                      className="object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{`${selectedCarData.brand} ${selectedCarData.model} ${selectedCarData.year}`}</p>
                  <p className="text-xs text-ink-2">{selectedCarData.transmission} · {selectedCarData.fuelType}</p>
                  <p className="text-xs text-ink-3">Status: {selectedCarData.status?.status}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}