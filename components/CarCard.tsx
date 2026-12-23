import Image from "next/image";
import Link from "next/link";
import { Car, CarPricing } from "@/types";
import { isOptimizableImageSrc } from "@/utils/imageUtils";

interface CarCardProps {
    car: Car;
    carWashFee?: number;
    framed?: boolean;
    compact?: boolean;
}

type PriceRecord = CarPricing & Record<string, unknown>;

export default function CarCard({ car, carWashFee = 300, framed = false, compact = false }: CarCardProps) {
    const getPriceProperty = (priceObj: PriceRecord | undefined, property: string): number => {
        if (!priceObj) return 0;
        const raw =
            priceObj[property] ??
            priceObj[property.toLowerCase()] ??
            priceObj[property.toUpperCase()];
        return typeof raw === "number" ? raw : Number(raw) || 0;
    };

    const getLocation = (priceObj: PriceRecord | undefined): string => {
        if (!priceObj) return "N/A";
        const raw = priceObj.Location ?? priceObj.location;
        return typeof raw === "string" && raw.trim() ? raw : "Unknown Location";
    };

    const prices = (car.price ?? []).slice(0, 3) as PriceRecord[];
    const carSrc = car.image || "/images/logo-placeholder.webp";

    return (
        <article
            className={`flex h-full w-full flex-col ${compact ? "gap-2.5" : "gap-4"} ${
                framed
                    ? "rounded-xl border border-line bg-surface p-5 shadow-[0_10px_28px_-22px_rgb(27_25_21_/_0.28)]"
                    : ""
            }`}
        >
            <div className={`relative ${compact ? "aspect-[16/10]" : "aspect-[4/3]"} w-full overflow-hidden rounded-sm bg-gray-200`}>
                <Image
                    src={carSrc}
                    alt={`${car.brand} ${car.model}`}
                    fill
                    sizes={compact ? "(max-width: 640px) 50vw, 240px" : "(max-width: 640px) 85vw, (max-width: 1024px) 50vw, 33vw"}
                    unoptimized={!isOptimizableImageSrc(carSrc)}
                    className="object-cover"
                />
            </div>
            <div className="flex items-baseline justify-between gap-3">
                <h3
                    className={`min-w-0 font-display tracking-tight ${
                        compact ? "text-base leading-snug" : "text-2xl leading-tight sm:text-[1.75rem]"
                    }`}
                >
                    {car.brand} {car.model}
                </h3>
                <span className="num shrink-0 text-sm text-ink-2">{car.year}</span>
            </div>
            <div
                className={`num flex flex-wrap gap-x-4 gap-y-1 border-y border-line text-xs text-ink-2 ${
                    compact ? "py-2" : "py-3"
                }`}
            >
                <span>{car.transmission}</span>
                <span>{car.fuelType}</span>
                <span>{car.seats} seats</span>
            </div>
            <dl className={`flex flex-col ${compact ? "text-xs" : "text-sm"}`}>
                {prices.map((price, i) => (
                    <div
                        key={i}
                        className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 ${
                            compact ? "py-1" : "py-1.5"
                        }`}
                    >
                        <dt className="text-ink-2">{getLocation(price)}</dt>
                        <dd className="num text-right text-xs sm:text-sm">
                            {i < 2 && (
                                <>
                                    ₱{getPriceProperty(price, "Price_12_Hours")}<span className="text-ink-3">/12h</span>
                                    <span className="px-1.5 text-line-strong">·</span>
                                </>
                            )}
                            ₱{getPriceProperty(price, "Price_24_Hours")}<span className="text-ink-3">/24h</span>
                        </dd>
                    </div>
                ))}
            </dl>
            <div
                className={`mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line ${
                    compact ? "pt-2" : "pt-3"
                }`}
            >
                <span className="text-xs text-ink-2">+₱{carWashFee} car wash fee</span>
                {!compact && (
                    <Link
                        href="/book"
                        className="inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-forest hover:text-forest-hover"
                    >
                        Book this car <span aria-hidden="true">→</span>
                    </Link>
                )}
            </div>
        </article>
    );
}
