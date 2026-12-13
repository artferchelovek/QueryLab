export const languages={codd:'Кодда',alpha:'ALPHA',sql:'SQL'} as const;
export type Language=keyof typeof languages;
export const defaults:Record<Language,string>={
  codd:"SELECT ВРАЧ WHERE К/Б = 5 -> T1\nPROJECT T1 OVER Фамилия -> RESULT",
  alpha:"GET W (ВРАЧ.Фамилия): ВРАЧ.К/Б = 5",
  sql:'SELECT DISTINCT "Фамилия"\nFROM "ВРАЧ"\nWHERE "К/Б" = 5;',
};
export type Relation={name:string;columns:{name:string;type:string}[];primaryKey:string[];foreignKeys:{columns:string[];relation:string}[]};
export type Result={columns:{name:string;type:number}[];rows:unknown[][];rowCount:number;truncated:boolean;executionTimeMs:number;generatedSql?:string;intermediateResults?:{name:string;result:Result}[]};
export type Task={id:number;title:string;columns:string[];hint:string};
export type Check={match:boolean;result:Result;notice:string};
export class ApiError extends Error {
  constructor(message:string,public line?:number,public column?:number){super(message);}
}
async function json(response:Response) {
  const result=await response.json().catch(()=>null);
  if(!response.ok||result===null) throw new ApiError(result?.error?.message??'Сервис временно недоступен',result?.error?.line,result?.error?.column);
  return result;
}

export async function api<T>(url:string,body?:unknown,onStatus?:(status:'queued'|'running')=>void):Promise<T> {
  const headers:Record<string,string>={};
  if(body!==undefined) headers['Content-Type']='application/json';
  if(onStatus) headers.Prefer='respond-async';
  const response=await fetch('/api'+url,{headers,...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
  const result=await json(response);
  if(response.status!==202) return result as T;

  onStatus?.('queued');
  for(;;) {
    await new Promise(resolve=>setTimeout(resolve,1000));
    const job=await json(await fetch('/api/jobs/'+encodeURIComponent(result.id),{cache:'no-store'}));
    if(job.status==='complete') return job.result as T;
    if(job.status==='failed') throw new ApiError(job.error.message,job.error.line,job.error.column);
    if(job.status==='queued'||job.status==='running') onStatus?.(job.status);
    else throw new ApiError('Получен неизвестный статус заявки');
  }
}
export function local<T>(key:string,fallback:T):T {
  try { return JSON.parse(localStorage.getItem('querylab.'+key)??'null')??fallback; }
  catch { return fallback; }
}
export function save(key:string,value:unknown) {
  try { localStorage.setItem('querylab.'+key,JSON.stringify(value)); } catch {}
}
export const cell=(value:unknown)=>value===null?'NULL':typeof value==='object'?JSON.stringify(value):String(value);
export const tsv=(r:Result)=>[r.columns.map(c=>c.name),...r.rows.map(row=>row.map(cell))]
  .map(row=>row.map(value=>value.replaceAll('\t','\\t').replaceAll('\n','\\n').replaceAll('\r','\\r')).join('\t')).join('\n');
