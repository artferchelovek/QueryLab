import { describe,expect,it } from 'vitest';
import { compileAlpha } from '../src/translators/alpha.js';
import { compileCodd } from '../src/translators/codd.js';
import { validateSql } from '../src/validators/sql.js';
import { exercises } from '../src/exercises/index.js';

describe('Учебный синтаксис',()=>{
  it('компилирует все эталоны',async()=>{
    for(const t of exercises) {
      expect(compileCodd(t.answers.codd).length,t.title).toBeGreaterThan(0);
      expect(compileAlpha(t.answers.alpha).length,t.title).toBeGreaterThan(0);
      await validateSql(t.answers.sql);
    }
  });
  it('обрабатывает многословные имена и параметры',()=>{
    const [step]=compileCodd("SELECT ДИАГНОЗ WHERE Предупреждающая информация = ‘а’ || 'б' -> ВЫВОД");
    expect(step.sql).toContain('"Предупреждающая информация"');
    expect(step.sql).not.toContain('а\'');
    expect(step.params).toEqual(['а','б']);
    expect(compileAlpha('GET W (ТЕЛЕФОН БОЛЬНИЦЫ.Телефон)')[0].sql).toContain('"ТЕЛЕФОН БОЛЬНИЦЫ"');
  });
  it.each([
    'PROJECT ВРАЧ OVER К/В, К/В -> T','TIMES ВРАЧ AND ПАЦИЕНТ -> T',
    'JOIN БОЛЬНИЦА AND ПАЛАТА OVER К/Б -> T','PROJECT ВРАЧ OVER Незнакомый -> T',
    'SELECT ВРАЧ WHERE К/В = 5 -> ВРАЧ','PROJECT T OVER К/В -> RESULT',
    'DIVIDE ВРАЧ BY ПАЦИЕНТ OVER К/В -> T','UNION ВРАЧ AND ПАЦИЕНТ -> T',
  ])('отклоняет %s',q=>expect(()=>compileCodd(q)).toThrow());
  it.each([
    'RANGE ВРАЧ X GET W (X.К/В): ∃X (X.К/В = 5)',
    'GET W (ВРАЧ.К/В): ∀X (X.К/В = ВРАЧ.К/В)',
    'GET W (0) (ВРАЧ.К/В)',
    'RANGE ВРАЧ X GET W (X.К/В, X.К/В)',
  ])('отклоняет %s',q=>expect(()=>compileAlpha(q)).toThrow());
});

describe('Ограничения SQL AST',()=>{
  it.each([
    'SELECT 1; SELECT 2','CREATE TABLE test (x int)','SELECT 1 INTO new_table',
    'WITH q AS (DELETE FROM "ВРАЧ" RETURNING *) SELECT * FROM q',
    'SELECT * FROM "ВРАЧ" FOR UPDATE','SELECT * FROM pg_catalog.pg_class',
    'SELECT * FROM information_schema.tables','SELECT current_user',
    'SELECT tableoid FROM "ВРАЧ"','SELECT pg_sleep(1)','SELECT set_config(\'work_mem\',\'1GB\',false)',
    'SELECT 1::regclass','SELECT * FROM generate_series(1,2)',
  ])('запрещает %s',async q=>await expect(validateSql(q)).rejects.toThrow());
  it.each([
    'WITH q AS (SELECT * FROM "ВРАЧ") SELECT count(*) FROM q',
    'SELECT "К/Б", count(*) FROM "ВРАЧ" GROUP BY "К/Б" ORDER BY 1',
    'SELECT 1 UNION SELECT 2 INTERSECT SELECT 2',
    'SELECT 2 IN (1, 2) AND 2 BETWEEN 1 AND 3',
    'SELECT * FROM "ВРАЧ" WHERE EXISTS (SELECT 1 FROM "ВРАЧ-ПАЦИЕНТ")',
    "SELECT 'x; y' AS quoted; -- comment",
  ])('разрешает %s',async q=>await expect(validateSql(q)).resolves.toBeUndefined());
});
