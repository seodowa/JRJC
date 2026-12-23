BEGIN;

SET LOCAL search_path TO public, extensions;

SELECT plan(13);

-- Seed throwaway rows as postgres (admin)
INSERT INTO public."Accounts" ("Username", "Email")
VALUES ('pgtap_test_user', 'pgtap@example.com');

INSERT INTO public."Customer" ("Customer_ID", "First_Name", "Last_Name", "Email", "Contact_Number")
VALUES (999999, 'Test', 'Customer', 'cust@example.com', '09170000000');

INSERT INTO public."Booking_Status" ("Booking_Status_ID", "Name")
VALUES (1, 'Pending')
ON CONFLICT DO NOTHING;

INSERT INTO public."Booking_Details" (
  "Booking_ID",
  "Customer_ID",
  "Booking_Start_Date_Time",
  "Booking_End_Date_Time",
  "Booking_Status_ID",
  "cancellation_otp",
  "valid_id_path"
)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  999999,
  NOW(),
  NOW() + INTERVAL '12 hours',
  1,
  'secret-otp-hash',
  'bookings/secret-id.png'
);

INSERT INTO public."Reviews" (id, created_at, user_name, rating, title, comment, helpful_count)
VALUES (999999, CURRENT_DATE, 'Test User', 5, 'Test', 'Test comment', 0);

-- View column checks (as postgres)
SELECT hasnt_column(
  'public',
  'booking_availability',
  'cancellation_otp',
  'booking_availability does not expose cancellation_otp'
);

SELECT hasnt_column(
  'public',
  'booking_availability',
  'valid_id_path',
  'booking_availability does not expose valid_id_path'
);

-- Switch to anon role (what the browser uses)
SET LOCAL ROLE anon;

SELECT is(
  public.check_username_exists('pgtap_test_user'),
  true,
  'check_username_exists returns true for existing user'
);

SELECT is(
  public.check_username_exists('nonexistent_test_user'),
  false,
  'check_username_exists returns false for unknown user'
);

SELECT is(
  public.increment_review_helpful(999999),
  1::bigint,
  'increment_review_helpful increments from 0 to 1'
);

SELECT is(
  public.increment_review_helpful(999999),
  2::bigint,
  'increment_review_helpful increments from 1 to 2'
);

SELECT is(
  (SELECT helpful_count FROM public."Reviews" WHERE id = 999999),
  2::bigint,
  'anon can SELECT Reviews and see updated helpful_count'
);

SELECT is(
  (SELECT count(*)::int FROM public.booking_availability WHERE "Booking_ID" = '11111111-1111-1111-1111-111111111111'),
  1,
  'anon can SELECT seeded slot from booking_availability view'
);

SELECT is(
  (SELECT count(*)::int FROM public."Accounts"),
  0,
  'anon cannot SELECT Accounts'
);

SELECT is(
  (SELECT count(*)::int FROM public."Customer"),
  0,
  'anon cannot SELECT Customer'
);

SELECT is(
  (SELECT count(*)::int FROM public."Booking_Details"),
  0,
  'anon cannot SELECT Booking_Details'
);

SELECT throws_ok(
  $$INSERT INTO public."Accounts" ("Username", "Email") VALUES ('evil', 'evil@example.com')$$,
  '42501',
  NULL,
  'anon cannot INSERT into Accounts'
);

UPDATE public."Reviews" SET helpful_count = 999 WHERE id = 999999;

SELECT is(
  (SELECT helpful_count FROM public."Reviews" WHERE id = 999999),
  2::bigint,
  'anon cannot directly UPDATE Reviews'
);

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
