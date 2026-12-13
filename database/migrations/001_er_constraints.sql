BEGIN;

ALTER TABLE medical."ПЕРСОНАЛ" ADD COLUMN IF NOT EXISTS "Должность" text;

UPDATE medical."ПЕРСОНАЛ" AS p
SET "Должность" = sample.position
FROM (VALUES
  (3, 2, 'Ким', 'ночная', 'сиделка'),
  (5, 2, 'Орлова', 'ночная', 'медсестра'),
  (5, 1, 'Орлова', 'утренняя', 'няня'),
  (8, 1, 'Серов', 'ночная', 'санитар')
) AS sample(hospital, ward, surname, shift, position)
WHERE (p."К/Б", p."Н/П", p."Фамилия", p."Смена") =
      (sample.hospital, sample.ward, sample.surname, sample.shift)
  AND p."Должность" IS NULL;

ALTER TABLE medical."ПЕРСОНАЛ"
  ALTER COLUMN "Должность" SET NOT NULL,
  DROP CONSTRAINT IF EXISTS personnel_position_allowed,
  ADD CONSTRAINT personnel_position_allowed
    CHECK ("Должность" IN ('медсестра', 'няня', 'сиделка', 'санитар'));

ALTER TABLE medical."РАЗМЕЩЕНИЕ"
  DROP CONSTRAINT IF EXISTS placement_unique_patient,
  ADD CONSTRAINT placement_unique_patient UNIQUE ("Р/Н");

COMMIT;
