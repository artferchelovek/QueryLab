import { createToken, Lexer, type IToken } from 'chevrotain';
import { schema } from '../database/schema.js';

export class InputError extends Error {
  constructor(message: string, public line = 1, public column = 1) { super(message); }
}
export function fail(t: IToken, message: string): never {
  throw new InputError(message, t.startLine, t.startColumn);
}

const token = (name: string, pattern: RegExp, extra = {}) => createToken({name, pattern, ...extra});
const space = token('Whitespace', /\s+/, {group: Lexer.SKIPPED, line_breaks: true});
const comment = token('Comment', /--[^\r\n]*/, {group: Lexer.SKIPPED});
const names = [...new Set(schema.flatMap(r => [r.name, ...r.columns.map(c => c.name)]))]
  .sort((a,b) => b.length-a.length)
  .map(s => s.replace(/[.*+?^\$\{\}()|[\]\\]/g, '\\$&').replaceAll(' ', '[ \\t]+'));
const name = token('Name', new RegExp('(?:'+names.join('|')+')(?![A-Za-zА-Яа-яЁё0-9_])|[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё_0-9]*|"(?:""|[^"\\r\\n])*"', 'i'));
const string = token('String', /'(?:''|[^'\r\n])*'|‘(?:’’|[^’\r\n])*’/);
const number = token('Number', /\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
const symbol = token('Symbol', /->|=>|<=>|>=|<=|!=|<>|\|\||[→↔∃∀∧∨¬⌉≠≥≤=<>+*/%(),:.;−-]/);
const lexer = new Lexer([space, comment, string, number, name, symbol], {ensureOptimizations: false});
const aliases: Record<string,string> = {
  '∃':'EXISTS', 'SOME':'EXISTS', '∀':'EVERY', 'FORALL':'EVERY', '∧':'AND', '∨':'OR',
  '¬':'NOT', '⌉':'NOT', '→':'->', '=>':'->', '↔':'IFF', '<=>':'IFF', '≠':'<>',
  '!=':'<>', '≥':'>=', '≤':'<=', '−':'-', IMPLIES:'->',
};
export const key = (s: string) => s.replace(/[ \t]+/g,' ').toUpperCase();
export const keyword = (t: IToken) => aliases[key(t.image)] ?? key(t.image);
export type Ref = { source?: IToken; attr: IToken };
export type Expr =
  | { kind: 'ref'; ref: Ref }
  | { kind: 'literal'; value: string | null; type: string; at: IToken }
  | { kind: 'unary'; op: string; child: Expr; at: IToken }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; at: IToken }
  | { kind: 'quantifier'; op: string; variable: IToken; body: Expr; at: IToken };

const precedence: Record<string,number> = {
  IFF:1, '->':2, OR:3, AND:4, '=':6, '<>':6, '<':6, '>':6, '<=':6, '>=':6,
  IS:6, LIKE:6, '||':7, '+':8, '-':8, '*':9, '/':9, '%':9,
};

export function identifier(t: IToken) {
  return t.image.startsWith('"') ? t.image.slice(1,-1).replaceAll('""','"') : t.image;
}

export class Parser {
  private cursor = 0;
  private depth = 0;
  private readonly tokens: IToken[];
  private readonly eof: IToken;
  constructor(input: string) {
    const {tokens, errors} = lexer.tokenize(input);
    if (errors.length) throw new InputError('Недопустимый символ', errors[0].line, errors[0].column);
    if (tokens.length > 1500) throw new InputError('Слишком много элементов запроса');
    this.tokens = tokens;
    const lines = input.split(/\r\n|\n|\r/);
    this.eof = {image:'',startOffset:input.length,startLine:lines.length,startColumn:lines.at(-1)!.length+1,tokenType:symbol,tokenTypeIdx:symbol.tokenTypeIdx!};
  }
  get at() { return this.tokens[this.cursor] ?? this.eof; }
  get done() { return this.at === this.eof; }
  peek(offset = 0) { return keyword(this.tokens[this.cursor+offset] ?? this.eof); }
  take() {
    if (this.done) fail(this.at,'Неожиданный конец запроса');
    return this.tokens[this.cursor++];
  }
  accept(s: string) { if (this.peek() === s) return this.take(); }
  expect(s: string) { return this.accept(s) ?? fail(this.at, 'Ожидается ' + s); }
  name() {
    if (this.at.tokenType !== name) fail(this.at,'Ожидается имя');
    return this.take();
  }
  numeric() {
    if (this.at.tokenType !== number) fail(this.at,'Ожидается число');
    return this.take();
  }
  list<T>(next: () => T) {
    const result = [next()];
    while (this.accept(',')) result.push(next());
    return result;
  }
  ref() {
    const first = this.name();
    return this.accept('.') ? {source:first, attr:this.name()} : {attr:first};
  }
  expr(alpha: boolean, min = 1): Expr {
    if (++this.depth > 60) fail(this.at,'Слишком глубокое выражение');
    const t = this.at;
    const op = this.peek();
    let result: Expr;
    if (this.accept('(')) {
      result = this.expr(alpha);
      this.expect(')');
    } else if (['NOT','+','-'].includes(op)) {
      this.take();
      result = {kind:'unary', op, child:this.expr(alpha,op==='NOT'?5:10), at:t};
    } else if (alpha && ['EXISTS','EVERY'].includes(op)) {
      this.take();
      result = {kind:'quantifier',op,variable:this.name(),body:this.expr(alpha,5),at:t};
    } else if (t.tokenType === string) {
      this.take();
      result = {kind:'literal',value:t.image.slice(1,-1).replaceAll(t.image[0]==='‘'?'’’':"''",t.image[0]==='‘'?'’':"'"),type:'string',at:t};
    } else if (t.tokenType === number) {
      result = {kind:'literal',value:this.take().image,type:'number',at:t};
    } else if (['TRUE','FALSE','NULL'].includes(op)) {
      this.take();
      result = {kind:'literal',value:op==='NULL'?null:op.toLowerCase(),type:op==='NULL'?'null':'boolean',at:t};
    } else {
      result = {kind:'ref',ref:this.ref()};
    }
    while (!this.done) {
      const operator = this.peek();
      const rank = precedence[operator];
      if (!rank || rank < min || (!alpha && ['->','IFF'].includes(operator))) break;
      const at = this.take();
      if (operator === 'IS') {
        const negated = this.accept('NOT');
        this.expect('NULL');
        result = {kind:'unary',op:negated?'IS NOT NULL':'IS NULL',child:result,at};
      } else {
        result = {kind:'binary',op:operator,left:result,right:this.expr(alpha,rank+(operator==='->'?0:1)),at};
      }
    }
    this.depth--;
    return result;
  }
}
