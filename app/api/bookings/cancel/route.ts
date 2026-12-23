import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/utils/supabase/admin';
import { sendSMS } from '@/lib/sms';
import { sendEmail } from '@/lib/nodemailer(smtp)/email';
import { createHash } from 'crypto';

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
    const { bookingId, otp } = await req.json();

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    if (!otp) {
      return NextResponse.json({ error: 'OTP is required' }, { status: 400 });
    }

    const [smsTemplates, bookingResult] = await Promise.all([
      fetchSMSTemplates(),
      supabaseAdmin
        .from('Booking_Details')
        .select(`
          Booking_Status_ID,
          Notification_Preference,
          cancellation_otp,
          cancellation_otp_expiry,
          Customer (Contact_Number, First_Name, Email)
        `)
        .eq('Booking_ID', bookingId)
        .single(),
    ]);

    const { data: booking, error: fetchError } = bookingResult;

    if (fetchError || !booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // OTP Verification
    if (!booking.cancellation_otp || !booking.cancellation_otp_expiry) {
      return NextResponse.json({ error: 'Invalid or expired OTP' }, { status: 400 });
    }

    const hashedOtp = createHash('sha256').update(otp).digest('hex');

    if (booking.cancellation_otp !== hashedOtp) {
      return NextResponse.json({ error: 'Invalid OTP' }, { status: 400 });
    }

    if (new Date() > new Date(booking.cancellation_otp_expiry)) {
      return NextResponse.json({ error: 'OTP has expired' }, { status: 400 });
    }

    // Check if cancellable (1=Pending, 2=Confirmed)
    const validStatuses = [1, 2];
    if (booking.Booking_Status_ID == null || !validStatuses.includes(booking.Booking_Status_ID)) {
      return NextResponse.json({ error: 'Booking cannot be cancelled in its current status' }, { status: 400 });
    }

    // Update Status to 5 (Cancelled) and Clear OTP
    const { error: updateError } = await supabaseAdmin
      .from('Booking_Details')
      .update({
        Booking_Status_ID: 5,
        cancellation_otp: null,
        cancellation_otp_expiry: null,
      })
      .eq('Booking_ID', bookingId);

    if (updateError) {
      console.error("Update error:", updateError);
      return NextResponse.json({ error: 'Failed to update booking status' }, { status: 500 });
    }

    // Send Notification
    if (booking.Customer) {
      const customer = Array.isArray(booking.Customer) ? booking.Customer[0] : booking.Customer;
      const firstName = customer?.First_Name || 'Customer';

      const messageTemplate = smsTemplates['booking_cancelled_by_user'] || 'Hi {name}, your booking (ID: {id}) has been successfully CANCELLED. We hope to see you again next time.';
      const message = messageTemplate
        .replace('{name}', firstName)
        .replace('{id}', bookingId);

      const subject = "Booking Cancelled";
      const preference = booking.Notification_Preference || 'SMS';

      if (preference === 'SMS' && customer?.Contact_Number) {
        const formattedNumber = customer.Contact_Number.startsWith('0')
          ? '+63' + customer.Contact_Number.substring(1)
          : customer.Contact_Number;
        await sendSMS(formattedNumber, message);
      } else if (preference === 'Email' && customer?.Email) {
        await sendEmail({ to: customer.Email, subject, html: `<p>${message}</p>` });
      } else if (customer?.Contact_Number) {
        const formattedNumber = customer.Contact_Number.startsWith('0')
          ? '+63' + customer.Contact_Number.substring(1)
          : customer.Contact_Number;
        await sendSMS(formattedNumber, message);
      } else if (customer?.Email) {
        await sendEmail({ to: customer.Email, subject, html: `<p>${message}</p>` });
      }
    }

    return NextResponse.json({ success: true, message: 'Booking cancelled successfully' });
  } catch (error: any) {
    console.error("Cancellation Error:", error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
