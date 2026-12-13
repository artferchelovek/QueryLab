import { InputError,fail } from '../parsers/common.js';
import { compileAlpha } from '../translators/alpha.js';
import { compileCodd } from '../translators/codd.js';
import { validateSql } from '../validators/sql.js';
import { fetchRows,readOnly,type Result } from '../database/pool.js';
import { quote,schema } from '../database/schema.js';
import type { PoolClient } from 'pg';

export type Language='codd'|'alpha'|'sql';
export type Query={language:Language; query:string};
export type QueryResult=Result & {generatedSql?:string; intermediateResults?:{name:string;result:Result}[]};
export function queryInput(body:unknown):Query {
  const {language,query}= (body??{}) as Partial<Query>;
  if(!['codd','alpha','sql'].includes(language??'')||typeof query!=='string'||!query.trim()||query.length>16000)
    throw new InputError('Укажите язык и запрос длиной от 1 до 16000 символов');
  return {language:language!,query};
}

async function prepare(q:Query) {
  if(q.language==='sql') {
    await validateSql(q.query);
    return [{name:'RESULT',sql:q.query,params:[],checks:[]}];
  }
  return (q.language==='alpha'?compileAlpha:compileCodd)(q.query);
}

async function execute(client:PoolClient,steps:Awaited<ReturnType<typeof prepare>>,deadline:number,preview:boolean):Promise<QueryResult> {
  const intermediateResults:{name:string;result:Result}[]=[];
  let final:Result|undefined;
  const started=performance.now();
  for(const [i,step] of steps.entries()) {
    for(const check of step.checks) {
      const response=await fetchRows(client,check.sql,check.params,deadline);
      if(!response.rows[0]?.[0]) fail(check.at,'DIVIDE требует непустой делитель');
    }
    if(i===steps.length-1) final=await fetchRows(client,step.sql,step.params,deadline);
    else if(preview) intermediateResults.push({name:step.name,result:await fetchRows(client,step.sql,step.params,deadline)});
  }
  return {...final!,executionTimeMs:Math.round(performance.now()-started),...(preview?{
    intermediateResults,generatedSql:steps.map(s=>'-- '+s.name.replace(/[\r\n]/g,' ')+'\n'+s.sql).join(';\n\n'),
  }:{})};
}

export async function runQuery(q:Query) {
  const steps=await prepare(q);
  return readOnly(client=>execute(client,steps,performance.now()+3000,q.language!=='sql'));
}

export async function browse(name:string) {
  const table=schema.find(r=>r.name===name);
  if(!table) throw new InputError('Неизвестное отношение');
  return readOnly(client=>fetchRows(client,'SELECT * FROM medical.'+quote(table.name)+
    ' ORDER BY '+table.primaryKey.map(quote).join(', '),[],performance.now()+3000));
}

export function sameResult(a:Result,b:Result,ordered=false) {
  if(a.truncated||b.truncated) throw new InputError('Результат усечён. Сравнение невозможно');
  if(a.columns.length!==b.columns.length) return false;
  const typeFamily=(oid:number)=>[20,21,23,700,701,1700].includes(oid)?'number':[18,25,1042,1043].includes(oid)?'text':String(oid);
  const aNames=a.columns.map(c=>c.name.toUpperCase());
  const bNames=b.columns.map(c=>c.name.toUpperCase());
  const matched=new Set(aNames).size===aNames.length && new Set(bNames).size===bNames.length && bNames.every(n=>aNames.includes(n));
  const indexes=bNames.map((name,i)=>matched?aNames.indexOf(name):i);
  if(indexes.some((j,i)=>typeFamily(a.columns[j].type)!==typeFamily(b.columns[i].type))) return false;
  const normalize=(value:unknown,type:number)=>{
    if(value===null||typeFamily(type)!=='number') return value;
    return String(value).replace(/(\.\d*?[1-9])0+$/,'$1').replace(/\.0+$/,'');
  };
  const tuples=(r:Result,order:number[])=>[...new Set(r.rows.map(row=>JSON.stringify(order.map(i=>normalize(row[i],r.columns[i].type)))))];
  const x=tuples(a,indexes), y=tuples(b,bNames.map((_,i)=>i));
  if(!ordered) { x.sort(); y.sort(); }
  return x.length===y.length && x.every((row,i)=>row===y[i]);
}

export async function compareQueries(left:Query,right:Query,ordered=false) {
  const a=await prepare(left), b=await prepare(right);
  return readOnly(async client=>{
    const deadline=performance.now()+5000;
    const lr=await execute(client,a,Math.min(deadline,performance.now()+3000),false);
    const rr=await execute(client,b,Math.min(deadline,performance.now()+3000),false);
    return {match:sameResult(lr,rr,ordered),result:lr,notice:'Совпадение на одном наборе данных не доказывает общую эквивалентность.'};
  });
}
