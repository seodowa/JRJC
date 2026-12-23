import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/utils/supabase/admin';
import { sendSMS } from '@/lib/sms';

// Force dynamic to ensure it checks the time accurately every run
export const dynamic = 'force-dynamic';

const BATCH_SIZE = 5;
const MAX_BOOKINGS_PER_RUN = 100;

export async function GET() {
  try {
    // 1. Calculate "Tomorrow"
    const now = new Date();
    const tomorrowStart = new Date(now);
    tomorrowStart.setDate(now.getDate() + 1);
    tomorrowStart.setHours(0, 0, 0, 0);

    const tomorrowEnd = new Date(tomorrowStart);
    tomorrowEnd.setHours(23, 59, 59, 999);

    // 2. Query tomorrow's bookings
    const { data: bookings, error } = await supabaseAdmin
      .from('Booking_Details')
      .select(`
        Booking_ID,
        Booking_Start_Date_Time,
        reminder_sent,
        Booking_Status_ID,
        Customer (
          First_Name,
          Contact_Number
        ),
        Car_Models (
          Model_Name,
          Manufacturer (
            Manufacturer_Name
          )
        )
      `)
      .gte('Booking_Start_Date_Time', tomorrowStart.toISOString())
      .lte('Booking_Start_Date_Time', tomorrowEnd.toISOString())
      .or('reminder_sent.is.null,reminder_sent.eq.false')
      .eq('Booking_Status_ID', 2) // 2 = Confirmed
      .limit(MAX_BOOKINGS_PER_RUN);

    if (error) {
      console.error("Supabase query error:", error);
      throw error;
    }

    if (!bookings || bookings.length === 0) {
      return NextResponse.json({ message: 'No bookings require reminders today.' });
    }

    const results: Array<{ id: string; status: string; car?: string; error?: string }> = [];
    const sentIds: string[] = [];

    for (let i = 0; i < bookings.length; i += BATCH_SIZE) {
      const chunk = bookings.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(
        chunk.map(async (booking) => {
          const customerData = Array.isArray(booking.Customer) ? booking.Customer[0] : booking.Customer;
          const carModelData = Array.isArray(booking.Car_Models) ? booking.Car_Models[0] : booking.Car_Models;

          if (!customerData || !carModelData || !booking.Booking_Start_Date_Time || !customerData.Contact_Number) {
            return { id: booking.Booking_ID, status: 'Skipped', error: 'Incomplete data' };
          }

          const manufacturerData = Array.isArray(carModelData.Manufacturer)
            ? carModelData.Manufacturer[0]
            : carModelData.Manufacturer;

          const carBrand = manufacturerData?.Manufacturer_Name || "";
          const carModel = carModelData.Model_Name;
          const fullCarName = `${carBrand} ${carModel}`.trim();

          const dateObj = new Date(booking.Booking_Start_Date_Time);
          const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          const timeStr = dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

          const message = `Hi ${customerData.First_Name}, reminder for your rental of ${fullCarName} tomorrow (${dateStr} at ${timeStr}). Ref: ${booking.Booking_ID}. See you soon!`;

          const rawContactNumber = customerData.Contact_Number;
          const formattedNumber = rawContactNumber && rawContactNumber.startsWith('0')
            ? '+63' + rawContactNumber.substring(1)
            : rawContactNumber;

          await sendSMS(formattedNumber, message);
          return { id: booking.Booking_ID, status: 'Sent', car: fullCarName };
        })
      );

      settled.forEach((outcome, idx) => {
        const bookingId = chunk[idx].Booking_ID;
        if (outcome.status === 'fulfilled') {
          results.push(outcome.value);
          if (outcome.value.status === 'Sent') {
            sentIds.push(bookingId);
          }
        } else {
          results.push({
            id: bookingId,
            status: 'Failed',
            error: outcome.reason instanceof Error ? outcome.reason.message : 'SMS send failed',
          });
        }
      });
    }

    if (sentIds.length > 0) {
      const { error: updateError } = await supabaseAdmin
        .from('Booking_Details')
        .update({ reminder_sent: true })
        .in('Booking_ID', sentIds);

      if (updateError) {
        console.error("Failed to mark reminders as sent:", updateError);
      }
    }

    return NextResponse.json({
      success: true,
      processed: results.length,
      details: results,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
