import { Suspense } from "react";
import HeroSection from "@/components/sections/HeroSection";
import CarsSection from "@/components/sections/CarsSection";
import ReviewsSection from "@/components/sections/ReviewsSection";
import AboutSection from "@/components/sections/AboutSection";

export default function Home() {
  return (
    <div>
      <HeroSection />
      <div id="cars">
        <Suspense fallback={<div className="min-h-[32rem]" />}>
          <CarsSection />
        </Suspense>
      </div>
      <div id="reviews">
        <Suspense fallback={<div className="min-h-[24rem]" />}>
          <ReviewsSection />
        </Suspense>
      </div>
      <div id="about-us">
        <AboutSection />
      </div>
    </div>
  );
}
