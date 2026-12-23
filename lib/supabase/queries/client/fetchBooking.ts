import { createClient } from "@/utils/supabase/client";
import { BookingStatus } from "@/types";

const supabase = createClient();

export const fetchBookedDates = async (carModelId: number) => {
  const { data, error } = await supabase
    .from('booking_availability')
    .select('Booking_ID, Booking_Start_Date_Time, Booking_End_Date_Time')
    .eq('Model_ID', carModelId)
    // 1 = Pending, 2 = Confirmed, 3 = Ongoing
    .in('Booking_Status_ID', [1, 2, 3])
    .gte('Booking_End_Date_Time', new Date().toISOString());

  if (error) {
    console.error('Error fetching booked dates:', error);
    return [];
  }
  return data || [];
};

export const fetchBookingStatus = async (uuid: string): Promise<BookingStatus | null> => {
  const trimmed = uuid.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const response = await fetch(
      `/api/bookings/status?id=${encodeURIComponent(trimmed)}`,
      { cache: 'no-store' }
    );

    if (response.status === 400 || response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch booking status (${response.status})`);
    }

    const data = await response.json();
    return data as BookingStatus;
  } catch (error) {
    console.error("Error fetching booking status:", error);
    return null;
  }
};