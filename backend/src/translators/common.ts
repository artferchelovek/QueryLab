import type { IToken } from 'chevrotain';
import { fail, identifier, key, type Expr, type Ref } from '../parsers/common.js';
import { quote, schema, type Column } from '../database/schema.js';

export type Relation = { sql:string; columns:Column[] };
export type Check = { sql:string; params:(string|null)[]; at:IToken };
export type Statement = { name:string; sql:string; params:(string|null)[]; checks:Check[] };
export type Value = {sql:string; type:string};
export const column = (r: Relation, attr: IToken) =>
  r.columns.find(c => key(c.name)===key(identifier(attr))) ?? fail(attr,'Неизвестный атрибут '+identifier(attr));
export const qualified = (alias:string,c:Column) => quote(alias)+'.'+quote(c.name);

export class Program {
  private readonly relations = new Map<string, Relation>(schema.map(r=>[key(r.name),{sql:'medical.'+quote(r.name),columns:r.columns}]));
  private readonly ctes:string[] = [];
  readonly params:(string|null)[] = [];
  readonly statements:Statement[] = [];

  has(t:IToken) { return this.relations.has(key(identifier(t))); }
  get(t:IToken) {
    return this.relations.get(key(identifier(t))) ?? fail(t,'Неизвестное отношение '+identifier(t));
  }
  query(sql:string) { return this.ctes.length?'WITH '+this.ctes.join(',\n')+'\n'+sql:sql; }
  add(t:IToken, columns:Column[], ownSql:string, checks:Check[] = []) {
    if (this.has(t)) fail(t,'Имя результата уже используется');
    const name=identifier(t);
    const sql = this.query(ownSql);
    this.statements.push({name,sql,params:[...this.params],checks});
    const internal=quote('_step_'+this.statements.length);
    this.ctes.push(internal+' AS ('+ownSql+')');
    this.relations.set(key(name),{sql:internal,columns});
  }
  literal(value:string|null, type:string): Value {
    this.params.push(value);
    return {sql:'$'+this.params.length+'::'+type,type};
  }
}

export function expression(
  expr:Expr, program:Program, ref:(r:Ref)=>Value,
  quantify?:(variable:IToken,op:string,body:Expr)=>Value,
  expected?:string,
):Value {
  const render = (node:Expr, type?:string) => expression(node,program,ref,quantify,type);
  switch(expr.kind) {
    case 'ref': return ref(expr.ref);
    case 'literal': {
      const type = expr.type==='string' ? (['date','time'].includes(expected??'')?expected!:'text')
        : expr.type==='number' ? (expected==='integer' && /^\d{1,9}$/.test(expr.value!)?'integer':'numeric')
        : expr.type==='null' ? (expected??'text') : 'boolean';
      return program.literal(expr.value,type);
    }
    case 'quantifier':
      return quantify?.(expr.variable,expr.op,expr.body) ?? fail(expr.at,'Квантор доступен в ALPHA');
    case 'unary': {
      const child=render(expr.child,expr.op==='NOT'?'boolean':undefined);
      if (expr.op.startsWith('IS ')) return {sql:'('+child.sql+' '+expr.op+')',type:'boolean'};
      if (expr.op==='NOT') {
        if (child.type!=='boolean') fail(expr.at,'Ожидается логическое выражение');
        return {sql:'(NOT '+child.sql+')',type:'boolean'};
      }
      if (!['numeric','integer'].includes(child.type)) fail(expr.at,'Ожидается число');
      return {sql:'('+expr.op+' '+child.sql+')',type:child.type};
    }
    case 'binary': {
      const logical=['AND','OR','IFF','->'].includes(expr.op);
      const arithmetic=['+','-','*','/','%'].includes(expr.op);
      const typeHint=logical?'boolean':undefined;
      const rightFirst=expr.left.kind==='literal' && expr.right.kind!=='literal';
      const first=render(rightFirst?expr.right:expr.left,typeHint);
      const other=render(rightFirst?expr.left:expr.right,typeHint??first.type);
      const [left,right]=rightFirst?[other,first]:[first,other];
      const numeric=['integer','numeric'].includes(left.type)&&['integer','numeric'].includes(right.type);
      if (logical && (left.type!=='boolean'||right.type!=='boolean')) fail(expr.at,'Ожидаются логические операнды');
      if (arithmetic && !numeric) fail(expr.at,'Ожидаются числовые операнды');
      if (['LIKE','||'].includes(expr.op) && (left.type!=='text'||right.type!=='text')) fail(expr.at,'Ожидаются строки');
      if (!numeric && left.type!==right.type) fail(expr.at,'Несовместимые типы операндов');
      const sql=expr.op==='->'?'NOT '+left.sql+' OR '+right.sql:left.sql+' '+(expr.op==='IFF'?'=':expr.op)+' '+right.sql;
      return {sql:'('+sql+')',type:arithmetic?(left.type==='numeric'||right.type==='numeric'?'numeric':'integer'):expr.op==='||'?'text':'boolean'};
    }
  }
}

export function condition(v:Value, at:IToken) {
  if(v.type!=='boolean') fail(at,'Ожидается логическое условие');
  return v.sql;
}
