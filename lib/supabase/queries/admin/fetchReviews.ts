import { supabaseAdmin } from "@/utils/supabase/admin";
import { Car, Review } from "@/types";
import { verifyAdmin } from "@/lib/auth";
import { isCarAvailable } from "@/lib/carStatus";

type RelationItem<T> = T | T[] | null | undefined;

const firstRelation = <T>(rel: RelationItem<T>): T | undefined => {
    if (Array.isArray(rel)) return rel[0];
    return rel ?? undefined;
};

const fetchCarsByIdsAdmin = async (carIds: number[]): Promise<Map<number, Car>> => {
    const uniqueIds = Array.from(new Set(carIds));
    const carMap = new Map<number, Car>();
    if (uniqueIds.length === 0) return carMap;

    const { data: carData, error: carsError } = await supabaseAdmin
        .from("Car_Models")
        .select(`
            Model_ID,
            Model_Name,
            Year_Model,
            Number_Of_Seats,
            color_code,
            status_id,
            Car_Status (
                id,
                status
            ),
            Transmission_Types (
                Name
            ),
            Manufacturer (
                Manufacturer_Name
            ),
            Fuel_Types (
                Fuel
            )
        `)
        .in("Model_ID", uniqueIds)
        .eq("is_deleted", false);

    if (carsError) throw new Error(carsError.message);

    for (const car of carData ?? []) {
        const transmission = firstRelation(car.Transmission_Types as RelationItem<{ Name: string }>);
        const manufacturer = firstRelation(car.Manufacturer as RelationItem<{ Manufacturer_Name: string }>);
        const fuel = firstRelation(car.Fuel_Types as RelationItem<{ Fuel: string }>);
        const carStatus = firstRelation(car.Car_Status as RelationItem<{ id: number; status: string }>);

        carMap.set(car.Model_ID, {
            id: car.Model_ID,
            brand: manufacturer?.Manufacturer_Name ?? "",
            model: car.Model_Name,
            year: car.Year_Model,
            transmission: (transmission?.Name || "Unknown") as Car["transmission"],
            fuelType: (fuel?.Fuel || "Unknown") as Car["fuelType"],
            seats: car.Number_Of_Seats,
            available: isCarAvailable(car.status_id, carStatus),
            color: car.color_code ?? undefined,
            price: undefined,
            status: carStatus ? { id: carStatus.id, status: carStatus.status } : undefined,
        });
    }

    return carMap;
};

export const fetchAllReviews = async (options?: { since?: Date }): Promise<Review[]> => {
    const session = await verifyAdmin();
    if (!session) return [];

    try {
        let query = supabaseAdmin
            .from("Reviews")
            .select("*")
            .order("created_at", { ascending: false });

        if (options?.since) {
            query = query.gte("created_at", options.since.toISOString().split("T")[0]);
        }

        const { data: reviewsData, error: reviewsError } = await query;

        if (reviewsError) {
            throw new Error(reviewsError.message);
        }

        if (!reviewsData || reviewsData.length === 0) return [];

        const carIds = reviewsData
            .map((review) => review.car_id)
            .filter((id): id is number => typeof id === "number");

        const carMap = await fetchCarsByIdsAdmin(carIds);

        return reviewsData.map((review) => ({
            id: review.id,
            userName: review.user_name,
            rating: review.rating,
            title: review.title,
            comment: review.comment,
            car: typeof review.car_id === "number" ? carMap.get(review.car_id) : undefined,
            helpfulCount: review.helpful_count,
            createdAt: review.created_at,
        }));
    } catch (error) {
        console.log("Error fetching reviews: ", error);
        throw error;
    }
};

export interface AdminReviewsQuery {
    page?: number;
    pageSize?: number;
    rating?: number;
    carId?: number;
    date?: string;
}

export interface AdminReviewsResult {
    reviews: Review[];
    totalCount: number;
    page: number;
    pageSize: number;
}

export const fetchAdminReviewsPage = async (
    options: AdminReviewsQuery = {}
): Promise<AdminReviewsResult> => {
    const { page = 1, pageSize = 25, rating, carId, date } = options;
    const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const safePageSize = Number.isFinite(pageSize) ? Math.min(100, Math.max(1, Math.floor(pageSize))) : 25;
    const from = (safePage - 1) * safePageSize;
    const to = from + safePageSize - 1;

    const session = await verifyAdmin();
    if (!session) {
        return { reviews: [], totalCount: 0, page: safePage, pageSize: safePageSize };
    }

    try {
        let query = supabaseAdmin
            .from("Reviews")
            .select("*", { count: "exact" })
            .order("created_at", { ascending: false });

        if (typeof rating === "number" && rating >= 1 && rating <= 5) {
            query = query.eq("rating", rating);
        }

        if (typeof carId === "number" && Number.isFinite(carId)) {
            query = query.eq("car_id", carId);
        }

        if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
            const parsed = new Date(`${date}T00:00:00.000Z`);
            if (!Number.isNaN(parsed.getTime())) {
                query = query.eq("created_at", date);
            }
        }

        const { data: reviewsData, error: reviewsError, count } = await query.range(from, to);

        if (reviewsError) {
            throw new Error(reviewsError.message);
        }

        if (!reviewsData || reviewsData.length === 0) {
            return { reviews: [], totalCount: count ?? 0, page: safePage, pageSize: safePageSize };
        }

        const carIds = reviewsData
            .map((review) => review.car_id)
            .filter((id): id is number => typeof id === "number");

        const carMap = await fetchCarsByIdsAdmin(carIds);

        const reviews: Review[] = reviewsData.map((review) => ({
            id: review.id,
            userName: review.user_name,
            rating: review.rating,
            title: review.title,
            comment: review.comment,
            car: typeof review.car_id === "number" ? carMap.get(review.car_id) : undefined,
            helpfulCount: review.helpful_count,
            createdAt: review.created_at,
        }));

        return {
            reviews,
            totalCount: count ?? reviews.length,
            page: safePage,
            pageSize: safePageSize,
        };
    } catch (error) {
        console.log("Error fetching paginated reviews: ", error);
        throw error;
    }
};
