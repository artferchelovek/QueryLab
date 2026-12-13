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
export async function api<T>(url:string,body?:unknown):Promise<T> {
  const response=await fetch('/api'+url, body===undefined?undefined:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok||result===null) throw new ApiError(result?.error?.message??'Сервис временно недоступен',result?.error?.line,result?.error?.column);
  return result as T;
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
