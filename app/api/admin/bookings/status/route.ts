import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/utils/supabase/admin';
import { verifyAdmin, unauthorizedResponse } from "@/lib/auth";
import { sendSMS } from '@/lib/sms';
import { sendEmail } from '@/lib/nodemailer(smtp)/email';

const NOTIFICATION_BATCH_SIZE = 5;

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

const formatPhoneNumber = (raw: string) =>
    raw.startsWith('0') ? '+63' + raw.substring(1) : raw;

const sendBookingNotifications = async (
    bookingData: any,
    smsTemplate: string,
    emailSubject: string,
    emailBodyTemplate: string
) => {
    const customer = Array.isArray(bookingData.Customer) ? bookingData.Customer[0] : bookingData.Customer;
    if (!customer) return;

    const bookingId = bookingData.Booking_ID;
    const firstName = customer.First_Name || 'Customer';
    const preference = bookingData.Notification_Preference || 'SMS';

    const messageText = smsTemplate
        .replace('{name}', firstName)
        .replace('{id}', bookingId);

    const emailBody = emailBodyTemplate
        .replace('{name}', firstName)
        .replace('{id}', bookingId);

    const tasks: Promise<unknown>[] = [];
    let notificationSent = false;

    if (preference.includes('SMS') && customer.Contact_Number) {
        tasks.push(sendSMS(formatPhoneNumber(customer.Contact_Number), messageText));
        notificationSent = true;
    }

    if (preference.includes('Email') && customer.Email) {
        const html = `
            <div style="font-family: Helvetica, Arial, sans-serif; color: #1B1915; background: #FBF8F2; padding: 24px; border: 1px solid #DDD4C4; border-radius: 4px; max-width: 600px; margin: 0 auto;">
                <h2 style="font-family: Georgia, serif; font-weight: 400; color: #1B1915;">${emailSubject}</h2>
                <p>Hi ${firstName},</p>
                ${emailBody}
                <br/>
                <p>Thank you,</p>
                <p>The Team</p>
            </div>
        `;
        tasks.push(sendEmail({ to: customer.Email, subject: emailSubject, html }));
        notificationSent = true;
    }

    if (!notificationSent) {
        if (customer.Contact_Number) {
            tasks.push(sendSMS(formatPhoneNumber(customer.Contact_Number), messageText));
        } else if (customer.Email) {
            const html = `
                <div style="font-family: sans-serif; padding: 20px;">
                    <p>Hi ${firstName},</p>
                    ${emailBody}
                </div>`;
            tasks.push(sendEmail({ to: customer.Email, subject: emailSubject, html }));
        }
    }

    const settled = await Promise.allSettled(tasks);
    for (const outcome of settled) {
        if (outcome.status === 'rejected') {
            console.error(`Failed to send notification for booking ${bookingId}:`, outcome.reason);
        }
    }
};

const runInChunks = async <T, R>(
    items: T[],
    chunkSize: number,
    fn: (item: T) => Promise<R>
): Promise<R[]> => {
    const out: R[] = [];
    for (let i = 0; i < items.length; i += chunkSize) {
        const chunk = items.slice(i, i + chunkSize);
        const settled = await Promise.allSettled(chunk.map(fn));
        for (const res of settled) {
            if (res.status === 'fulfilled') {
                out.push(res.value);
            }
        }
    }
    return out;
};

export async function POST(req: Request) {
    const session = await verifyAdmin();
    if (!session) {
        return unauthorizedResponse();
    }

    try {
        const { bookingIds, action, payload } = await req.json();

        if (!bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
            return NextResponse.json({ error: 'Invalid booking IDs' }, { status: 400 });
        }

        const smsTemplates = await fetchSMSTemplates();

        let statusId = 0;
        let smsTemplate = '';
        let emailSubject = '';
        let emailBodyTemplate = '';
        let bookingDetailsUpdate: Record<string, any> = {};

        switch (action) {
            case 'approve':
                statusId = 2;
                smsTemplate = smsTemplates['booking_approved'] || 'Hi {name}, Good news! Your booking (ID: {id}) has been APPROVED. Reminders:\n- Fuel must be returned to the same level when received\n- No pets are allowed inside the car\n- Strictly no smoking\nSee you soon!';
                emailSubject = 'Booking Approved';
                emailBodyTemplate = `
                    <p>Good news! Your booking (ID: {id}) has been <strong>APPROVED</strong>.</p>
                    <div style="background-color: #F3EAD3; padding: 15px; border-radius: 4px; border: 1px solid #D6C08A; color: #1B1915; margin: 15px 0;">
                        <strong>Important Reminders:</strong>
                        <ul style="margin-bottom: 0;">
                            <li>Fuel level must be returned to the same level when received.</li>
                            <li>No pets are allowed inside the car.</li>
                            <li>Strictly no smoking.</li>
                        </ul>
                    </div>
                    <p>See you soon!</p>
                `;
                bookingDetailsUpdate = { Booking_Status_ID: statusId };
                break;

            case 'decline':
                statusId = 6;
                smsTemplate = smsTemplates['booking_declined'] || 'Hi {name}, we regret to inform you that your booking (ID: {id}) has been DECLINED. Please contact us for details.';
                emailSubject = 'Booking Declined';
                emailBodyTemplate = `<p>We regret to inform you that your booking (ID: {id}) has been <strong>DECLINED</strong>. Please contact us for details.</p>`;
                bookingDetailsUpdate = { Booking_Status_ID: statusId };
                break;

            case 'start':
                statusId = 3;
                smsTemplate = smsTemplates['rental_started'] || 'Hi {name}, your rental (ID: {id}) has officially STARTED. Drive safely!';
                emailSubject = 'Rental Started';
                emailBodyTemplate = `<p>Your rental (ID: {id}) has officially <strong>STARTED</strong>. Drive safely!</p>`;
                bookingDetailsUpdate = { Booking_Status_ID: statusId };
                break;

            case 'finish': {
                statusId = 4;
                smsTemplate = smsTemplates['booking_completed'] || 'Hi {name}, your booking (ID: {id}) has been COMPLETED. Thank you for choosing us! Please rate your experience here: https://jrjc.vercel.app/compose-review';
                emailSubject = 'Booking Completed';
                emailBodyTemplate = `
                    <p>Your booking (ID: {id}) has been <strong>COMPLETED</strong>.</p>
                    <p>Thank you for choosing us!</p>
                    <p>We would love to hear your feedback:</p>
                    <p>
                        <a href="https://jrjc.vercel.app/compose-review" style="background-color: #1E4A36; color: #F4EFE6; padding: 12px 22px; text-decoration: none; border-radius: 4px; font-weight: 500; display: inline-block;">Rate your experience</a>
                    </p>
                    <p style="font-size: 12px; color: #5E574C;">Or click here: https://jrjc.vercel.app/compose-review</p>
                `;

                const { dateReturned, additionalFees, totalPayment, paymentStatus, additionalHours } = payload ?? {};
                if (!dateReturned || additionalFees === undefined || totalPayment === undefined || !paymentStatus || additionalHours === undefined) {
                    const results = bookingIds.map((bookingId) => ({
                        success: false,
                        bookingId,
                        error: 'Missing finish booking details in payload',
                    }));
                    return NextResponse.json({ results });
                }

                bookingDetailsUpdate = {
                    Booking_Status_ID: statusId,
                    date_returned: dateReturned,
                    additional_hours: additionalHours,
                };
                break;
            }

            case 'cancel':
                statusId = 5;
                smsTemplate = smsTemplates['booking_cancelled_by_admin'] || 'Hi {name}, your booking (ID: {id}) has been CANCELLED by the admin. Please contact us if this is a mistake.';
                emailSubject = 'Booking Cancelled';
                emailBodyTemplate = `<p>Your booking (ID: {id}) has been <strong>CANCELLED</strong> by the admin. Please contact us if this is a mistake.</p>`;
                bookingDetailsUpdate = { Booking_Status_ID: statusId };
                break;

            default:
                return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

        if (action === 'finish') {
            const { additionalFees, totalPayment, paymentStatus } = payload;
            const results = await runInChunks(bookingIds, NOTIFICATION_BATCH_SIZE, async (bookingId) => {
                const { data: updatedBooking, error: updateError } = await supabaseAdmin
                    .from('Booking_Details')
                    .update(bookingDetailsUpdate)
                    .eq('Booking_ID', bookingId)
                    .select(`
                        Booking_ID,
                        Payment_Details_ID,
                        Notification_Preference,
                        Customer (Contact_Number, First_Name, Email)
                    `)
                    .single();

                if (updateError || !updatedBooking) {
                    return { success: false, bookingId, error: updateError?.message || 'Booking not found' };
                }

                if (!updatedBooking.Payment_Details_ID) {
                    return { success: false, bookingId, error: 'Payment_Details_ID not found for booking' };
                }

                const { error: updatePaymentError } = await supabaseAdmin
                    .from('Payment_Details')
                    .update({
                        additional_fees: additionalFees,
                        total_payment: totalPayment,
                        payment_status: paymentStatus,
                    })
                    .eq('Payment_ID', updatedBooking.Payment_Details_ID);

                if (updatePaymentError) {
                    return { success: false, bookingId, error: updatePaymentError.message };
                }

                await sendBookingNotifications(updatedBooking, smsTemplate, emailSubject, emailBodyTemplate);
                return { success: true, bookingId };
            });

            return NextResponse.json({ results });
        }

        const { error: bulkUpdateError } = await supabaseAdmin
            .from('Booking_Details')
            .update(bookingDetailsUpdate)
            .in('Booking_ID', bookingIds);

        if (bulkUpdateError) {
            const results = bookingIds.map((bookingId) => ({
                success: false,
                bookingId,
                error: bulkUpdateError.message,
            }));
            return NextResponse.json({ results });
        }

        const { data: bookingsData, error: fetchError } = await supabaseAdmin
            .from('Booking_Details')
            .select(`
                Booking_ID,
                Notification_Preference,
                Customer (Contact_Number, First_Name, Email)
            `)
            .in('Booking_ID', bookingIds);

        if (fetchError) {
            console.error('Failed to fetch updated bookings for notification:', fetchError);
        } else if (bookingsData && bookingsData.length > 0) {
            await runInChunks(bookingsData, NOTIFICATION_BATCH_SIZE, (bookingData) =>
                sendBookingNotifications(bookingData, smsTemplate, emailSubject, emailBodyTemplate)
            );
        }

        const results = bookingIds.map((bookingId) => ({ success: true, bookingId }));
        return NextResponse.json({ results });
    } catch (error: any) {
        console.error('Admin Booking Status Update Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
