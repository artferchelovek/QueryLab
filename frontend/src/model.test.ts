import { describe,expect,it } from 'vitest';
import { tsv } from './model';
describe('Копирование результата',()=>{
  it('сохраняет позиции одинаково названных столбцов, NULL и экранирует табуляцию',()=>{
    expect(tsv({columns:[{name:'a',type:25},{name:'a',type:25}],rows:[['tab\tvalue',null]],rowCount:1,truncated:false,executionTimeMs:0})).toBe('a\ta\ntab\\tvalue\tNULL');
  });
});
