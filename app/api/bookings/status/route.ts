import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/utils/supabase/admin';
import type { BookingStatus } from '@/types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id')?.trim() ?? '';

  if (!id || !UUID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid booking ID' }, { status: 400 });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('Booking_Details')
      .select(`
        Customer (
          First_Name,
          Last_Name
        ),
        Car_Models (
          Manufacturer (
            Manufacturer_Name
          ),
          Model_Name
        ),
        Booking_Status (
          Name
        )
      `)
      .eq('Booking_ID', id)
      .maybeSingle();

    if (error) {
      console.error('Error fetching booking status:', error.message);
      return NextResponse.json({ error: 'Failed to fetch booking status.' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
    }

    const customer = Array.isArray(data.Customer) ? data.Customer[0] : data.Customer;
    const carModel = Array.isArray(data.Car_Models) ? data.Car_Models[0] : data.Car_Models;
    const manufacturer = carModel
      ? Array.isArray(carModel.Manufacturer)
        ? carModel.Manufacturer[0]
        : carModel.Manufacturer
      : null;
    const bookingStatus = Array.isArray(data.Booking_Status)
      ? data.Booking_Status[0]
      : data.Booking_Status;

    const payload: BookingStatus = {
      customerFirstName: customer?.First_Name ?? '',
      customerLastName: customer?.Last_Name ?? '',
      carManufacturer: manufacturer?.Manufacturer_Name ?? 'Unknown',
      carModelName: carModel?.Model_Name ?? 'Unknown',
      bookingStatus: bookingStatus?.Name ?? 'Unknown',
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error('Unexpected booking status error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
