import { parse } from 'pgsql-parser';
import { schema } from '../database/schema.js';
import { InputError } from '../parsers/common.js';

const relations = new Set(schema.map(r=>r.name));
const functions=new Set(('count sum avg min max bool_and bool_or abs round ceil ceiling floor mod sqrt power lower upper length char_length substring trim btrim ltrim rtrim concat concat_ws left right replace strpos date_part date_trunc extract to_char now row_number rank dense_rank lag lead first_value last_value').split(' '));
const casts=new Set('bool int2 int4 int8 float4 float8 numeric text varchar bpchar date time timestamp timestamptz interval'.split(' '));
const operators=new Set('+ - * / % ^ = <> != < > <= >= || ~~ !~~ ~~* !~~*'.split(' '));
const between=new Set(['BETWEEN','NOT BETWEEN','BETWEEN SYMMETRIC','NOT BETWEEN SYMMETRIC']);
const validOperator=(parts:unknown[])=>parts.length===0 || parts.length===1 && operators.has(parts[0] as string);
const nodes=new Set(('SelectStmt RangeVar RangeSubselect JoinExpr Alias CommonTableExpr ResTarget ColumnRef A_Star A_Const A_Expr A_ArrayExpr A_Indices A_Indirection String Integer Float Boolean Null BoolExpr BooleanTest NullTest SubLink FuncCall TypeCast SortBy WindowDef CaseExpr CaseWhen CoalesceExpr MinMaxExpr GroupingSet GroupingFunc List RowExpr NamedArgExpr').split(' '));
type Ast = Record<string,unknown>;
const obj=(x:unknown)=>x as Ast;
const names=(x:unknown)=>Array.isArray(x)?x.map(n=>obj(obj(n).String??{}).sval):[];
const allowed=(parts:unknown[],set:Set<string>)=>typeof parts.at(-1)==='string' && set.has(parts.at(-1) as string) &&
  (parts.length===1||(parts.length===2&&parts[0]==='pg_catalog'));

export async function validateSql(input:string) {
  function reject(message:string,location:unknown=0):never {
    const prefix=Buffer.from(input).subarray(0,typeof location==='number'?Math.max(0,location):0).toString();
    const lines=prefix.split('\n');
    throw new InputError(message,lines.length,lines.at(-1)!.length+1);
  }
  let parsed;
  try { parsed=await parse(input); }
  catch(e) {
    const error=e as {cursorpos?:number; sqlDetails?:{cursorPosition?:number}};
    return reject('Синтаксическая ошибка SQL',error.sqlDetails?.cursorPosition??error.cursorpos);
  }
  if(parsed.stmts.length!==1 || !parsed.stmts[0].stmt?.SelectStmt)
    reject('Разрешён один запрос SELECT, включая WITH');
  let visits=0;
  function select(statement:Ast, inherited:Set<string>, depth:number) {
    if(statement.intoClause || statement.lockingClause) reject('SELECT INTO и блокировки строк запрещены');
    const scope=new Set(inherited);
    const withClause=obj(statement.withClause??{});
    const ctes=(withClause.ctes??[]) as Ast[];
    if(withClause.recursive) for(const entry of ctes) scope.add(obj(entry.CommonTableExpr).ctename as string);
    for(const entry of ctes) {
      const cte=obj(entry.CommonTableExpr);
      const query=obj(cte.ctequery);
      if(!query?.SelectStmt || cte.search_clause || cte.cycle_clause) reject('CTE должен содержать SELECT',cte.location);
      walk(query,scope,depth+1);
      scope.add(cte.ctename as string);
    }
    for(const [field,value] of Object.entries(statement)) {
      if(field!=='withClause') walk(value,scope,depth+1);
    }
  }
  function walk(value:unknown,scope:Set<string>,depth:number):void {
    if(++visits>6000 || depth>100) reject('Запрос слишком сложный');
    if(Array.isArray(value)) { for(const child of value) walk(child,scope,depth+1); return; }
    if(!value||typeof value!=='object') return;
    for(const [tag,payload] of Object.entries(value)) {
      const n=obj(payload);
      if(/^[A-Z]/.test(tag) && !nodes.has(tag)) reject('Конструкция SQL запрещена',n?.location);
      switch(tag) {
        case 'SelectStmt': select(n,scope,depth+1); continue;
        case 'RangeVar':
          if(n.catalogname || !(n.schemaname==='medical' && relations.has(n.relname as string) ||
             !n.schemaname && (scope.has(n.relname as string)||relations.has(n.relname as string))))
            reject('Отношение недоступно',n.location);
          break;
        case 'FuncCall':
          if(!allowed(names(n.funcname),functions)) reject('Функция недоступна',n.location);
          break;
        case 'TypeCast':
          if(!allowed(names(obj(n.typeName).names),casts)) reject('Тип приведения недоступен',n.location);
          break;
        case 'A_Expr':
          if(!validOperator(names(n.name)) && !(String(n.kind).includes('BETWEEN') && between.has(names(n.name)[0] as string)))
            reject('Оператор недоступен',n.location);
          break;
        case 'SubLink':
          if(!validOperator(names(n.operName))) reject('Оператор недоступен',n.location);
          break;
        case 'SortBy':
          if(n.useOp) reject('ORDER BY USING запрещён',n.location);
          break;
        case 'ColumnRef':
          if(names(n.fields).some(f=>['tableoid','xmin','xmax','cmin','cmax','ctid'].includes(f as string)))
            reject('Системный столбец недоступен',n.location);
          break;
      }
      walk(payload,scope,depth+1);
    }
  }
  walk(parsed.stmts[0].stmt,new Set(),0);
}
