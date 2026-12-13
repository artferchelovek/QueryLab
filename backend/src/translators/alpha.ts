import type { IToken } from 'chevrotain';
import { quote } from '../database/schema.js';
import { parseAlpha } from '../parsers/alpha/index.js';
import { fail, identifier, key, type Expr, type Ref } from '../parsers/common.js';
import { Program,column,condition,expression,qualified,type Relation,type Value } from './common.js';

type Binding = { relation:Relation; alias:string };
const id=(t:IToken)=>key(identifier(t));

export function compileAlpha(input:string) {
  const program=new Program();
  const ranges=new Map<string,Relation>();
  for(const step of parseAlpha(input)) {
    if(step.kind==='range') {
      if(program.has(step.variable)||ranges.has(id(step.variable))) fail(step.variable,'Имя переменной уже используется');
      ranges.set(id(step.variable),program.get(step.source));
      continue;
    }
    if(ranges.has(id(step.output))) fail(step.output,'Имя рабочей области уже используется переменной');
    const free=new Map<string,Binding>();
    const bound=new Map<string,Binding>();
    const quantified=new Set<string>();
    function visit(node?:Expr) {
      if(node?.kind==='quantifier') { quantified.add(id(node.variable)); visit(node.body); }
      if(node?.kind==='binary') { visit(node.left); visit(node.right); }
      if(node?.kind==='unary') visit(node.child);
    }
    visit(step.filter);
    let next=0;
    const variable=(t:IToken):Binding=>{
      const name=id(t);
      const scoped=bound.get(name);
      if(scoped) return scoped;
      const previous=free.get(name);
      if(previous) return previous;
      const binding={relation:ranges.get(name)??program.get(t),alias:'v'+(++next)};
      free.set(name,binding);
      return binding;
    };
    const selected=step.targets.flatMap(target=>{
      if(quantified.has(id(target.variable))) fail(target.variable,'Связанная переменная в целевом списке');
      const b=variable(target.variable);
      const columns=target.attr?[column(b.relation,target.attr)]:b.relation.columns;
      return columns.map(c=>({name:c.name,type:c.type,sql:qualified(b.alias,c),variable:target.variable}));
    });
    const output=selected.map(c=>{
      const name=selected.filter(d=>d.name===c.name).length>1 ? identifier(c.variable)+'.'+c.name : c.name;
      return {name,type:c.type};
    });
    if(new Set(output.map(c=>key(c.name))).size!==output.length) fail(step.output,'Повтор одного атрибута в целевом списке');
    const resolve=(ref:Ref):Value=>{
      if(!ref.source) fail(ref.attr,'Укажите переменную перед атрибутом');
      const b=variable(ref.source);
      const c=column(b.relation,ref.attr);
      return {sql:qualified(b.alias,c),type:c.type};
    };
    const quantify=(t:IToken,op:string,body:Expr):Value=>{
      const name=id(t);
      const relation=ranges.get(name)??fail(t,'Квантор требует объявления RANGE');
      const previous=bound.get(name);
      const alias='v'+(++next);
      bound.set(name,{relation,alias});
      const predicate=condition(expression(body,program,resolve,quantify),t);
      if(previous) bound.set(name,previous); else bound.delete(name);
      const every=op==='EVERY';
      return {type:'boolean',sql:(every?'NOT ':'')+'EXISTS (SELECT 1 FROM '+relation.sql+' '+alias+
        ' WHERE '+(every?'('+predicate+') IS NOT TRUE':predicate)+')'};
    };
    const where=step.filter?' WHERE '+condition(expression(step.filter,program,resolve,quantify),step.output):'';
    const order=step.order.map(o=>({sql:resolve(o.ref).sql,direction:o.direction}));
    const from=' FROM '+[...free.values()].map(b=>b.relation.sql+' '+b.alias).join(' CROSS JOIN ');
    const projection=selected.map((c,i)=>c.sql+' AS '+quote(output[i].name)).join(', ');
    const quota=step.quota===undefined?'':' LIMIT '+step.quota;
    let sql='SELECT DISTINCT '+projection+from+where+quota;
    if(order.length) {
      const keys=selected.map(c=>c.sql).join(', ');
      const sort=order.map(o=>o.sql+' '+o.direction).join(', ');
      const hidden=order.map((o,i)=>o.sql+' AS '+quote('_sort_'+i)).join(', ');
      const outer=order.map((o,i)=>quote('_sort_'+i)+' '+o.direction).join(', ');
      sql='SELECT '+output.map(c=>quote(c.name)).join(', ')+' FROM (SELECT DISTINCT ON ('+keys+') '+
        projection+', '+hidden+from+where+' ORDER BY '+keys+', '+sort+') AS sorted ORDER BY '+outer+
        ', '+output.map(c=>quote(c.name)).join(', ')+quota;
    }
    program.add(step.output,output,sql);
  }
  return program.statements;
}
