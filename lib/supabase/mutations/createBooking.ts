export const createBooking = async (bookingData: any) => {
  const response = await fetch('/api/bookings/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bookingData),
  });

  let data: any = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response handled by status check below
  }

  if (!response.ok) {
    throw new Error(data?.error || 'Failed to create booking');
  }

  return data;
};