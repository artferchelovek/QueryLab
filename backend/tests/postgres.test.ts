import { afterAll,describe,expect,it } from 'vitest';
import { schema } from '../src/database/schema.js';
import { readOnly,stopPool } from '../src/database/pool.js';
import { exercises } from '../src/exercises/index.js';
import { browse,compareQueries,runQuery } from '../src/services/queries.js';

const unchangedExerciseCounts: Partial<Record<number,number>> = {
  1:2, 3:2, 4:2, 5:2, 8:2, 11:2, 12:0, 13:2, 15:2,
};

describe.runIf(process.env.QUERYLAB_INTEGRATION==='1')('PostgreSQL с учебной ролью',()=>{
  afterAll(stopPool);
  it.each(exercises.map(t=>[t.id,t] as const))('сравнивает все три эталона задачи %s',async (_id,t)=>{
    const sql={language:'sql',query:t.answers.sql} as const;
    for(const language of ['alpha','codd'] as const) {
      const pair=await compareQueries({language,query:t.answers[language]},sql);
      expect(pair.match,t.title+' '+language).toBe(true);
      const expected=unchangedExerciseCounts[t.id];
      if(expected!==undefined) expect(pair.result.rowCount).toBe(expected);
      else expect(pair.result.rowCount).toBeGreaterThan(3);
    }
  });
  it('использует все 13 отношений с данными и составные ключи',async()=>{
    const counts=[11,45,124,54,197,213,11,211,20,232,148,20,11];
    for(const [index,table] of schema.entries()) {
      expect((await browse(table.name)).rowCount,table.name).toBe(counts[index]);
    }
    const result=await runQuery({language:'codd',query:'JOIN ПАЛАТА AND РАЗМЕЩЕНИЕ OVER К/Б, Н/П -> RESULT'});
    expect(result.rows).toHaveLength(148);
  });
  it('показывает должность в схеме, предпросмотре и трёх языках',async()=>{
    expect(schema.find(table=>table.name==='ПЕРСОНАЛ')?.columns).toContainEqual({name:'Должность',type:'text'});
    expect((await browse('ПЕРСОНАЛ')).columns.map(column=>column.name)).toContain('Должность');
    const sql={language:'sql',query:`SELECT DISTINCT "Фамилия" FROM "ПЕРСОНАЛ" WHERE "Должность" = 'медсестра' AND "К/Б" = 5`} as const;
    expect((await runQuery(sql)).rows).toEqual([['Орлова']]);
    const codd={language:'codd',query:`SELECT ПЕРСОНАЛ WHERE Должность = 'медсестра' AND К/Б = 5 -> T
PROJECT T OVER Фамилия -> RESULT`} as const;
    const alpha={language:'alpha',query:`GET W (ПЕРСОНАЛ.Фамилия): ПЕРСОНАЛ.Должность = 'медсестра' ∧ ПЕРСОНАЛ.К/Б = 5`} as const;
    expect((await compareQueries(codd,sql)).match).toBe(true);
    expect((await compareQueries(alpha,sql)).match).toBe(true);
  });
  it('выполняет UNION и TIMES с множественной семантикой',async()=>{
    const result=await runQuery({language:'codd',query:'SELECT ВРАЧ WHERE К/В <= 1000 -> V PROJECT V OVER К/В -> A UNION A AND A -> B SELECT ПАЦИЕНТ WHERE Р/Н < 200 OR Р/Н = 111111 -> P PROJECT P OVER Р/Н -> C TIMES B AND C -> RESULT'});
    expect(result.intermediateResults?.map(x=>x.result.rowCount)).toEqual([6,6,6,5,5]);
    expect(result.rowCount).toBe(30);
  });
  it('реализует RANGE над рабочей областью, сортировку и квоту',async()=>{
    const result=await runQuery({language:'alpha',query:'GET W1 (1) (ПАЦИЕНТ.Р/Н): DOWN ПАЦИЕНТ.Д/Р RANGE W1 X GET W2 (X.Р/Н)'});
    expect(result.rows).toEqual([[111111]]);
    expect(result.intermediateResults?.[0].result.rows).toEqual([[111111]]);
  });
  it('применяет сортировку, импликацию и эквивалентность',async()=>{
    const result=await runQuery({language:'alpha',query:'GET W (ПАЦИЕНТ.Р/Н): (ПАЦИЕНТ.Р/Н < 200 ∨ ПАЦИЕНТ.Р/Н = 111111) ∧ ((ПАЦИЕНТ.Р/Н > 101 ↔ TRUE) → ПАЦИЕНТ.Р/Н ≥ 103) DOWN ПАЦИЕНТ.Д/Р'});
    expect(result.rows).toEqual([[111111],[101],[103],[104]]);
  });
  it('различает пустой делитель, пустую область и пустой результат',async()=>{
    await expect(runQuery({language:'codd',query:'SELECT ПАЦИЕНТ WHERE Р/Н = 0 -> W PROJECT W OVER Р/Н -> Empty DIVIDE ВРАЧ-ПАЦИЕНТ BY Empty OVER Р/Н -> RESULT'})).rejects.toThrow('непустой');
    const result=await runQuery({language:'alpha',query:'GET W1 (ВРАЧ.К/В): ВРАЧ.К/В = 0 RANGE W1 X GET W2 (ПАЦИЕНТ.Р/Н): ∀X FALSE'});
    expect(result.intermediateResults?.[0].result.rowCount).toBe(0);
    expect(result.rowCount).toBe(197);
    expect((await runQuery({language:'alpha',query:'GET W1 (ВРАЧ.К/В): ВРАЧ.К/В = 0 RANGE W1 X GET W2 (ПАЦИЕНТ.Р/Н): ∃X TRUE'})).rowCount).toBe(0);
  });
  it('не публикует временные результаты и ограничивает размер выдачи',async()=>{
    await runQuery({language:'codd',query:'PROJECT ВРАЧ OVER К/В -> PrivateResult'});
    await expect(runQuery({language:'codd',query:'PROJECT PrivateResult OVER К/В -> RESULT'})).rejects.toThrow('Неизвестное отношение');
    const result=await runQuery({language:'sql',query:'SELECT a."Р/Н" FROM "ПАЦИЕНТ" a CROSS JOIN "ВРАЧ" b CROSS JOIN "ВРАЧ" c CROSS JOIN "ВРАЧ" d'});
    expect(result.rowCount).toBe(500);
    expect(result.truncated).toBe(true);
  });
  it('учитывает порядок только по запросу и отвергает несовместимые типы',async()=>{
    const a={language:'sql',query:'SELECT "К/В" FROM "ВРАЧ" ORDER BY 1 ASC'} as const;
    const b={language:'sql',query:'SELECT "К/В" FROM "ВРАЧ" ORDER BY 1 DESC'} as const;
    expect((await compareQueries(a,b)).match).toBe(true);
    expect((await compareQueries(a,b,true)).match).toBe(false);
    expect((await compareQueries(a,{language:'sql',query:'SELECT "К/В"::text FROM "ВРАЧ"'})).match).toBe(false);
  });
  it('не даёт роли менять данные и откатывает локальные настройки',async()=>{
    await expect(readOnly(client=>client.query('DELETE FROM medical."ВРАЧ"'))).rejects.toMatchObject({code:'25006'});
    await readOnly(client=>client.query("SET LOCAL application_name = 'private_test'"));
    const result=await readOnly(client=>client.query('SHOW application_name'));
    expect(result.rows[0].application_name).not.toBe('private_test');
  });
});
