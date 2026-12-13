import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildMessages,parseHint} from './ollama.mjs';

test('preserves query lines and intent for ALPHA',()=>{
  const messages=buildMessages({mode:'diagnose',language:'alpha',
    query:'RANGE ВРАЧ X\r\nGET W (X.Фамилия)',intent:'Фамилии врачей больницы 5',schema:'ВРАЧ (К/Б)',diagnostic:''});
  const data=JSON.parse(messages[1].content);
  assert.match(messages[0].content,/RANGE/);
  assert.equal(data.intent,'Фамилии врачей больницы 5');
  assert.equal(data.code,'1 | RANGE ВРАЧ X\n2 | GET W (X.Фамилия)');
  assert.throws(()=>buildMessages({language:'__proto__'}));
});

test('rejects invented line numbers and malformed model output',()=>{
  const answer=parseHint(JSON.stringify({summary:'Исправьте условие',findings:[
    {line:2,text:' Уточните фильтр '},{line:3,text:'За пределами запроса'},{line:0,text:'Нулевой номер'},
  ]}),2);
  assert.deepEqual(answer.findings,[{line:2,text:'Уточните фильтр'}]);
  assert.throws(()=>parseHint('{}',2));
});
