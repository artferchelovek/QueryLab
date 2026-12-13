import type { Language } from '../services/queries.js';

const task = (id:number,title:string,columns:string,hint:string,codd:string,alpha:string,sql:string) =>
  ({id,title,columns:columns.split(', '),hint,answers:{codd:codd.trim(),alpha:alpha.trim(),sql:sql.trim()} satisfies Record<Language,string>});
const doctorNames=`JOIN Doctors AND ВРАЧ OVER К/В -> Named
PROJECT Named OVER Фамилия -> RESULT`;
const patientNames=`JOIN Patients AND ПАЦИЕНТ OVER Р/Н -> Named
PROJECT Named OVER Фамилия -> RESULT`;
const hospitalNames=`JOIN Hospitals AND БОЛЬНИЦА OVER К/Б -> Named
PROJECT Named OVER Название -> RESULT`;
export const exercises=[
task(1,'Фамилии врачей больницы №5','Фамилия','Сначала отберите строки по К/Б, затем проецируйте фамилии.',
`SELECT ВРАЧ WHERE К/Б = 5 -> T
PROJECT T OVER Фамилия -> RESULT`,
`GET W (ВРАЧ.Фамилия): ВРАЧ.К/Б = 5`,
`SELECT DISTINCT "Фамилия" FROM "ВРАЧ" WHERE "К/Б" = 5`),
task(2,'Фамилии сотрудников ночной смены с зарплатой больше 5000','Фамилия','Соедините условия через AND или ∧.',
`SELECT ПЕРСОНАЛ WHERE Смена = 'ночная' AND З/П > 5000 -> T
PROJECT T OVER Фамилия -> RESULT`,
`GET W (ПЕРСОНАЛ.Фамилия): ПЕРСОНАЛ.Смена = 'ночная' ∧ ПЕРСОНАЛ.З/П > 5000`,
`SELECT DISTINCT "Фамилия" FROM "ПЕРСОНАЛ" WHERE "Смена" = 'ночная' AND "З/П" > 5000`),
task(3,'Номера и названия палат больницы №3 с четырьмя или более койками','Н/П, Название','Проверьте оба условия на отношении ПАЛАТА.',
`SELECT ПАЛАТА WHERE К/Б = 3 AND Ч/К >= 4 -> T
PROJECT T OVER Н/П, Название -> RESULT`,
`GET W (ПАЛАТА.Н/П, ПАЛАТА.Название): ПАЛАТА.К/Б = 3 ∧ ПАЛАТА.Ч/К ≥ 4`,
`SELECT DISTINCT "Н/П", "Название" FROM "ПАЛАТА" WHERE "К/Б" = 3 AND "Ч/К" >= 4`),
task(4,'Фамилии пациентов врача №7','Фамилия','Связь хранится в ВРАЧ-ПАЦИЕНТ. Соедините по Р/Н.',
`SELECT ВРАЧ-ПАЦИЕНТ WHERE К/В = 7 -> T
PROJECT T OVER Р/Н -> Patients
${patientNames}`,
`RANGE ВРАЧ-ПАЦИЕНТ X
GET W (ПАЦИЕНТ.Фамилия): ∃X (X.К/В = 7 ∧ X.Р/Н = ПАЦИЕНТ.Р/Н)`,
`SELECT DISTINCT p."Фамилия" FROM "ПАЦИЕНТ" p JOIN "ВРАЧ-ПАЦИЕНТ" x USING ("Р/Н") WHERE x."К/В" = 7`),
task(5,'Названия лабораторий больницы №5','Название','Отберите связи больницы и найдите соответствующие лаборатории.',
`SELECT БОЛЬНИЦА-ЛАБОРАТОРИЯ WHERE К/Б = 5 -> T
JOIN T AND ЛАБОРАТОРИЯ OVER К/Л -> L
PROJECT L OVER Название -> RESULT`,
`RANGE БОЛЬНИЦА-ЛАБОРАТОРИЯ X
GET W (ЛАБОРАТОРИЯ.Название): ∃X (X.К/Б = 5 ∧ X.К/Л = ЛАБОРАТОРИЯ.К/Л)`,
`SELECT DISTINCT l."Название" FROM "ЛАБОРАТОРИЯ" l JOIN "БОЛЬНИЦА-ЛАБОРАТОРИЯ" x USING ("К/Л") WHERE x."К/Б" = 5`),
task(6,'Фамилии и диагнозы пациентов','Фамилия, Т/Д','Фамилия может повторяться, соединяйте по Р/Н.',
`JOIN ПАЦИЕНТ AND ДИАГНОЗ OVER Р/Н -> T
PROJECT T OVER Фамилия, Т/Д -> RESULT`,
`GET W (ПАЦИЕНТ.Фамилия, ДИАГНОЗ.Т/Д): ПАЦИЕНТ.Р/Н = ДИАГНОЗ.Р/Н`,
`SELECT DISTINCT p."Фамилия", d."Т/Д" FROM "ПАЦИЕНТ" p JOIN "ДИАГНОЗ" d USING ("Р/Н")`),
task(7,'Фамилии врачей, лечащих женщин','Фамилия','Проецируйте номера пациенток до соединения с врачами.',
`SELECT ПАЦИЕНТ WHERE Пол = 'женский' -> P
PROJECT P OVER Р/Н -> F
JOIN F AND ВРАЧ-ПАЦИЕНТ OVER Р/Н -> T
PROJECT T OVER К/В -> Doctors
${doctorNames}`,
`RANGE ПАЦИЕНТ P
RANGE ВРАЧ-ПАЦИЕНТ X
GET W (ВРАЧ.Фамилия): ∃X (X.К/В = ВРАЧ.К/В ∧ ∃P (P.Р/Н = X.Р/Н ∧ P.Пол = 'женский'))`,
`SELECT DISTINCT d."Фамилия" FROM "ВРАЧ" d JOIN "ВРАЧ-ПАЦИЕНТ" x USING ("К/В") JOIN "ПАЦИЕНТ" p USING ("Р/Н") WHERE p."Пол" = 'женский'`),
task(8,'Фамилии пациентов палаты №2 больницы №5 с гриппом','Фамилия','Сопоставьте размещение и диагноз по Р/Н.',
`SELECT РАЗМЕЩЕНИЕ WHERE К/Б = 5 AND Н/П = 2 -> R
SELECT ДИАГНОЗ WHERE Т/Д = 'ГРИПП' -> D
JOIN R AND D OVER Р/Н -> T
PROJECT T OVER Р/Н -> Patients
${patientNames}`,
`RANGE РАЗМЕЩЕНИЕ X
RANGE ДИАГНОЗ D
GET W (ПАЦИЕНТ.Фамилия): ∃X (X.Р/Н = ПАЦИЕНТ.Р/Н ∧ X.К/Б = 5 ∧ X.Н/П = 2)
∧ ∃D (D.Р/Н = ПАЦИЕНТ.Р/Н ∧ D.Т/Д = 'ГРИПП')`,
`SELECT DISTINCT p."Фамилия" FROM "ПАЦИЕНТ" p JOIN "РАЗМЕЩЕНИЕ" r USING ("Р/Н") JOIN "ДИАГНОЗ" d USING ("Р/Н") WHERE r."К/Б" = 5 AND r."Н/П" = 2 AND d."Т/Д" = 'ГРИПП'`),
task(9,'Фамилии пациентов без анализов','Фамилия','Вычитайте номера пациентов, у которых есть анализы, до проекции фамилий.',
`PROJECT ПАЦИЕНТ OVER Р/Н -> P
PROJECT АНАЛИЗ OVER Р/Н -> A
MINUS P AND A -> Patients
${patientNames}`,
`RANGE АНАЛИЗ X
GET W (ПАЦИЕНТ.Фамилия): ⌉∃X (X.Р/Н = ПАЦИЕНТ.Р/Н)`,
`SELECT DISTINCT p."Фамилия" FROM "ПАЦИЕНТ" p WHERE NOT EXISTS (SELECT 1 FROM "АНАЛИЗ" x WHERE x."Р/Н" = p."Р/Н")`),
task(10,'Названия больниц без хирургов','Название','Сначала найдите коды больниц, в которых работает хотя бы один хирург.',
`SELECT ВРАЧ WHERE Специальность = 'ХИРУРГ' -> D
PROJECT D OVER К/Б -> S
PROJECT БОЛЬНИЦА OVER К/Б -> B
MINUS B AND S -> Hospitals
${hospitalNames}`,
`RANGE ВРАЧ X
GET W (БОЛЬНИЦА.Название): ¬∃X (X.К/Б = БОЛЬНИЦА.К/Б ∧ X.Специальность = 'ХИРУРГ')`,
`SELECT DISTINCT b."Название" FROM "БОЛЬНИЦА" b WHERE NOT EXISTS (SELECT 1 FROM "ВРАЧ" x WHERE x."К/Б" = b."К/Б" AND x."Специальность" = 'ХИРУРГ')`),
task(11,'Фамилии врачей, лечащих обоих пациентов №101 и №102','Фамилия','Пересеките множества кодов врачей для двух пациентов.',
`SELECT ВРАЧ-ПАЦИЕНТ WHERE Р/Н = 101 -> A
SELECT ВРАЧ-ПАЦИЕНТ WHERE Р/Н = 102 -> B
PROJECT A OVER К/В -> P
PROJECT B OVER К/В -> Q
INTERSECT P AND Q -> Doctors
${doctorNames}`,
`RANGE ВРАЧ-ПАЦИЕНТ X
GET W (ВРАЧ.Фамилия): ∃X (X.К/В = ВРАЧ.К/В ∧ X.Р/Н = 101) ∧ ∃X (X.К/В = ВРАЧ.К/В ∧ X.Р/Н = 102)`,
`SELECT DISTINCT d."Фамилия" FROM "ВРАЧ" d WHERE EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" x WHERE x."К/В" = d."К/В" AND x."Р/Н" = 101) AND EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" x WHERE x."К/В" = d."К/В" AND x."Р/Н" = 102)`),
task(12,'Названия больниц, сотрудничающих со всеми лабораториями','Название','DIVIDE предполагает, что список лабораторий непуст. Для ∀ ищите контрпример.',
`PROJECT ЛАБОРАТОРИЯ OVER К/Л -> L
DIVIDE БОЛЬНИЦА-ЛАБОРАТОРИЯ BY L OVER К/Л -> Hospitals
${hospitalNames}`,
`RANGE ЛАБОРАТОРИЯ L
RANGE БОЛЬНИЦА-ЛАБОРАТОРИЯ X
GET W (БОЛЬНИЦА.Название): ∀L ∃X (X.К/Л = L.К/Л ∧ X.К/Б = БОЛЬНИЦА.К/Б)`,
`SELECT DISTINCT b."Название" FROM "БОЛЬНИЦА" b WHERE NOT EXISTS (SELECT 1 FROM "ЛАБОРАТОРИЯ" l WHERE NOT EXISTS (SELECT 1 FROM "БОЛЬНИЦА-ЛАБОРАТОРИЯ" x WHERE x."К/Б" = b."К/Б" AND x."К/Л" = l."К/Л"))`),
task(13,'Фамилии врачей, лечащих всех пациентов палаты №2 больницы №5','Фамилия','DIVIDE предполагает непустую палату. В ALPHA используйте импликацию.',
`SELECT РАЗМЕЩЕНИЕ WHERE К/Б = 5 AND Н/П = 2 -> R
PROJECT R OVER Р/Н -> P
DIVIDE ВРАЧ-ПАЦИЕНТ BY P OVER Р/Н -> Doctors
${doctorNames}`,
`RANGE РАЗМЕЩЕНИЕ P
RANGE ВРАЧ-ПАЦИЕНТ X
GET W (ВРАЧ.Фамилия): ∀P ((P.К/Б = 5 ∧ P.Н/П = 2) → ∃X (X.Р/Н = P.Р/Н ∧ X.К/В = ВРАЧ.К/В))`,
`SELECT DISTINCT d."Фамилия" FROM "ВРАЧ" d WHERE NOT EXISTS (SELECT 1 FROM "РАЗМЕЩЕНИЕ" p WHERE p."К/Б" = 5 AND p."Н/П" = 2 AND NOT EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" x WHERE x."Р/Н" = p."Р/Н" AND x."К/В" = d."К/В"))`),
task(14,'Фамилии врачей, лечащих только женщин и имеющих пациентов','Фамилия','Из практикующих врачей исключите тех, у кого есть пациенты-мужчины.',
`SELECT ПАЦИЕНТ WHERE Пол <> 'женский' -> P
PROJECT P OVER Р/Н -> M
JOIN M AND ВРАЧ-ПАЦИЕНТ OVER Р/Н -> T
PROJECT T OVER К/В -> Bad
PROJECT ВРАЧ-ПАЦИЕНТ OVER К/В -> Active
MINUS Active AND Bad -> Doctors
${doctorNames}`,
`RANGE ВРАЧ-ПАЦИЕНТ X
RANGE ПАЦИЕНТ P
GET W (ВРАЧ.Фамилия): ∃X (X.К/В = ВРАЧ.К/В)
∧ ¬∃X (X.К/В = ВРАЧ.К/В ∧ ∃P (P.Р/Н = X.Р/Н ∧ P.Пол <> 'женский'))`,
`SELECT DISTINCT d."Фамилия" FROM "ВРАЧ" d WHERE EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" x WHERE x."К/В" = d."К/В") AND NOT EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" x JOIN "ПАЦИЕНТ" p USING ("Р/Н") WHERE x."К/В" = d."К/В" AND p."Пол" <> 'женский')`),
task(15,'Фамилии врачей, лечащих по крайней мере всех пациентов врача №7','Фамилия','DIVIDE предполагает, что у врача №7 есть пациенты.',
`SELECT ВРАЧ-ПАЦИЕНТ WHERE К/В = 7 -> R
PROJECT R OVER Р/Н -> P
DIVIDE ВРАЧ-ПАЦИЕНТ BY P OVER Р/Н -> Doctors
${doctorNames}`,
`RANGE ВРАЧ-ПАЦИЕНТ P
RANGE ВРАЧ-ПАЦИЕНТ X
GET W (ВРАЧ.Фамилия): ∀P (P.К/В = 7 → ∃X (X.Р/Н = P.Р/Н ∧ X.К/В = ВРАЧ.К/В))`,
`SELECT DISTINCT d."Фамилия" FROM "ВРАЧ" d WHERE NOT EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" p WHERE p."К/В" = 7 AND NOT EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ" x WHERE x."Р/Н" = p."Р/Н" AND x."К/В" = d."К/В"))`),
];
