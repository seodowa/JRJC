BEGIN;

-- 1. public."Accounts"
ALTER TABLE public."Accounts" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS allow_public_username_check ON public."Accounts";
DROP POLICY IF EXISTS allow_public_signup ON public."Accounts";

CREATE OR REPLACE FUNCTION public.check_username_exists(p_username text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."Accounts"
    WHERE "Username" = p_username
  );
$$;

REVOKE ALL ON FUNCTION public.check_username_exists(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_username_exists(text) TO anon, authenticated;

-- 2. public."Customer"
ALTER TABLE public."Customer" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all customer operations" ON public."Customer";

-- 3. public."Booking_Details"
ALTER TABLE public."Booking_Details" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable public read access" ON public."Booking_Details";

-- Intentionally runs with view owner privileges (default security_invoker = false)
-- so anon/authenticated callers can check slot availability via these five non-PII
-- columns without granting direct SELECT access on public."Booking_Details".
CREATE OR REPLACE VIEW public.booking_availability AS
SELECT
  "Booking_ID",
  "Model_ID",
  "Booking_Start_Date_Time",
  "Booking_End_Date_Time",
  "Booking_Status_ID"
FROM public."Booking_Details";

REVOKE ALL ON public.booking_availability FROM PUBLIC;
GRANT SELECT ON public.booking_availability TO anon, authenticated;

-- 4. public."Reviews"
ALTER TABLE public."Reviews" ENABLE ROW LEVEL SECURITY;

-- Drop both trimmed and trailing-space variants (live DB currently has trailing space).
DROP POLICY IF EXISTS "Update columns " ON public."Reviews";
DROP POLICY IF EXISTS "Update columns" ON public."Reviews";

DROP POLICY IF EXISTS "Enable read access for all users" ON public."Reviews";
CREATE POLICY "Enable read access for all users"
  ON public."Reviews"
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE OR REPLACE FUNCTION public.increment_review_helpful(p_review_id bigint)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_count bigint;
BEGIN
  UPDATE public."Reviews"
  SET helpful_count = COALESCE(helpful_count, 0) + 1
  WHERE id = p_review_id
  RETURNING helpful_count INTO v_new_count;

  RETURN v_new_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_review_helpful(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_review_helpful(bigint) TO anon, authenticated;

COMMIT;
