import { supabaseAdmin } from "@/utils/supabase/admin";
import { TAdminBooking } from "@/types/adminBooking";
import { verifyAdmin } from "@/lib/auth";

export interface AdminBookingsQuery {
  query?: string;
  view?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminBookingsResult {
  bookings: TAdminBooking[];
  totalCount: number;
  page: number;
  pageSize: number;
}

const COMPLETED_STATUS_ID = 4;

const isUUID = (str: string) => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

export const fetchAdminBookings = async (
  params: AdminBookingsQuery = {}
): Promise<AdminBookingsResult> => {
  const {
    query = "",
    view = "default",
    status = "All",
    page = 1,
    pageSize = 25,
  } = params;

  const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const safePageSize = Number.isFinite(pageSize) ? Math.min(100, Math.max(1, Math.floor(pageSize))) : 25;
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;

  const session = await verifyAdmin();
  if (!session) {
    return { bookings: [], totalCount: 0, page: safePage, pageSize: safePageSize };
  }

  const trimmedQuery = query.trim();
  const isUuidQuery = trimmedQuery.length > 0 && isUUID(trimmedQuery);
  const filterByStatusName = view !== "history" && status && status !== "All";
  const customerSelect = trimmedQuery && !isUuidQuery ? "Customer!inner" : "Customer";
  const statusSelect = filterByStatusName ? "Booking_Status!inner" : "Booking_Status";

  const selectString = `
    Booking_ID,
    Booking_Start_Date_Time,
    Booking_End_Date_Time,
    Duration,
    Location,
    date_created,
    date_returned,
    ${customerSelect} (
      First_Name,
      Last_Name,
      Suffix
    ),
    Car_Models (
      Model_Name,
      Year_Model,
      Manufacturer (Manufacturer_Name)
    ),
    ${statusSelect} (
      Name
    )
  `;

  let dbQuery = supabaseAdmin
    .from("Booking_Details")
    .select(selectString, { count: "exact" });

  if (view === "history") {
    dbQuery = dbQuery.eq("Booking_Status_ID", COMPLETED_STATUS_ID);
  } else {
    dbQuery = dbQuery.neq("Booking_Status_ID", COMPLETED_STATUS_ID);
  }

  if (filterByStatusName) {
    dbQuery = dbQuery.eq("Booking_Status.Name", status);
  }

  if (isUuidQuery) {
    dbQuery = dbQuery.eq("Booking_ID", trimmedQuery);
  } else if (trimmedQuery) {
    dbQuery = dbQuery.or(
      `First_Name.ilike.*${trimmedQuery}*,Last_Name.ilike.*${trimmedQuery}*`,
      { foreignTable: "Customer" }
    );
  }

  const { data, error, count } = await dbQuery
    .order("date_created", { ascending: false })
    .range(from, to);

  if (error) {
    console.error("Error fetching admin bookings:", error);
    return { bookings: [], totalCount: 0, page: safePage, pageSize: safePageSize };
  }

  const bookings: TAdminBooking[] = (data ?? []).map((booking: any) => {
    const bookingStatus = booking.Booking_Status?.Name || "Pending";

    return {
      bookingId: booking.Booking_ID.toString(),
      startDate: booking.Booking_Start_Date_Time,
      endDate: booking.Booking_End_Date_Time,
      duration: booking.Duration,
      location: booking.Location,
      customerName:
        `${booking.Customer?.First_Name || ""} ${
          booking.Customer?.Last_Name || ""
        } ${booking.Customer?.Suffix || ""}`.trim(),
      customerSuffix: booking.Customer?.Suffix || "",
      carModel: booking.Car_Models?.Model_Name || "Unknown Model",
      carManufacturer:
        booking.Car_Models?.Manufacturer?.Manufacturer_Name || "Unknown Make",
      carYear: booking.Car_Models?.Year_Model || 0,
      status: bookingStatus,
      dateCreated: booking.date_created || new Date().toISOString(),
      dateReturned: booking.date_returned || null,
    };
  });

  return {
    bookings,
    totalCount: count ?? bookings.length,
    page: safePage,
    pageSize: safePageSize,
  };
};

export const fetchBookingStatuses = async () => {
  const session = await verifyAdmin();
  if (!session) return [];

  const { data, error } = await supabaseAdmin
    .from("Booking_Status")
    .select("Name");

  if (error) {
    console.error("Error fetching statuses:", error);
    return [];
  }
  return data.map((s: any) => s.Name);
};
