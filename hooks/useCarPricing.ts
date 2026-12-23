import { useCallback, useEffect, useState } from 'react';
import { fetchSpecificCarPricing } from '@/lib/supabase/queries/client/fetchCars';
import { CarPricing } from '@/types';

export const useCarPricing = (
  carModelId?: number | null,
  preloadedPricing?: CarPricing[]
) => {
  const [pricingData, setPricingData] = useState<CarPricing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!carModelId) {
      setPricingData([]);
      setLoading(false);
      setError(null);
      return;
    }

    if (preloadedPricing && preloadedPricing.length > 0) {
      setPricingData(preloadedPricing);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const fetchPricing = async () => {
      try {
        setLoading(true);
        const data = await fetchSpecificCarPricing(carModelId);
        if (!cancelled) {
          setPricingData(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError('Failed to load pricing data');
        }
        console.error('Error fetching pricing data:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchPricing();
    return () => {
      cancelled = true;
    };
  }, [carModelId, preloadedPricing]);

  const calculatePrice = useCallback(
    (area: string, duration: string): number => {
      if (!area || !duration || pricingData.length === 0) return 0;

      const areaPricing = pricingData.find((item) => item.Location === area);
      if (!areaPricing) return 0;

      if (duration === "12 hours") {
        return areaPricing.Price_12_Hours ?? 0;
      } else if (duration === "24 hours") {
        return areaPricing.Price_24_Hours ?? 0;
      }

      return 0;
    },
    [pricingData]
  );

  return {
    pricingData,
    loading,
    error,
    calculatePrice,
  };
};
