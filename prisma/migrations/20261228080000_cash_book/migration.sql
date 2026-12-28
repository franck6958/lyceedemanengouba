-- Money that moves without being a payment or an expense: between the cash box
-- and the bank, or when the administration sets the balances right.
CREATE TABLE "CashMovement" (
    "id" TEXT NOT NULL,
    "establishmentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "cash" INTEGER NOT NULL,
    "bank" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "reference" TEXT,
    "day" DATE NOT NULL,
    "requestKey" TEXT,
    "recordedByUserId" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CashMovement_requestKey_key" ON "CashMovement"("requestKey");
CREATE UNIQUE INDEX "CashMovement_establishmentId_number_key" ON "CashMovement"("establishmentId", "number");
CREATE INDEX "CashMovement_establishmentId_day_idx" ON "CashMovement"("establishmentId", "day");
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_establishmentId_fkey" FOREIGN KEY ("establishmentId") REFERENCES "Establishment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A transfer takes from one side exactly what it gives to the other.
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_amounts_check" CHECK (
  CASE "kind"
    WHEN 'deposit' THEN "bank" > 0 AND "cash" = -"bank"
    WHEN 'withdrawal' THEN "cash" > 0 AND "bank" = -"cash"
    WHEN 'adjustment' THEN "cash" <> 0 OR "bank" <> 0
    ELSE false
  END
);
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_reason_check" CHECK (btrim("reason") <> '');
-- A difference between the count and the books is always explained.
ALTER TABLE "CashClosing" ADD CONSTRAINT "CashClosing_note_check"
  CHECK ("countedCash" = "expectedCash" OR btrim(coalesce("note", '')) <> '');

CREATE TRIGGER "no_delete" BEFORE DELETE ON "CashMovement"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_delete"();
CREATE TRIGGER "no_update" BEFORE UPDATE ON "CashMovement"
  FOR EACH ROW EXECUTE FUNCTION "finance_no_update"();

CREATE FUNCTION "finance_movement_insert"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "finance_open_day"(NEW."establishmentId", NEW."day");
  IF NOT EXISTS (
    SELECT 1 FROM "SchoolYear"
    WHERE "id" = NEW."schoolYearId" AND "establishmentId" = NEW."establishmentId"
  ) THEN
    RAISE EXCEPTION 'finance_invalid: year and school do not match';
  END IF;
  IF NEW."kind" = 'adjustment' AND NOT EXISTS (
    SELECT 1 FROM "User" WHERE "id" = NEW."recordedByUserId" AND "role" IN ('super_admin', 'direction')
  ) THEN
    RAISE EXCEPTION 'finance_needs_approval: only the administration sets the balances';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "check_insert" BEFORE INSERT ON "CashMovement"
  FOR EACH ROW EXECUTE FUNCTION "finance_movement_insert"();
