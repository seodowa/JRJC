

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."calculate_additional_hours"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW."date_returned" IS NOT NULL AND NEW."date_returned" > NEW."Booking_End_Date_Time" THEN
    NEW."additional_hours" = CEIL(EXTRACT(EPOCH FROM (NEW."date_returned" - NEW."Booking_End_Date_Time")) / 3600);
  ELSE
    NEW."additional_hours" = 0;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."calculate_additional_hours"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_new_booking"("p_customer_id" bigint, "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone, "p_model_id" bigint, "p_duration" integer, "p_chauffer" boolean, "p_location" "text", "p_notification_preference" "text", "p_booking_fee" numeric, "p_initial_total_payment" numeric, "p_bf_reference_number" "text", "p_valid_id_path" "text" DEFAULT NULL::"text", "p_booking_status_id" bigint DEFAULT 1) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  v_payment_id BIGINT;
  v_booking_record RECORD;
BEGIN
  -- 1. Insert Payment
  INSERT INTO "Payment_Details" (
    booking_fee,
    initial_total_payment,
    bf_reference_number,
    payment_status
  ) VALUES (
    p_booking_fee,
    p_initial_total_payment,
    p_bf_reference_number,
    'Not Paid'
  ) RETURNING "Payment_ID" INTO v_payment_id;

  -- 2. Insert Booking
  INSERT INTO "Booking_Details" (
    "Customer_ID",
    "Booking_Start_Date_Time",
    "Booking_End_Date_Time",
    "Model_ID",
    "Duration",
    "Chauffer",
    "Location",
    "Notification_Preference",
    "Payment_Details_ID",
    "valid_id_path",
    "Booking_Status_ID"
  ) VALUES (
    p_customer_id,
    p_start_date,
    p_end_date,
    p_model_id,
    p_duration,
    p_chauffer,
    p_location,
    p_notification_preference,
    v_payment_id,
    p_valid_id_path,
    COALESCE(p_booking_status_id, 1)
  ) RETURNING * INTO v_booking_record;

  RETURN to_jsonb(v_booking_record);
END;
$$;


ALTER FUNCTION "public"."create_new_booking"("p_customer_id" bigint, "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone, "p_model_id" bigint, "p_duration" integer, "p_chauffer" boolean, "p_location" "text", "p_notification_preference" "text", "p_booking_fee" numeric, "p_initial_total_payment" numeric, "p_bf_reference_number" "text", "p_valid_id_path" "text", "p_booking_status_id" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_role_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  -- Set the role_last_changed_at to the current time
  NEW.role_last_changed_at = NOW();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_role_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_bookings"("search_term" "text") RETURNS TABLE("booking_id" "uuid", "start_date" timestamp without time zone, "end_date" timestamp without time zone, "duration" bigint, "location" "text", "date_created" timestamp with time zone, "customer_name" "text", "car_model" "text", "status" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$BEGIN
    RETURN QUERY
    SELECT
        bd."Booking_ID",
        bd."Booking_Start_Date_Time",
        bd."Booking_End_Date_Time",
        bd."Duration",
        bd."Location",
        bd.date_created,
        (c."First_Name" || ' ' || c."Last_Name" || COALESCE(' ' || c."Suffix", ''))::text AS customer_name,
        cm."Model_Name"::text,
        bs."Name"::text
    FROM
        public."Booking_Details" bd
    LEFT JOIN
        public."Customer" c ON bd."Customer_ID" = c."Customer_ID"
    LEFT JOIN
        public."Car_Models" cm ON bd."Model_ID" = cm."Model_ID"
    LEFT JOIN
        public."Booking_Status" bs ON bd."Booking_Status_ID" = bs."Booking_Status_ID"
    WHERE
        search_term IS NULL OR search_term = '' OR
        bd."Booking_ID"::text ILIKE '%' || search_term || '%' OR
        c."First_Name" ILIKE '%' || search_term || '%' OR
        c."Last_Name" ILIKE '%' || search_term || '%'
    ORDER BY
        bd."Booking_Start_Date_Time" DESC;
END;$$;


ALTER FUNCTION "public"."search_bookings"("search_term" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."Car_Models" (
    "Model_ID" bigint NOT NULL,
    "Model_Name" character varying NOT NULL,
    "Transmission_ID" bigint NOT NULL,
    "Manufacturer_ID" bigint NOT NULL,
    "Fuel_Type_ID" bigint NOT NULL,
    "Year_Model" bigint NOT NULL,
    "Number_Of_Seats" smallint NOT NULL,
    "image" "text",
    "color_code" character varying,
    "is_deleted" boolean DEFAULT false NOT NULL,
    "status_id" integer DEFAULT 1,
    "Car_Class_FK" integer
);


ALTER TABLE "public"."Car_Models" OWNER TO "postgres";


COMMENT ON COLUMN "public"."Car_Models"."image" IS 'car image';



COMMENT ON COLUMN "public"."Car_Models"."is_deleted" IS 'Soft Deletion of car';



COMMENT ON COLUMN "public"."Car_Models"."status_id" IS 'status_id of cars';



CREATE OR REPLACE FUNCTION "public"."search_cars"("search_term" "text") RETURNS SETOF "public"."Car_Models"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$BEGIN
    RETURN QUERY
    SELECT cm.*
    FROM public."Car_Models" AS cm
    LEFT JOIN public."Manufacturer" AS m ON cm."Manufacturer_ID" = m."Manufacturer_ID"
    WHERE
        (search_term IS NULL OR search_term = '' OR
        cm."Model_Name" ILIKE '%' || search_term || '%' OR
        m."Manufacturer_Name" ILIKE '%' || search_term || '%')
        AND cm.is_deleted = false;
END;$$;


ALTER FUNCTION "public"."search_cars"("search_term" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_car_class"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW."Number_Of_Seats" <= 5 THEN
    NEW."Car_Class_FK" = (SELECT "ID" FROM "Car_Class" WHERE "Class" = 'Small Car');
  ELSE
    NEW."Car_Class_FK" = (SELECT "ID" FROM "Car_Class" WHERE "Class" = 'Big Car');
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_car_class"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_car_model_status"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
DECLARE
  existing_ongoing_booking uuid;
BEGIN
  -- Only act when Booking_Status_ID changed
  IF NEW."Booking_Status_ID" IS DISTINCT FROM OLD."Booking_Status_ID" THEN

    -- Acquire row-level lock on the car model to serialize status changes
    PERFORM 1
    FROM public."Car_Models"
    WHERE "Model_ID" = NEW."Model_ID"
    FOR UPDATE;

    -- If moving into ongoing (3)
    IF NEW."Booking_Status_ID" = 3 THEN
      SELECT "Booking_ID"
      INTO existing_ongoing_booking
      FROM public."Booking_Details"
      WHERE "Model_ID" = NEW."Model_ID"
        AND "Booking_Status_ID" = 3
        AND "Booking_ID" != NEW."Booking_ID"
      LIMIT 1;

      IF existing_ongoing_booking IS NOT NULL THEN
        RAISE EXCEPTION 'Car model % already has an ongoing booking %', NEW."Model_ID", existing_ongoing_booking;
      END IF;

      UPDATE public."Car_Models"
      SET status_id = 2
      WHERE "Model_ID" = NEW."Model_ID";

    -- If leaving ongoing
    ELSIF OLD."Booking_Status_ID" = 3 AND NEW."Booking_Status_ID" != 3 THEN
      -- Only set to parked if no other ongoing booking exists
      SELECT "Booking_ID"
      INTO existing_ongoing_booking
      FROM public."Booking_Details"
      WHERE "Model_ID" = NEW."Model_ID"
        AND "Booking_Status_ID" = 3
        AND "Booking_ID" != NEW."Booking_ID"
      LIMIT 1;

      IF existing_ongoing_booking IS NULL THEN
        UPDATE public."Car_Models"
        SET status_id = 1
        WHERE "Model_ID" = NEW."Model_ID";
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_car_model_status"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."Account_Type" (
    "id" bigint NOT NULL,
    "type" "text" NOT NULL
);


ALTER TABLE "public"."Account_Type" OWNER TO "postgres";


ALTER TABLE "public"."Account_Type" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Account_Type_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Accounts" (
    "ID" bigint NOT NULL,
    "Username" character varying NOT NULL,
    "Password" character varying,
    "Account_Type" bigint,
    "Email" "text" NOT NULL,
    "verification_token" "text" DEFAULT ''::"text",
    "verification_token_expires_at" timestamp with time zone,
    "profile_image" "text",
    "role_last_changed_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."Accounts" OWNER TO "postgres";


ALTER TABLE "public"."Accounts" ALTER COLUMN "ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Accounts_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Booking_Details" (
    "Booking_ID" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "Customer_ID" bigint NOT NULL,
    "Booking_Start_Date_Time" timestamp without time zone,
    "Booking_End_Date_Time" timestamp without time zone,
    "Model_ID" bigint,
    "Duration" bigint,
    "Chauffer" boolean,
    "Booking_Status_ID" bigint,
    "Location" "text",
    "date_created" timestamp with time zone DEFAULT "now"(),
    "reminder_sent" boolean DEFAULT false,
    "Notification_Preference" "text",
    "additional_hours" numeric,
    "date_returned" timestamp with time zone,
    "Payment_Details_ID" integer,
    "cancellation_otp" "text",
    "cancellation_otp_expiry" timestamp with time zone,
    "valid_id_path" "text"
);


ALTER TABLE "public"."Booking_Details" OWNER TO "postgres";


COMMENT ON COLUMN "public"."Booking_Details"."Location" IS 'location of travel';



COMMENT ON COLUMN "public"."Booking_Details"."date_created" IS 'When the booking was created';



CREATE TABLE IF NOT EXISTS "public"."Booking_Status" (
    "Booking_Status_ID" bigint NOT NULL,
    "Name" character varying NOT NULL
);


ALTER TABLE "public"."Booking_Status" OWNER TO "postgres";


ALTER TABLE "public"."Booking_Status" ALTER COLUMN "Booking_Status_ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Booking_Status_Booking_Status_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Car_Class" (
    "ID" integer NOT NULL,
    "Class" "text" NOT NULL
);


ALTER TABLE "public"."Car_Class" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."Car_Class_ID_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."Car_Class_ID_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."Car_Class_ID_seq" OWNED BY "public"."Car_Class"."ID";



ALTER TABLE "public"."Car_Models" ALTER COLUMN "Model_ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Car_Models_Model_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Car_Pricing" (
    "id" bigint NOT NULL,
    "Car_ID" bigint NOT NULL,
    "Location_ID" bigint NOT NULL,
    "Price_12_Hours" bigint,
    "Price_24_Hours" bigint
);


ALTER TABLE "public"."Car_Pricing" OWNER TO "postgres";


COMMENT ON TABLE "public"."Car_Pricing" IS 'pricing of each car based on location and duration';



ALTER TABLE "public"."Car_Pricing" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Car_Pricing_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Car_Status" (
    "id" integer NOT NULL,
    "status" "text" NOT NULL
);


ALTER TABLE "public"."Car_Status" OWNER TO "postgres";


COMMENT ON TABLE "public"."Car_Status" IS 'Status of the cars';



ALTER TABLE "public"."Car_Status" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Car_Status_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Customer" (
    "Customer_ID" bigint NOT NULL,
    "First_Name" character varying NOT NULL,
    "Last_Name" character varying,
    "Suffix" character varying,
    "Email" character varying,
    "Contact_Number" character varying
);


ALTER TABLE "public"."Customer" OWNER TO "postgres";


ALTER TABLE "public"."Customer" ALTER COLUMN "Customer_ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Customer_Customer_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Fuel_Types" (
    "Fuel_Type_ID" bigint NOT NULL,
    "Fuel" character varying NOT NULL
);


ALTER TABLE "public"."Fuel_Types" OWNER TO "postgres";


ALTER TABLE "public"."Fuel_Types" ALTER COLUMN "Fuel_Type_ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Fuel_Types_Fuel_Type_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Late_Fees" (
    "ID" integer NOT NULL,
    "value" numeric NOT NULL,
    "Car_Class_FK" integer
);


ALTER TABLE "public"."Late_Fees" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."Late_Fees_ID_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."Late_Fees_ID_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."Late_Fees_ID_seq" OWNED BY "public"."Late_Fees"."ID";



CREATE TABLE IF NOT EXISTS "public"."Location" (
    "id" bigint NOT NULL,
    "location_name" "text"
);


ALTER TABLE "public"."Location" OWNER TO "postgres";


ALTER TABLE "public"."Location" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Locations_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Manufacturer" (
    "Manufacturer_ID" bigint NOT NULL,
    "Manufacturer_Name" character varying NOT NULL
);


ALTER TABLE "public"."Manufacturer" OWNER TO "postgres";


ALTER TABLE "public"."Manufacturer" ALTER COLUMN "Manufacturer_ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Manufacturer_Manufacturer_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Payment_Details" (
    "Payment_ID" integer NOT NULL,
    "booking_fee" numeric DEFAULT 0,
    "initial_total_payment" numeric DEFAULT 0,
    "additional_fees" numeric DEFAULT 0,
    "total_payment" numeric,
    "payment_status" "text" DEFAULT 'Not Paid'::"text",
    "bf_reference_number" "text"
);


ALTER TABLE "public"."Payment_Details" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."Payment_Details_Payment_ID_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."Payment_Details_Payment_ID_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."Payment_Details_Payment_ID_seq" OWNED BY "public"."Payment_Details"."Payment_ID";



CREATE TABLE IF NOT EXISTS "public"."Reviews" (
    "id" bigint NOT NULL,
    "created_at" "date" NOT NULL,
    "user_name" "text" NOT NULL,
    "rating" smallint NOT NULL,
    "title" "text" NOT NULL,
    "comment" "text" NOT NULL,
    "car_id" bigint,
    "helpful_count" bigint DEFAULT '0'::bigint NOT NULL,
    CONSTRAINT "Reviews_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."Reviews" OWNER TO "postgres";


ALTER TABLE "public"."Reviews" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Reviews_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."Transmission_Types" (
    "Transmission_ID" bigint NOT NULL,
    "Name" character varying NOT NULL
);


ALTER TABLE "public"."Transmission_Types" OWNER TO "postgres";


ALTER TABLE "public"."Transmission_Types" ALTER COLUMN "Transmission_ID" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."Transmission_Types_Transmission_ID_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."cms_content" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "section" "text" NOT NULL,
    "key" "text" NOT NULL,
    "value" "text",
    "image_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."cms_content" OWNER TO "postgres";


ALTER TABLE ONLY "public"."Car_Class" ALTER COLUMN "ID" SET DEFAULT "nextval"('"public"."Car_Class_ID_seq"'::"regclass");



ALTER TABLE ONLY "public"."Late_Fees" ALTER COLUMN "ID" SET DEFAULT "nextval"('"public"."Late_Fees_ID_seq"'::"regclass");



ALTER TABLE ONLY "public"."Payment_Details" ALTER COLUMN "Payment_ID" SET DEFAULT "nextval"('"public"."Payment_Details_Payment_ID_seq"'::"regclass");



ALTER TABLE ONLY "public"."Account_Type"
    ADD CONSTRAINT "Account_Type_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."Accounts"
    ADD CONSTRAINT "Accounts_Username_key" UNIQUE ("Username");



ALTER TABLE ONLY "public"."Accounts"
    ADD CONSTRAINT "Accounts_pkey" PRIMARY KEY ("ID");



ALTER TABLE ONLY "public"."Accounts"
    ADD CONSTRAINT "Accounts_user_email_key" UNIQUE ("Email");



ALTER TABLE ONLY "public"."Accounts"
    ADD CONSTRAINT "Accounts_verification_token_key" UNIQUE ("verification_token");



ALTER TABLE ONLY "public"."Booking_Details"
    ADD CONSTRAINT "Booking_Details_pkey" PRIMARY KEY ("Booking_ID");



ALTER TABLE ONLY "public"."Booking_Status"
    ADD CONSTRAINT "Booking_Status_pkey" PRIMARY KEY ("Booking_Status_ID");



ALTER TABLE ONLY "public"."Car_Class"
    ADD CONSTRAINT "Car_Class_pkey" PRIMARY KEY ("ID");



ALTER TABLE ONLY "public"."Car_Models"
    ADD CONSTRAINT "Car_Models_pkey" PRIMARY KEY ("Model_ID");



ALTER TABLE ONLY "public"."Car_Pricing"
    ADD CONSTRAINT "Car_Pricing_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."Car_Status"
    ADD CONSTRAINT "Car_Status_id_key" UNIQUE ("id");



ALTER TABLE ONLY "public"."Car_Status"
    ADD CONSTRAINT "Car_Status_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."Car_Status"
    ADD CONSTRAINT "Car_Status_status_key" UNIQUE ("status");



ALTER TABLE ONLY "public"."Customer"
    ADD CONSTRAINT "Customer_pkey" PRIMARY KEY ("Customer_ID");



ALTER TABLE ONLY "public"."Fuel_Types"
    ADD CONSTRAINT "Fuel_Types_pkey" PRIMARY KEY ("Fuel_Type_ID");



ALTER TABLE ONLY "public"."Late_Fees"
    ADD CONSTRAINT "Late_Fees_pkey" PRIMARY KEY ("ID");



ALTER TABLE ONLY "public"."Location"
    ADD CONSTRAINT "Locations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."Manufacturer"
    ADD CONSTRAINT "Manufacturer_pkey" PRIMARY KEY ("Manufacturer_ID");



ALTER TABLE ONLY "public"."Payment_Details"
    ADD CONSTRAINT "Payment_Details_pkey" PRIMARY KEY ("Payment_ID");



ALTER TABLE ONLY "public"."Reviews"
    ADD CONSTRAINT "Reviews_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."Transmission_Types"
    ADD CONSTRAINT "Transmission_Types_pkey" PRIMARY KEY ("Transmission_ID");



ALTER TABLE ONLY "public"."cms_content"
    ADD CONSTRAINT "cms_content_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cms_content"
    ADD CONSTRAINT "cms_content_section_key_key" UNIQUE ("section", "key");



CREATE INDEX "idx_booking_details_model_status" ON "public"."Booking_Details" USING "btree" ("Model_ID", "Booking_Status_ID");



CREATE INDEX "idx_car_id" ON "public"."Car_Pricing" USING "btree" ("Car_ID");



CREATE OR REPLACE TRIGGER "car_model_status_trigger" AFTER UPDATE ON "public"."Booking_Details" FOR EACH ROW WHEN (("old"."Booking_Status_ID" IS DISTINCT FROM "new"."Booking_Status_ID")) EXECUTE FUNCTION "public"."update_car_model_status"();



CREATE OR REPLACE TRIGGER "on_role_update" BEFORE UPDATE ON "public"."Accounts" FOR EACH ROW WHEN (("old"."Account_Type" IS DISTINCT FROM "new"."Account_Type")) EXECUTE FUNCTION "public"."handle_role_change"();



CREATE OR REPLACE TRIGGER "trigger_calculate_late_fees" BEFORE UPDATE OF "date_returned" ON "public"."Booking_Details" FOR EACH ROW EXECUTE FUNCTION "public"."calculate_additional_hours"();



CREATE OR REPLACE TRIGGER "trigger_set_car_class" BEFORE INSERT OR UPDATE OF "Number_Of_Seats" ON "public"."Car_Models" FOR EACH ROW EXECUTE FUNCTION "public"."set_car_class"();



ALTER TABLE ONLY "public"."Booking_Details"
    ADD CONSTRAINT "Booking_Details_Booking_Status_ID_fkey" FOREIGN KEY ("Booking_Status_ID") REFERENCES "public"."Booking_Status"("Booking_Status_ID");



ALTER TABLE ONLY "public"."Booking_Details"
    ADD CONSTRAINT "Booking_Details_Customer_ID_fkey" FOREIGN KEY ("Customer_ID") REFERENCES "public"."Customer"("Customer_ID");



ALTER TABLE ONLY "public"."Booking_Details"
    ADD CONSTRAINT "Booking_Details_Model_ID_fkey" FOREIGN KEY ("Model_ID") REFERENCES "public"."Car_Models"("Model_ID");



ALTER TABLE ONLY "public"."Booking_Details"
    ADD CONSTRAINT "Booking_Details_Payment_Details_ID_fkey" FOREIGN KEY ("Payment_Details_ID") REFERENCES "public"."Payment_Details"("Payment_ID");



ALTER TABLE ONLY "public"."Car_Models"
    ADD CONSTRAINT "Car_Models_Car_Class_FK_fkey" FOREIGN KEY ("Car_Class_FK") REFERENCES "public"."Car_Class"("ID");



ALTER TABLE ONLY "public"."Car_Models"
    ADD CONSTRAINT "Car_Models_Fuel_Type_ID_fkey" FOREIGN KEY ("Fuel_Type_ID") REFERENCES "public"."Fuel_Types"("Fuel_Type_ID");



ALTER TABLE ONLY "public"."Car_Models"
    ADD CONSTRAINT "Car_Models_Manufacturer_ID_fkey" FOREIGN KEY ("Manufacturer_ID") REFERENCES "public"."Manufacturer"("Manufacturer_ID");



ALTER TABLE ONLY "public"."Car_Models"
    ADD CONSTRAINT "Car_Models_Transmission_ID_fkey" FOREIGN KEY ("Transmission_ID") REFERENCES "public"."Transmission_Types"("Transmission_ID");



ALTER TABLE ONLY "public"."Car_Models"
    ADD CONSTRAINT "Car_Models_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "public"."Car_Status"("id");



ALTER TABLE ONLY "public"."Car_Pricing"
    ADD CONSTRAINT "Car_Pricing_Car_ID_fkey" FOREIGN KEY ("Car_ID") REFERENCES "public"."Car_Models"("Model_ID") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."Car_Pricing"
    ADD CONSTRAINT "Car_Pricing_Location_ID_fkey" FOREIGN KEY ("Location_ID") REFERENCES "public"."Location"("id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."Late_Fees"
    ADD CONSTRAINT "Late_Fees_Car_Class_FK_fkey" FOREIGN KEY ("Car_Class_FK") REFERENCES "public"."Car_Class"("ID");



ALTER TABLE ONLY "public"."Reviews"
    ADD CONSTRAINT "Reviews_car_id_fkey" FOREIGN KEY ("car_id") REFERENCES "public"."Car_Models"("Model_ID") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."Accounts"
    ADD CONSTRAINT "fk_accounts_account_type" FOREIGN KEY ("Account_Type") REFERENCES "public"."Account_Type"("id");



CREATE POLICY "ALLOW PUBLIC INSERT" ON "public"."Reviews" FOR INSERT WITH CHECK (true);



ALTER TABLE "public"."Account_Type" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Accounts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Allow all customer operations" ON "public"."Customer" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for authenticated users" ON "public"."Booking_Details" USING (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL));



CREATE POLICY "Allow all for authenticated users" ON "public"."Booking_Status" USING (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL));



CREATE POLICY "Allow all for authenticated users" ON "public"."Customer" USING (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL));



CREATE POLICY "Allow customers to view their own payments" ON "public"."Payment_Details" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."Booking_Details"
  WHERE (("Booking_Details"."Payment_Details_ID" = "Payment_Details"."Payment_ID") AND ("Booking_Details"."Customer_ID" = ((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text"))::bigint)))));



CREATE POLICY "Allow public read access" ON "public"."Account_Type" FOR SELECT USING (true);



CREATE POLICY "Allow public read access" ON "public"."cms_content" FOR SELECT USING (true);



CREATE POLICY "Allow public read access on Car_Class" ON "public"."Car_Class" FOR SELECT USING (true);



CREATE POLICY "Allow public read access on Late_Fees" ON "public"."Late_Fees" FOR SELECT USING (true);



ALTER TABLE "public"."Booking_Details" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Booking_Status" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "CarModels_auth_all" ON "public"."Car_Models" TO "authenticated" USING (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL)) WITH CHECK (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL));



CREATE POLICY "CarModels_public_select" ON "public"."Car_Models" FOR SELECT USING (true);



CREATE POLICY "CarStatus_auth_all" ON "public"."Car_Status" TO "authenticated" USING (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL)) WITH CHECK (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL));



CREATE POLICY "CarStatus_public_select" ON "public"."Car_Status" FOR SELECT USING (true);



ALTER TABLE "public"."Car_Class" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Car_Models" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Car_Pricing" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Car_Status" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Customer" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Enable public read access" ON "public"."Booking_Details" FOR SELECT USING (true);



CREATE POLICY "Enable read access for all users" ON "public"."Booking_Status" FOR SELECT USING (true);



CREATE POLICY "Enable read access for all users" ON "public"."Location" FOR SELECT USING (true);



CREATE POLICY "Enable read access for all users" ON "public"."Manufacturer" FOR SELECT USING (true);



CREATE POLICY "Enable read access for all users" ON "public"."Reviews" FOR SELECT USING (true);



ALTER TABLE "public"."Fuel_Types" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Late_Fees" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Location" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Manufacturer" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Payment_Details" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Policy with security definer functions" ON "public"."Manufacturer" USING (((("current_setting"('request.jwt.claims'::"text", true))::"jsonb" ->> 'user_id'::"text") IS NOT NULL));



ALTER TABLE "public"."Reviews" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."Transmission_Types" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Update columns " ON "public"."Reviews" FOR UPDATE USING (true);



CREATE POLICY "allow public view" ON "public"."Transmission_Types" FOR SELECT USING (true);



CREATE POLICY "allow_public_signup" ON "public"."Accounts" FOR INSERT WITH CHECK (true);



CREATE POLICY "allow_public_username_check" ON "public"."Accounts" FOR SELECT USING (true);



ALTER TABLE "public"."cms_content" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "public view" ON "public"."Car_Pricing" FOR SELECT USING (true);



CREATE POLICY "public view" ON "public"."Fuel_Types" FOR SELECT USING (true);



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."calculate_additional_hours"() TO "anon";
GRANT ALL ON FUNCTION "public"."calculate_additional_hours"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."calculate_additional_hours"() TO "service_role";



GRANT ALL ON FUNCTION "public"."create_new_booking"("p_customer_id" bigint, "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone, "p_model_id" bigint, "p_duration" integer, "p_chauffer" boolean, "p_location" "text", "p_notification_preference" "text", "p_booking_fee" numeric, "p_initial_total_payment" numeric, "p_bf_reference_number" "text", "p_valid_id_path" "text", "p_booking_status_id" bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."create_new_booking"("p_customer_id" bigint, "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone, "p_model_id" bigint, "p_duration" integer, "p_chauffer" boolean, "p_location" "text", "p_notification_preference" "text", "p_booking_fee" numeric, "p_initial_total_payment" numeric, "p_bf_reference_number" "text", "p_valid_id_path" "text", "p_booking_status_id" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_new_booking"("p_customer_id" bigint, "p_start_date" timestamp with time zone, "p_end_date" timestamp with time zone, "p_model_id" bigint, "p_duration" integer, "p_chauffer" boolean, "p_location" "text", "p_notification_preference" "text", "p_booking_fee" numeric, "p_initial_total_payment" numeric, "p_bf_reference_number" "text", "p_valid_id_path" "text", "p_booking_status_id" bigint) TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_role_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_role_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_role_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."search_bookings"("search_term" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."search_bookings"("search_term" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."search_bookings"("search_term" "text") TO "service_role";



GRANT ALL ON TABLE "public"."Car_Models" TO "anon";
GRANT ALL ON TABLE "public"."Car_Models" TO "authenticated";
GRANT ALL ON TABLE "public"."Car_Models" TO "service_role";



GRANT ALL ON FUNCTION "public"."search_cars"("search_term" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."search_cars"("search_term" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."search_cars"("search_term" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_car_class"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_car_class"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_car_class"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_car_model_status"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_car_model_status"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_car_model_status"() TO "service_role";



GRANT ALL ON TABLE "public"."Account_Type" TO "anon";
GRANT ALL ON TABLE "public"."Account_Type" TO "authenticated";
GRANT ALL ON TABLE "public"."Account_Type" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Account_Type_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Account_Type_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Account_Type_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Accounts" TO "anon";
GRANT ALL ON TABLE "public"."Accounts" TO "authenticated";
GRANT ALL ON TABLE "public"."Accounts" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Accounts_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Accounts_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Accounts_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Booking_Details" TO "anon";
GRANT ALL ON TABLE "public"."Booking_Details" TO "authenticated";
GRANT ALL ON TABLE "public"."Booking_Details" TO "service_role";



GRANT ALL ON TABLE "public"."Booking_Status" TO "anon";
GRANT ALL ON TABLE "public"."Booking_Status" TO "authenticated";
GRANT ALL ON TABLE "public"."Booking_Status" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Booking_Status_Booking_Status_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Booking_Status_Booking_Status_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Booking_Status_Booking_Status_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Car_Class" TO "anon";
GRANT ALL ON TABLE "public"."Car_Class" TO "authenticated";
GRANT ALL ON TABLE "public"."Car_Class" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Car_Class_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Car_Class_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Car_Class_ID_seq" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Car_Models_Model_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Car_Models_Model_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Car_Models_Model_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Car_Pricing" TO "anon";
GRANT ALL ON TABLE "public"."Car_Pricing" TO "authenticated";
GRANT ALL ON TABLE "public"."Car_Pricing" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Car_Pricing_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Car_Pricing_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Car_Pricing_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Car_Status" TO "anon";
GRANT ALL ON TABLE "public"."Car_Status" TO "authenticated";
GRANT ALL ON TABLE "public"."Car_Status" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Car_Status_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Car_Status_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Car_Status_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Customer" TO "anon";
GRANT ALL ON TABLE "public"."Customer" TO "authenticated";
GRANT ALL ON TABLE "public"."Customer" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Customer_Customer_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Customer_Customer_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Customer_Customer_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Fuel_Types" TO "anon";
GRANT ALL ON TABLE "public"."Fuel_Types" TO "authenticated";
GRANT ALL ON TABLE "public"."Fuel_Types" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Fuel_Types_Fuel_Type_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Fuel_Types_Fuel_Type_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Fuel_Types_Fuel_Type_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Late_Fees" TO "anon";
GRANT ALL ON TABLE "public"."Late_Fees" TO "authenticated";
GRANT ALL ON TABLE "public"."Late_Fees" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Late_Fees_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Late_Fees_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Late_Fees_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Location" TO "anon";
GRANT ALL ON TABLE "public"."Location" TO "authenticated";
GRANT ALL ON TABLE "public"."Location" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Locations_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Locations_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Locations_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Manufacturer" TO "anon";
GRANT ALL ON TABLE "public"."Manufacturer" TO "authenticated";
GRANT ALL ON TABLE "public"."Manufacturer" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Manufacturer_Manufacturer_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Manufacturer_Manufacturer_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Manufacturer_Manufacturer_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Payment_Details" TO "anon";
GRANT ALL ON TABLE "public"."Payment_Details" TO "authenticated";
GRANT ALL ON TABLE "public"."Payment_Details" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Payment_Details_Payment_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Payment_Details_Payment_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Payment_Details_Payment_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Reviews" TO "anon";
GRANT ALL ON TABLE "public"."Reviews" TO "authenticated";
GRANT ALL ON TABLE "public"."Reviews" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Reviews_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Reviews_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Reviews_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."Transmission_Types" TO "anon";
GRANT ALL ON TABLE "public"."Transmission_Types" TO "authenticated";
GRANT ALL ON TABLE "public"."Transmission_Types" TO "service_role";



GRANT ALL ON SEQUENCE "public"."Transmission_Types_Transmission_ID_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."Transmission_Types_Transmission_ID_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."Transmission_Types_Transmission_ID_seq" TO "service_role";



GRANT ALL ON TABLE "public"."cms_content" TO "anon";
GRANT ALL ON TABLE "public"."cms_content" TO "authenticated";
GRANT ALL ON TABLE "public"."cms_content" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";






