import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/utils/supabase/admin';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseDurationHours(duration: string): number {
  const normalized = duration.trim();
  if (normalized === '12 hours') return 12;
  if (normalized === '24 hours') return 24;
  const daysMatch = /^(\d+)\s+days?$/i.exec(normalized);
  if (daysMatch) {
    const days = Number.parseInt(daysMatch[1], 10);
    return Number.isFinite(days) && days > 0 ? days * 24 : 0;
  }
  return 0;
}

function formatUtcWallClock(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

function parseWallClockDate(dateStr: string, timeStr: string): Date | null {
  const dateMatch = DATE_RE.exec(dateStr);
  const timeMatch = TIME_RE.exec(timeStr);
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return null;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const personalInfo = body?.personalInfo;
  const rentalInfo = body?.rentalInfo;
  const paymentInfo = body?.paymentInfo;
  const selectedCar = body?.selectedCar;
  const rawValidIdPath = body?.validIdPath;
  const notificationPreference =
    typeof body?.notificationPreference === 'string' && body.notificationPreference.trim().length > 0
      ? body.notificationPreference.trim()
      : null;

  if (
    !personalInfo ||
    !isNonEmptyString(personalInfo.firstName) ||
    !isNonEmptyString(personalInfo.lastName) ||
    !isNonEmptyString(personalInfo.mobileNumber)
  ) {
    return NextResponse.json({ error: 'Missing required personal details.' }, { status: 400 });
  }

  if (
    !rentalInfo ||
    !isNonEmptyString(rentalInfo.area) ||
    !isNonEmptyString(rentalInfo.startDate) ||
    !isNonEmptyString(rentalInfo.time) ||
    !isNonEmptyString(rentalInfo.duration)
  ) {
    return NextResponse.json({ error: 'Missing required rental details.' }, { status: 400 });
  }

  if (
    !paymentInfo ||
    !isNonEmptyString(paymentInfo.bfReferenceNumber) ||
    typeof paymentInfo.bookingFee !== 'number' ||
    !Number.isFinite(paymentInfo.bookingFee) ||
    paymentInfo.bookingFee < 0 ||
    typeof paymentInfo.initialTotalPayment !== 'number' ||
    !Number.isFinite(paymentInfo.initialTotalPayment) ||
    paymentInfo.initialTotalPayment < 0
  ) {
    return NextResponse.json({ error: 'Invalid payment details.' }, { status: 400 });
  }

  if (typeof selectedCar !== 'number' || !Number.isInteger(selectedCar) || selectedCar <= 0) {
    return NextResponse.json({ error: 'Invalid car selection.' }, { status: 400 });
  }

  let validIdPath: string | null = null;
  if (rawValidIdPath !== undefined && rawValidIdPath !== null && rawValidIdPath !== '') {
    if (
      typeof rawValidIdPath !== 'string' ||
      !rawValidIdPath.startsWith('bookings/') ||
      rawValidIdPath.includes('..') ||
      rawValidIdPath.includes('\\')
    ) {
      return NextResponse.json({ error: 'Invalid ID document path.' }, { status: 400 });
    }
    validIdPath = rawValidIdPath;
  }

  const startDateObj = parseWallClockDate(rentalInfo.startDate.trim(), rentalInfo.time.trim());
  if (!startDateObj) {
    return NextResponse.json({ error: 'Invalid start date or time.' }, { status: 400 });
  }

  const durationHours = parseDurationHours(rentalInfo.duration);
  const startDateTime = formatUtcWallClock(startDateObj);
  let endDateTime: string;

  if (durationHours > 0) {
    const endDateObj = new Date(startDateObj.getTime() + durationHours * 3_600_000);
    endDateTime = formatUtcWallClock(endDateObj);
  } else {
    if (!isNonEmptyString(rentalInfo.endDate)) {
      return NextResponse.json({ error: 'Invalid rental duration or end date.' }, { status: 400 });
    }
    const endDateObj = parseWallClockDate(rentalInfo.endDate.trim(), rentalInfo.time.trim());
    if (!endDateObj) {
      return NextResponse.json({ error: 'Invalid end date.' }, { status: 400 });
    }
    endDateTime = formatUtcWallClock(endDateObj);
  }

  const hasChauffer = rentalInfo.selfDrive === 'No';

  let customerId: number | null = null;

  try {
    const { data: customerData, error: customerError } = await supabaseAdmin
      .from('Customer')
      .insert([
        {
          First_Name: personalInfo.firstName.trim(),
          Last_Name: personalInfo.lastName.trim(),
          Suffix:
            typeof personalInfo.suffix === 'string' && personalInfo.suffix.trim().length > 0
              ? personalInfo.suffix.trim()
              : null,
          Email:
            typeof personalInfo.email === 'string' && personalInfo.email.trim().length > 0
              ? personalInfo.email.trim()
              : null,
          Contact_Number: personalInfo.mobileNumber.trim(),
        },
      ])
      .select('Customer_ID')
      .single();

    if (customerError || !customerData) {
      console.error('Customer insertion failed:', customerError?.message);
      return NextResponse.json({ error: 'Failed to create customer record.' }, { status: 500 });
    }

    customerId = customerData.Customer_ID;

    const { data: bookingDetailsData, error: bookingError } = await supabaseAdmin.rpc(
      'create_new_booking',
      {
        p_customer_id: customerId,
        p_start_date: startDateTime,
        p_end_date: endDateTime,
        p_model_id: selectedCar,
        p_duration: durationHours,
        p_chauffer: hasChauffer,
        p_location: rentalInfo.area.trim(),
        p_notification_preference: notificationPreference,
        p_booking_fee: paymentInfo.bookingFee,
        p_initial_total_payment: paymentInfo.initialTotalPayment,
        p_bf_reference_number: paymentInfo.bfReferenceNumber.trim(),
        p_valid_id_path: validIdPath,
        p_booking_status_id: 1,
      }
    );

    if (bookingError || !bookingDetailsData?.Booking_ID) {
      console.error('Booking creation failed:', bookingError?.message);
      await supabaseAdmin.from('Customer').delete().eq('Customer_ID', customerId);
      return NextResponse.json({ error: 'Failed to create booking.' }, { status: 500 });
    }

    return NextResponse.json(
      {
        customer: { Customer_ID: customerId },
        booking: { Booking_ID: bookingDetailsData.Booking_ID },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Unexpected booking creation error:', error);
    if (customerId !== null) {
      await supabaseAdmin.from('Customer').delete().eq('Customer_ID', customerId);
    }
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
