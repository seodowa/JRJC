import CarCard from "../CarCard";
import Carousel from "../Carousel";
import SectionHeader from "../ui/SectionHeader";
import { fetchCars } from "@/lib/supabase/queries/client/fetchCars";
import { fetchCMSContentMap } from "@/lib/supabase/queries/cms";
import { CAR_STATUS_IN_MAINTENANCE_ID } from "@/lib/carStatus";

export default async function CarsSection() {
  const [cars, fees] = await Promise.all([fetchCars(), fetchCMSContentMap("fees")]);
  // Same parsing and default as getNumber("fees", "car_wash_fee", 300) on the booking page
  const carWashFee = fees.car_wash_fee?.value ? parseFloat(fees.car_wash_fee.value) : 300;
  const available = cars.filter(car => car.status?.id !== CAR_STATUS_IN_MAINTENANCE_ID);

  return (
    <section aria-labelledby="cars-heading" className="overflow-x-clip pb-20 sm:pb-24 lg:pb-28">
      <div className="flex flex-col gap-10">
        <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-16">
          <SectionHeader
            index="01"
            label="Fleet"
            title="Pick what fits the trip."
            headingId="cars-heading"
          >
            <p className="num text-xs text-ink-2">{available.length} cars available</p>
          </SectionHeader>
        </div>

        {available.length > 0 ? (
          <>
            <div className="w-full sm:hidden">
              <Carousel label="Available fleet" itemLabel="car">
                {available.map((car) => (
                  <CarCard key={car.id} car={car} carWashFee={carWashFee} framed />
                ))}
              </Carousel>
            </div>
            <div className="mx-auto hidden w-full max-w-[1440px] gap-x-6 gap-y-12 sm:grid sm:grid-cols-2 sm:px-8 lg:grid-cols-3 lg:px-16">
              {available.map((car) => (
                <CarCard key={car.id} car={car} carWashFee={carWashFee} />
              ))}
            </div>
          </>
        ) : (
          <p className="mx-auto w-full max-w-[1440px] px-4 text-ink-2 sm:px-8 lg:px-16">
            No cars are available right now. Please check back soon.
          </p>
        )}
      </div>
    </section>
  );
}
