-- Rules kept by the database itself, whatever the application does. Errors
-- start with "finance_" so that the application can recognise them.

-- ---------------------------------------------------------------------------
-- Never deleted
-- ---------------------------------------------------------------------------

CREATE FUNCTION "finance_no_delete"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'finance_immutable: a row of % cannot be deleted', TG_TABLE_NAME;
END $$;

CREATE TRIGGER "no_delete" BEFORE DELETE ON "Payment"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "FeeAdjustment"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "Expense"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "ExpenseProof"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "CancellationRequest"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "CashClosing"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "FinanceCounter"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_delete" BEFORE DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();

-- ---------------------------------------------------------------------------
-- Never changed, but for the columns named in the trigger
-- ---------------------------------------------------------------------------

CREATE FUNCTION "finance_no_update"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  -- TG_ARGV is null, not empty, when the trigger names no column.
  allowed CONSTANT TEXT[] := coalesce(TG_ARGV::text[], ARRAY[]::text[]);
BEGIN
  IF to_jsonb(NEW) - allowed IS DISTINCT FROM to_jsonb(OLD) - allowed THEN
    RAISE EXCEPTION 'finance_immutable: a row of % cannot be changed', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;

-- References emptied when a staff record or an account is deleted. The name is
-- in another column, which stays.
CREATE TRIGGER "no_update" BEFORE UPDATE ON "Payment"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_update"('recordedById');
CREATE TRIGGER "no_update" BEFORE UPDATE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_update"('actorUserId');
CREATE TRIGGER "no_update" BEFORE UPDATE ON "ExpenseProof"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_update"();
CREATE TRIGGER "no_update" BEFORE UPDATE ON "CashClosing"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_update"();

CREATE FUNCTION "finance_adjustment_update"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."withdrawnAt" IS NOT NULL OR NEW."withdrawnAt" IS NULL
    OR to_jsonb(NEW) - ARRAY['withdrawnAt', 'withdrawnByName']
      <> to_jsonb(OLD) - ARRAY['withdrawnAt', 'withdrawnByName'] THEN
    RAISE EXCEPTION 'finance_immutable: an adjustment can only be withdrawn, once';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "only_withdraw" BEFORE UPDATE ON "FeeAdjustment"
  FOR EACH ROW EXECUTE FUNCTION "finance_adjustment_update"();

CREATE FUNCTION "finance_counter_update"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."last" <= OLD."last" OR to_jsonb(NEW) - 'last' <> to_jsonb(OLD) - 'last' THEN
    RAISE EXCEPTION 'finance_immutable: a counter only goes up';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "only_up" BEFORE UPDATE ON "FinanceCounter"
  FOR EACH ROW EXECUTE FUNCTION "finance_counter_update"();

-- ---------------------------------------------------------------------------
-- Cash book
-- ---------------------------------------------------------------------------

-- Entries and closings of one school follow one another: an entry cannot slip
-- into a day that is being closed.
CREATE FUNCTION "finance_open_day"(school TEXT, entry_day DATE) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('finance:' || school, 0));
  IF EXISTS (
    SELECT 1 FROM "CashClosing" WHERE "establishmentId" = school AND "day" >= entry_day
  ) THEN
    RAISE EXCEPTION 'finance_day_closed: % is closed', entry_day;
  END IF;
END $$;

CREATE FUNCTION "finance_closing_insert"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "finance_open_day"(NEW."establishmentId", NEW."day");
  IF NEW."day" > (now() AT TIME ZONE 'Africa/Douala')::date THEN
    RAISE EXCEPTION 'finance_day_ahead: % has not come yet', NEW."day";
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "check_insert" BEFORE INSERT ON "CashClosing"
  FOR EACH ROW EXECUTE FUNCTION "finance_closing_insert"();

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_method_check"
  CHECK ("method" IN ('cash', 'mobile_money', 'bank', 'cheque')) NOT VALID;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_method_check"
  CHECK ("method" IN ('cash', 'mobile_money', 'bank', 'cheque'));
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_proof_check"
  CHECK ("proofId" IS NOT NULL OR "reversesId" IS NOT NULL);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_day_check"
  CHECK (("status" = 'validated') = ("cashDay" IS NOT NULL));
ALTER TABLE "FeeAdjustment" ADD CONSTRAINT "FeeAdjustment_amount_check" CHECK ("amount" > 0);
ALTER TABLE "CashClosing" ADD CONSTRAINT "CashClosing_counted_check" CHECK ("countedCash" >= 0);
ALTER TABLE "Establishment" ADD CONSTRAINT "Establishment_threshold_check"
  CHECK ("expenseThreshold" >= 0);
ALTER TABLE "CancellationRequest" ADD CONSTRAINT "CancellationRequest_target_check"
  CHECK (num_nonnulls("paymentId", "expenseId") = 1);

CREATE FUNCTION "finance_payment_insert"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original "Payment"%ROWTYPE;
  school TEXT;
BEGIN
  SELECT "establishmentId" INTO school FROM "Student" WHERE "id" = NEW."studentId";
  -- Left out by a version of the application older than these columns.
  NEW."establishmentId" := coalesce(NEW."establishmentId", school);
  NEW."cashDay" := coalesce(
    NEW."cashDay", (NEW."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Douala')::date
  );
  IF NEW."establishmentId" <> school OR NOT EXISTS (
    SELECT 1 FROM "SchoolYear" WHERE "id" = NEW."schoolYearId" AND "establishmentId" = school
  ) THEN
    RAISE EXCEPTION 'finance_invalid: student, year and school do not match';
  END IF;
  PERFORM "finance_open_day"(NEW."establishmentId", NEW."cashDay");
  IF NEW."reversesId" IS NULL THEN
    IF NEW."amount" <= 0 THEN
      RAISE EXCEPTION 'finance_invalid: a payment is above zero';
    END IF;
  ELSE
    SELECT * INTO original FROM "Payment" WHERE "id" = NEW."reversesId";
    IF original."reversesId" IS NOT NULL
      OR (NEW."amount", NEW."studentId", NEW."schoolYearId", NEW."method")
        IS DISTINCT FROM (-original."amount", original."studentId", original."schoolYearId", original."method") THEN
      RAISE EXCEPTION 'finance_invalid: a cancellation is the exact opposite of a payment';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "CancellationRequest" WHERE "paymentId" = NEW."reversesId" AND "status" = 'accepted'
    ) THEN
      RAISE EXCEPTION 'finance_needs_approval: this cancellation was not accepted';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "check_insert" BEFORE INSERT ON "Payment"
  FOR EACH ROW EXECUTE FUNCTION "finance_payment_insert"();

-- Above the threshold, an expense takes a decision, and not by its author.
CREATE FUNCTION "finance_expense_validated"(e "Expense") RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  threshold INTEGER;
BEGIN
  PERFORM "finance_open_day"(e."establishmentId", e."cashDay");
  SELECT "expenseThreshold" INTO threshold FROM "Establishment" WHERE "id" = e."establishmentId";
  IF e."decidedByUserId" IS NULL AND (threshold IS NULL OR e."amount" > threshold) THEN
    RAISE EXCEPTION 'finance_needs_approval: this expense is above the threshold';
  END IF;
END $$;

CREATE FUNCTION "finance_expense_write"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original "Expense"%ROWTYPE;
  answer CONSTANT TEXT[] := ARRAY[
    'status', 'cashDay', 'decidedByUserId', 'decidedByName', 'decidedAt', 'decisionNote'
  ];
BEGIN
  IF TG_OP = 'UPDATE' AND (
    OLD."status" <> 'pending' OR NEW."status" = 'pending' OR NEW."decidedByUserId" IS NULL
    OR to_jsonb(NEW) - answer <> to_jsonb(OLD) - answer
  ) THEN
    RAISE EXCEPTION 'finance_immutable: a pending expense can only be answered, once';
  END IF;
  IF NEW."decidedByUserId" = NEW."recordedByUserId" THEN
    RAISE EXCEPTION 'finance_self_approval: nobody answers their own expense';
  END IF;
  IF TG_OP = 'INSERT' AND NOT EXISTS (
    SELECT 1 FROM "SchoolYear"
    WHERE "id" = NEW."schoolYearId" AND "establishmentId" = NEW."establishmentId"
  ) THEN
    RAISE EXCEPTION 'finance_invalid: year and school do not match';
  END IF;
  IF NEW."reversesId" IS NULL THEN
    IF NEW."amount" <= 0 THEN
      RAISE EXCEPTION 'finance_invalid: an expense is above zero';
    END IF;
    IF NEW."status" = 'validated' THEN
      PERFORM "finance_expense_validated"(NEW);
    END IF;
  ELSE
    SELECT * INTO original FROM "Expense" WHERE "id" = NEW."reversesId";
    IF original."reversesId" IS NOT NULL OR original."status" <> 'validated' OR NEW."status" <> 'validated'
      OR (NEW."amount", NEW."establishmentId", NEW."schoolYearId", NEW."method")
        IS DISTINCT FROM (-original."amount", original."establishmentId", original."schoolYearId", original."method") THEN
      RAISE EXCEPTION 'finance_invalid: a cancellation is the exact opposite of an expense';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "CancellationRequest" WHERE "expenseId" = NEW."reversesId" AND "status" = 'accepted'
    ) THEN
      RAISE EXCEPTION 'finance_needs_approval: this cancellation was not accepted';
    END IF;
    PERFORM "finance_open_day"(NEW."establishmentId", NEW."cashDay");
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "check_write" BEFORE INSERT OR UPDATE ON "Expense"
  FOR EACH ROW EXECUTE FUNCTION "finance_expense_write"();

-- ---------------------------------------------------------------------------
-- Requests to cancel an entry
-- ---------------------------------------------------------------------------

CREATE FUNCTION "finance_request_write"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  answer CONSTANT TEXT[] := ARRAY[
    'status', 'decidedByUserId', 'decidedByName', 'decidedAt', 'decisionNote'
  ];
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('finance:' || NEW."establishmentId", 0));
    IF NEW."status" <> 'pending' OR btrim(NEW."reason") = '' THEN
      RAISE EXCEPTION 'finance_invalid: a request starts pending, with a reason';
    END IF;
    IF EXISTS (
      SELECT 1 FROM "CancellationRequest"
      WHERE "status" <> 'refused' AND (
        "paymentId" = NEW."paymentId" OR "expenseId" = NEW."expenseId"
      )
    ) THEN
      RAISE EXCEPTION 'finance_already_asked: there is already a request for this entry';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "Payment" WHERE "id" = NEW."paymentId"
        AND "establishmentId" = NEW."establishmentId" AND "reversesId" IS NULL
      UNION ALL
      SELECT 1 FROM "Expense" WHERE "id" = NEW."expenseId"
        AND "establishmentId" = NEW."establishmentId" AND "reversesId" IS NULL AND "status" = 'validated'
    ) THEN
      RAISE EXCEPTION 'finance_invalid: this entry cannot be cancelled';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD."status" <> 'pending' OR NEW."status" = 'pending' OR NEW."decidedByUserId" IS NULL
    OR to_jsonb(NEW) - answer <> to_jsonb(OLD) - answer THEN
    RAISE EXCEPTION 'finance_immutable: a request can only be answered, once';
  END IF;
  IF NEW."decidedByUserId" = NEW."requestedByUserId" THEN
    RAISE EXCEPTION 'finance_self_approval: nobody answers their own request';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "check_write" BEFORE INSERT OR UPDATE ON "CancellationRequest"
  FOR EACH ROW EXECUTE FUNCTION "finance_request_write"();

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------

-- The log says who even after the account is gone.
CREATE FUNCTION "audit_actor_label"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."actorLabel" := (
    SELECT "email" || ' (' || "role"::text || ')' FROM "User" WHERE "id" = NEW."actorUserId"
  );
  RETURN NEW;
END $$;
CREATE TRIGGER "actor_label" BEFORE INSERT ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "audit_actor_label"();
