-- Fills in the English name of the known holidays that were recorded before the
-- "nameEn" column existed. A name already entered by the school is kept.
UPDATE "Holiday" h
SET "nameEn" = v."nameEn"
FROM (VALUES
    ('Congés de Noël', 'Christmas holidays'),
    ('Fête de la Jeunesse', 'Youth Day'),
    ('Vendredi saint', 'Good Friday'),
    ('Fête du Travail', 'Labour Day'),
    ('Ascension', 'Ascension Day'),
    ('Fête nationale de l''Unité', 'National Unity Day')
) AS v("name", "nameEn")
WHERE h."name" = v."name"
  AND (h."nameEn" IS NULL OR h."nameEn" = '');
