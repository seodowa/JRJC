import { createClient } from "@/utils/supabase/client";
import { Car, Review } from "@/types";
import { isCarAvailable } from "@/lib/carStatus";

type RelationItem<T> = T | T[] | null | undefined;

const firstRelation = <T>(rel: RelationItem<T>): T | undefined => {
    if (Array.isArray(rel)) return rel[0];
    return rel ?? undefined;
};

const fetchCarsByIds = async (
    supabase: ReturnType<typeof createClient>,
    carIds: number[]
): Promise<Map<number, Car>> => {
    const uniqueIds = Array.from(new Set(carIds));
    const carMap = new Map<number, Car>();
    if (uniqueIds.length === 0) return carMap;

    const { data: carsData, error: carsError } = await supabase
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

    if (carsError) {
        throw new Error(carsError.message);
    }

    for (const car of carsData ?? []) {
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

const mapReviews = async (
    supabase: ReturnType<typeof createClient>,
    reviewsData: any[] | null
): Promise<Review[]> => {
    if (!reviewsData || reviewsData.length === 0) return [];

    const carIds = reviewsData
        .map((review) => review.car_id)
        .filter((id): id is number => typeof id === "number");

    const carMap = await fetchCarsByIds(supabase, carIds);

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
};

export const fetchAllReviews = async (): Promise<Review[]> => {
    const supabase = createClient();

    try {
        const { data: reviewsData, error: reviewsError } = await supabase
            .from("Reviews")
            .select("*")
            .order("created_at", { ascending: false });

        if (reviewsError) {
            throw new Error(reviewsError.message);
        }

        return await mapReviews(supabase, reviewsData);
    } catch (error) {
        console.log("Error fetching reviews: ", error);
        throw error;
    }
};

export const fetchTopFiveReviews = async (): Promise<Review[]> => {
    // Criteria for top 5 are the most recent 5-star rating reviews
    const supabase = createClient();

    try {
        const { data: reviewsData, error: reviewsError } = await supabase
            .from("Reviews")
            .select("*")
            .eq("rating", 5)
            .order("created_at", { ascending: false })
            .limit(5);

        if (reviewsError) {
            throw new Error(reviewsError.message);
        }

        return await mapReviews(supabase, reviewsData);
    } catch (error) {
        console.log("Error fetching reviews: ", error);
        throw error;
    }
};
