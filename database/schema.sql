CREATE SCHEMA medical;
SET search_path = medical, pg_catalog;

CREATE TABLE "БОЛЬНИЦА" (
  "К/Б" integer NOT NULL,
  "Название" text NOT NULL,
  "Адрес" text NOT NULL,
  "Ч/К" integer NOT NULL CHECK ("Ч/К" >= 0),
  PRIMARY KEY ("К/Б")
);

CREATE TABLE "ПАЛАТА" (
  "К/Б" integer NOT NULL,
  "Н/П" integer NOT NULL,
  "Название" text NOT NULL,
  "Ч/К" integer NOT NULL CHECK ("Ч/К" > 0),
  PRIMARY KEY ("К/Б", "Н/П"),
  FOREIGN KEY ("К/Б") REFERENCES "БОЛЬНИЦА"
);

CREATE TABLE "ПЕРСОНАЛ" (
  "К/Б" integer NOT NULL,
  "Н/П" integer NOT NULL,
  "Фамилия" text NOT NULL,
  "Смена" text NOT NULL CHECK ("Смена" IN ('утренняя','вечерняя','ночная')),
  "З/П" integer NOT NULL CHECK ("З/П" BETWEEN 1000 AND 10000),
  "Должность" text NOT NULL CONSTRAINT personnel_position_allowed
    CHECK ("Должность" IN ('медсестра', 'няня', 'сиделка', 'санитар')),
  PRIMARY KEY ("К/Б", "Н/П", "Фамилия", "Смена"),
  FOREIGN KEY ("К/Б", "Н/П") REFERENCES "ПАЛАТА"
);

CREATE TABLE "ВРАЧ" (
  "К/В" integer NOT NULL,
  "К/Б" integer NOT NULL,
  "Фамилия" text NOT NULL,
  "Специальность" text NOT NULL,
  PRIMARY KEY ("К/В"),
  FOREIGN KEY ("К/Б") REFERENCES "БОЛЬНИЦА"
);

CREATE TABLE "ПАЦИЕНТ" (
  "Р/Н" integer NOT NULL,
  "Фамилия" text NOT NULL,
  "Адрес" text NOT NULL,
  "Д/Р" date NOT NULL CHECK ("Д/Р" > DATE '1900-01-01'),
  "Пол" text NOT NULL CHECK ("Пол" IN ('мужской','женский')),
  "НМП" text NOT NULL,
  PRIMARY KEY ("Р/Н")
);

CREATE TABLE "ДИАГНОЗ" (
  "Р/Н" integer NOT NULL,
  "Т/Д" text NOT NULL,
  "Осложнения" text NOT NULL,
  "Предупреждающая информация" text NOT NULL,
  PRIMARY KEY ("Р/Н", "Т/Д"),
  FOREIGN KEY ("Р/Н") REFERENCES "ПАЦИЕНТ"
);

CREATE TABLE "ЛАБОРАТОРИЯ" (
  "К/Л" integer NOT NULL,
  "Название" text NOT NULL,
  "Адрес" text NOT NULL,
  PRIMARY KEY ("К/Л")
);

CREATE TABLE "АНАЛИЗ" (
  "Р/Н" integer NOT NULL,
  "К/Л" integer NOT NULL,
  "Т/А" text NOT NULL,
  "Н/Д" date NOT NULL,
  "Н/В" time NOT NULL,
  "Н/Н" integer NOT NULL,
  "Состояние" text NOT NULL,
  PRIMARY KEY ("Н/Н"),
  FOREIGN KEY ("Р/Н") REFERENCES "ПАЦИЕНТ",
  FOREIGN KEY ("К/Л") REFERENCES "ЛАБОРАТОРИЯ"
);

CREATE TABLE "БОЛЬНИЦА-ЛАБОРАТОРИЯ" (
  "К/Б" integer NOT NULL,
  "К/Л" integer NOT NULL,
  PRIMARY KEY ("К/Б", "К/Л"),
  FOREIGN KEY ("К/Б") REFERENCES "БОЛЬНИЦА",
  FOREIGN KEY ("К/Л") REFERENCES "ЛАБОРАТОРИЯ"
);

CREATE TABLE "ВРАЧ-ПАЦИЕНТ" (
  "К/В" integer NOT NULL,
  "Р/Н" integer NOT NULL,
  PRIMARY KEY ("К/В", "Р/Н"),
  FOREIGN KEY ("К/В") REFERENCES "ВРАЧ",
  FOREIGN KEY ("Р/Н") REFERENCES "ПАЦИЕНТ"
);

CREATE TABLE "РАЗМЕЩЕНИЕ" (
  "К/Б" integer NOT NULL,
  "Н/П" integer NOT NULL,
  "Н/К" integer NOT NULL CHECK ("Н/К" > 0),
  "Р/Н" integer NOT NULL,
  PRIMARY KEY ("К/Б", "Н/П", "Н/К"),
  CONSTRAINT placement_unique_patient UNIQUE ("Р/Н"),
  FOREIGN KEY ("К/Б", "Н/П") REFERENCES "ПАЛАТА",
  FOREIGN KEY ("Р/Н") REFERENCES "ПАЦИЕНТ"
);

CREATE TABLE "ТЕЛЕФОН БОЛЬНИЦЫ" (
  "К/Б" integer NOT NULL,
  "Телефон" text NOT NULL,
  PRIMARY KEY ("К/Б", "Телефон"),
  FOREIGN KEY ("К/Б") REFERENCES "БОЛЬНИЦА"
);

CREATE TABLE "ТЕЛЕФОН ЛАБОРАТОРИИ" (
  "К/Л" integer NOT NULL,
  "Телефон" text NOT NULL,
  PRIMARY KEY ("К/Л", "Телефон"),
  FOREIGN KEY ("К/Л") REFERENCES "ЛАБОРАТОРИЯ"
);

CREATE FUNCTION check_capacity() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, medical AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "БОЛЬНИЦА" b LEFT JOIN "ПАЛАТА" p USING ("К/Б")
    GROUP BY b."К/Б", b."Ч/К" HAVING b."Ч/К" <> coalesce(sum(p."Ч/К"), 0)
  ) THEN
    RAISE EXCEPTION 'Число коек больницы должно равняться сумме по палатам' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "РАЗМЕЩЕНИЕ" r JOIN "ПАЛАТА" p USING ("К/Б", "Н/П")
    WHERE r."Н/К" > p."Ч/К"
  ) THEN
    RAISE EXCEPTION 'Номер койки превышает вместимость палаты' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER capacity AFTER INSERT OR UPDATE OR DELETE ON "БОЛЬНИЦА"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_capacity();
CREATE CONSTRAINT TRIGGER capacity AFTER INSERT OR UPDATE OR DELETE ON "ПАЛАТА"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_capacity();
CREATE CONSTRAINT TRIGGER capacity AFTER INSERT OR UPDATE OR DELETE ON "РАЗМЕЩЕНИЕ"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_capacity();
