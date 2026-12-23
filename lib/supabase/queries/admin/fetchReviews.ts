import { supabaseAdmin } from "@/utils/supabase/admin";
import { Car, Review } from "@/types";
import { verifyAdmin } from "@/lib/auth";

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
            Available,
            color_code,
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

        carMap.set(car.Model_ID, {
            id: car.Model_ID,
            brand: manufacturer?.Manufacturer_Name ?? "",
            model: car.Model_Name,
            year: car.Year_Model,
            transmission: (transmission?.Name || "Unknown") as Car["transmission"],
            fuelType: (fuel?.Fuel || "Unknown") as Car["fuelType"],
            seats: car.Number_Of_Seats,
            available: car.Available ?? true,
            color: car.color_code,
            price: undefined,
            status: undefined,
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
            query = query.gte("created_at", options.since.toISOString());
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
