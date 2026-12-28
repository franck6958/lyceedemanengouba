-- The secretariat no longer exists as a role: its accounts are closed, not
-- deleted, so that what they wrote keeps its author. The direction can give
-- them another role and open them again.
UPDATE "User" SET "disabledAt" = now() WHERE "role" = 'secretariat' AND "disabledAt" IS NULL;
