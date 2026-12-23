import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/utils/supabase/admin';
import { sendSMS } from '@/lib/sms';
import { sendEmail } from '@/lib/nodemailer(smtp)/email';
import { createHash, randomInt } from 'crypto';

const fetchSMSTemplates = async () => {
    const { data, error } = await supabaseAdmin
        .from('cms_content')
        .select('key, value')
        .eq('section', 'sms');

    if (error) {
        console.error("Error fetching SMS templates:", error);
        return {};
    }

    return data.reduce((acc, item) => {
        if (item.value != null) acc[item.key] = item.value;
        return acc;
    }, {} as Record<string, string>);
};

export async function POST(req: Request) {
  try {
    const { bookingId } = await req.json();

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    const [smsTemplates, bookingResult] = await Promise.all([
      fetchSMSTemplates(),
      supabaseAdmin
        .from('Booking_Details')
        .select(`
          Booking_Status_ID,
          Notification_Preference,
          Customer (Contact_Number, First_Name, Email)
        `)
        .eq('Booking_ID', bookingId)
        .single(),
    ]);

    const { data: booking, error: fetchError } = bookingResult;

    if (fetchError || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // Check if cancellable
    const validStatuses = [1, 2]; // Pending, Confirmed
    if (booking.Booking_Status_ID == null || !validStatuses.includes(booking.Booking_Status_ID)) {
      return NextResponse.json({ error: 'Booking cannot be cancelled in its current status' }, { status: 400 });
    }

    // Generate OTP
    const otp = randomInt(100000, 999999).toString();
    const hashedOtp = createHash('sha256').update(otp).digest('hex');
    const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Save to DB
    const { error: updateError } = await supabaseAdmin
      .from('Booking_Details')
      .update({
        cancellation_otp: hashedOtp,
        cancellation_otp_expiry: expiry.toISOString(),
      })
      .eq('Booking_ID', bookingId);

    if (updateError) {
      throw new Error('Failed to generate OTP');
    }

    // Send OTP
    if (!booking.Customer) {
      return NextResponse.json({ error: 'Customer details not found' }, { status: 404 });
    }

    const customer = Array.isArray(booking.Customer) ? booking.Customer[0] : booking.Customer;
    const firstName = customer?.First_Name || 'Customer';

    const messageTemplate = smsTemplates['cancellation_otp_request'] || 'Your cancellation OTP for booking {id} is {otp}. This code expires in 10 minutes.';
    const message = messageTemplate
      .replace('{name}', firstName)
      .replace('{id}', bookingId)
      .replace('{otp}', otp);

    const subject = "Cancellation Verification Code";
    const preference = booking.Notification_Preference || 'SMS';

    const tasks: Promise<unknown>[] = [];
    const wantSms = (preference.includes('SMS') || !preference) && customer?.Contact_Number;
    const wantEmail = preference.includes('Email') && customer?.Email;

    if (wantSms) {
      const formattedNumber = customer.Contact_Number.startsWith('0')
        ? '+63' + customer.Contact_Number.substring(1)
        : customer.Contact_Number;
      tasks.push(sendSMS(formattedNumber, message));
    }

    if ((wantEmail || (!wantSms && customer?.Email)) && customer?.Email) {
      const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Cancellation Verification</h2>
          <p>Hi ${firstName},</p>
          <p>You requested to cancel your booking (ID: ${bookingId}).</p>
          <p style="font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">${otp}</p>
          <p>This code expires in 10 minutes.</p>
          <p>If you did not request this, please ignore this message.</p>
        </div>
      `;
      tasks.push(sendEmail({ to: customer.Email, subject, html }));
    }

    if (tasks.length === 0) {
      return NextResponse.json({ error: 'No contact method found for this customer' }, { status: 400 });
    }

    const settled = await Promise.allSettled(tasks);
    const anySucceeded = settled.some((res) => res.status === 'fulfilled');
    if (!anySucceeded) {
      const firstError = settled.find((res): res is PromiseRejectedResult => res.status === 'rejected');
      throw firstError?.reason ?? new Error('Failed to send OTP notification');
    }

    return NextResponse.json({ success: true, message: 'OTP sent successfully' });
  } catch (error: any) {
    console.error("OTP Request Error:", error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
