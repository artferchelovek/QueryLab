import type { IToken } from 'chevrotain';
import { Parser, fail, type Expr } from '../common.js';

export type CoddStep = { op: string; left: IToken; right?: IToken; over: IToken[]; filter?: Expr; output: IToken };

export function parseCodd(input: string) {
  const p = new Parser(input);
  const steps: CoddStep[] = [];
  while (!p.done) {
    const op = p.peek();
    if (!['SELECT','PROJECT','UNION','MINUS','INTERSECT','JOIN','TIMES','DIVIDE'].includes(op))
      fail(p.at,'Ожидается операция Кодда');
    p.take();
    const left = p.name();
    const filter = op==='SELECT' ? (p.expect('WHERE'), p.expr(false)) : undefined;
    const right = ['SELECT','PROJECT'].includes(op) ? undefined : (p.expect(op==='DIVIDE'?'BY':'AND'),p.name());
    const over = ['PROJECT','JOIN','DIVIDE'].includes(op) ? (p.expect('OVER'),p.list(()=>p.name())) : [];
    p.expect('->');
    steps.push({op,left,right,filter,over,output:p.name()});
    p.accept(';');
    if (steps.length > 24) fail(p.at,'Допустимо до 24 операций');
  }
  if (!steps.length) fail(p.at,'Введите запрос');
  return steps;
}
