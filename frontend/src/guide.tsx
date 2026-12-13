const operations=[
  ['SELECT R WHERE условие -> T1','Выбор строк','WHERE'],
  ['PROJECT R OVER A, B -> T1','Проекция без дублей','SELECT DISTINCT'],
  ['UNION R AND S -> T1','Объединение','UNION'],
  ['MINUS R AND S -> T1','Разность','EXCEPT'],
  ['INTERSECT R AND S -> T1','Пересечение','INTERSECT'],
  ['TIMES R AND S -> T1','Декартово произведение','CROSS JOIN'],
  ['JOIN R AND S OVER A, B -> T1','Соединение по всем общим атрибутам','JOIN USING'],
  ['DIVIDE R BY S OVER A, B -> T1','Покрытие всех строк непустого S','Двойной NOT EXISTS'],
];
export function Guide(){
  return <>
    <h3>Алгебра Кодда</h3>
    <dl>{operations.map(([code,meaning,sql])=><div key={code}><dt><code>{code}</code></dt><dd>{meaning} · {sql}</dd></div>)}</dl>
    <p>Промежуточные имена доступны до конца запроса. Для UNION, MINUS и INTERSECT заголовки совпадают по именам и типам. Для TIMES имена столбцов не пересекаются. Строки пишутся в одинарных кавычках.</p>
    <h3>ALPHA</h3>
    <pre>{'RANGE ВРАЧ-ПАЦИЕНТ X\nGET W (ВРАЧ.Фамилия):\n  ∃X (X.К/В = ВРАЧ.К/В ∧ X.Р/Н = 101)'}</pre>
    <p>GET W (ВРАЧ) возвращает целое отношение. GET W (1) (ПАЦИЕНТ.Фамилия): DOWN ПАЦИЕНТ.Д/Р задаёт квоту и сортировку. UP сортирует по возрастанию.</p>
    <p>RANGE объявляет переменную. ∃ проверяет существование (EXISTS), ∀ проверяет отсутствие контрпримеров (NOT EXISTS). Допустимы EXISTS, SOME, EVERY, FORALL, AND, OR, NOT, IMPLIES, IFF. ⌉ и ¬ означают отрицание.</p>
    <p>Порядок вычисления от сильного к слабому — сравнение, кванторы, отрицание, ∧, ∨, →, ↔. A → B соответствует NOT A OR B. A ↔ B проверяет равенство истинностных значений.</p>
    <h3>SQL</h3>
    <pre>{'SELECT DISTINCT "Фамилия"\nFROM "ВРАЧ" WHERE "К/Б" = 5;'}</pre>
    <p>Оригинальные имена заключайте в двойные кавычки и сохраняйте регистр. Одинарные кавычки обозначают строки. Для кавычки внутри значения повторите её.</p>
    <h3>Изменение данных в методичке</h3>
    <p>Кодд использует UNION или MINUS с записью в базовое отношение. ALPHA использует PUT, HOLD с UPDATE или DELETE, и RELEASE для отмены HOLD. SQL использует INSERT, UPDATE и DELETE. В QueryLab эти операции недоступны.</p>
  </>;
}
