import { parseCodd } from '../parsers/codd/index.js';
import { fail, identifier, key } from '../parsers/common.js';
import { quote } from '../database/schema.js';
import { Program,column,condition,expression,qualified,type Check } from './common.js';

export function compileCodd(input:string) {
  const program=new Program();
  for(const step of parseCodd(input)) {
    const {op,left,right,filter,output}=step;
    const r=program.get(left);
    const s=right && program.get(right);
    const over=step.over.map(t=>column(r,t));
    if(new Set(over).size!==over.length) fail(output,'Повтор атрибута в OVER');
    const common=s?r.columns.filter(c=>s.columns.some(d=>d.name===c.name)):[];
    const compatible = () => {
      if(!s || s.columns.length!==common.length || common.some(c=>s.columns.find(d=>c.name===d.name)?.type!==c.type))
        fail(right??output,'Несовместимые заголовки');
    };
    const list=(cols:typeof r.columns, alias:string)=>cols.map(c=>qualified(alias,c)).join(', ');
    const fromR=r.sql+' r';
    const fromS=s?.sql+' s';
    let columns=r.columns;
    let sql:string;
    const checks:Check[]=[];
    switch(op) {
      case 'SELECT': {
        const value=expression(filter!,program,ref=>{
          if(ref.source && key(identifier(ref.source))!==key(identifier(left))) fail(ref.source,'Ожидается '+identifier(left));
          const c=column(r,ref.attr);
          return {sql:qualified('r',c),type:c.type};
        });
        sql='SELECT DISTINCT r.* FROM '+fromR+' WHERE '+condition(value,left);
        break;
      }
      case 'PROJECT':
        columns=over;
        sql='SELECT DISTINCT '+list(columns,'r')+' FROM '+fromR;
        break;
      case 'TIMES':
        if(common.length) fail(right!,'TIMES требует непересекающиеся заголовки');
        columns=[...r.columns,...s!.columns];
        sql='SELECT DISTINCT r.*, s.* FROM '+fromR+' CROSS JOIN '+fromS;
        break;
      case 'JOIN': {
        if(common.length!==over.length || over.some(c=>!common.includes(c))) fail(output,'OVER должен перечислять все общие атрибуты JOIN');
        if(over.some(c=>s!.columns.find(d=>d.name===c.name)?.type!==c.type)) fail(output,'Типы общих атрибутов различаются');
        const extra=s!.columns.filter(c=>!over.some(d=>d.name===c.name));
        columns=[...r.columns,...extra];
        sql='SELECT DISTINCT r.*'+(extra.length?', '+list(extra,'s'):'')+' FROM '+fromR+' JOIN '+fromS+' USING ('+over.map(c=>quote(c.name)).join(', ')+')';
        break;
      }
      case 'DIVIDE': {
        compatible();
        if(over.length!==s!.columns.length || over.some(c=>!common.includes(c))) fail(output,'OVER должен совпадать с заголовком делителя');
        columns=r.columns.filter(c=>!over.includes(c));
        if(!columns.length) fail(output,'Степень делимого должна превышать степень делителя');
        checks.push({sql:program.query('SELECT EXISTS (SELECT 1 FROM '+s!.sql+') AS nonempty'),params:[...program.params],at:right!});
        const equal=(cols:typeof columns, alias:string)=>cols.map(c=>qualified('x',c)+' IS NOT DISTINCT FROM '+qualified(alias,c)).join(' AND ');
        sql='SELECT DISTINCT '+list(columns,'r')+' FROM '+fromR+
          ' WHERE NOT EXISTS (SELECT 1 FROM '+fromS+' WHERE NOT EXISTS (SELECT 1 FROM '+r.sql+
          ' x WHERE '+equal(columns,'r')+' AND '+equal(over,'s')+'))';
        break;
      }
      default:
        compatible();
        if(common.length!==r.columns.length) fail(right!,'Несовместимые заголовки');
        sql='SELECT '+list(columns,'r')+' FROM '+fromR+' '+(op==='MINUS'?'EXCEPT':op)+' SELECT '+list(columns,'s')+' FROM '+fromS;
    }
    program.add(output,columns,sql,checks);
  }
  return program.statements;
}
