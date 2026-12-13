import type { IToken } from 'chevrotain';
import { Parser, fail, type Ref, type Expr } from '../common.js';

export type Target = { variable: IToken; attr?: IToken };
export type AlphaStep =
 | { kind:'range'; source:IToken; variable:IToken }
 | { kind:'get'; output:IToken; quota?:number; targets:Target[]; filter?:Expr; order:{ref:Ref; direction:string}[] };

export function parseAlpha(input:string) {
  const p = new Parser(input);
  const steps: AlphaStep[] = [];
  while (!p.done) {
    if (p.accept('RANGE')) {
      steps.push({kind:'range',source:p.name(),variable:p.name()});
    } else {
      p.expect('GET');
      const output = p.name();
      p.expect('(');
      let quota: number | undefined;
      if (p.at.tokenType.name==='Number') {
        const t = p.numeric();
        quota = Number(t.image);
        if (!Number.isSafeInteger(quota) || quota<1 || !/^\d+$/.test(t.image)) fail(t,'Квота должна быть положительным целым числом');
        p.expect(')');
        p.expect('(');
      }
      const targets = p.list(()=>{
        const variable = p.name();
        return {variable,attr:p.accept('.')?p.name():undefined};
      });
      p.expect(')');
      const colon = p.accept(':');
      const filter = colon && !['UP','DOWN'].includes(p.peek()) ? p.expr(true) : undefined;
      const order: {ref:Ref;direction:string}[] = [];
      while (['UP','DOWN'].includes(p.peek())) {
        const direction = p.peek()==='UP'?'ASC':'DESC';
        p.take();
        order.push(...p.list(()=>({ref:p.ref(),direction})));
      }
      steps.push({kind:'get',output,quota,targets,filter,order});
    }
    p.accept(';');
    if (steps.length>48) fail(p.at,'Слишком много команд');
  }
  if (steps.at(-1)?.kind!=='get') fail(p.at,'Запрос должен завершаться GET');
  return steps;
}
