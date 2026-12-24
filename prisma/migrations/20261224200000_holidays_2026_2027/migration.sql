-- Holidays of the 2026-2027 school year. A period that overlaps a holiday
-- already recorded by the school is left out, so nothing is duplicated.
INSERT INTO "Holiday" ("id", "establishmentId", "name", "nameEn", "startDate", "endDate")
SELECT gen_random_uuid()::text, e."id", v."name", v."nameEn", v."startDate", v."endDate"
FROM "Establishment" e
CROSS JOIN (VALUES
    ('Congés de Noël', 'Christmas holidays', DATE '2026-12-19', DATE '2027-01-03'),
    ('Fête de la Jeunesse', 'Youth Day', DATE '2027-02-11', DATE '2027-02-11'),
    ('Vendredi saint', 'Good Friday', DATE '2027-03-26', DATE '2027-03-26'),
    ('Fête du Travail', 'Labour Day', DATE '2027-05-01', DATE '2027-05-01'),
    ('Ascension', 'Ascension Day', DATE '2027-05-06', DATE '2027-05-06'),
    ('Fête nationale de l''Unité', 'National Unity Day', DATE '2027-05-20', DATE '2027-05-20')
) AS v("name", "nameEn", "startDate", "endDate")
WHERE NOT EXISTS (
    SELECT 1 FROM "Holiday" h
    WHERE h."establishmentId" = e."id"
      AND h."startDate" <= v."endDate"
      AND h."endDate" >= v."startDate"
);
