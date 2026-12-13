import { afterEach,expect,it,vi } from 'vitest';
import { QueryQueue } from '../src/services/query-queue.js';
import { QueryJobs } from '../src/services/query-jobs.js';

afterEach(()=>vi.useRealTimers());

it('принимает больше 12 ожидающих, сохраняет FIFO и освобождает слот при ошибке',async()=>{
  const queue=new QueryQueue(2);
  const signal=new AbortController().signal;
  const order:number[]=[];
  const first=Promise.withResolvers<void>();
  const second=Promise.withResolvers<void>();
  const a=queue.run(signal,()=>{order.push(0);return first.promise;});
  const b=queue.run(signal,()=>{order.push(1);return second.promise;});
  const followers=Array.from({length:15},(_,index)=>queue.run(signal,async()=>{
    order.push(index+2);
    if(index===0) throw new Error('test');
  }));
  const failed=expect(followers[0]).rejects.toThrow('test');
  await Promise.resolve();
  expect(order).toEqual([0,1]);
  first.resolve();
  await Promise.all([a,failed,...followers.slice(1)]);
  expect(order).toEqual(Array.from({length:17},(_,index)=>index));
  second.resolve();
  await b;
});

it('сохраняет асинхронную заявку после шести секунд ожидания и отдаёт результат',async()=>{
  vi.useFakeTimers();
  const queue=new QueryQueue(1);
  const jobs=new QueryJobs(queue);
  const gate=Promise.withResolvers<void>();
  const first=queue.run(new AbortController().signal,()=>gate.promise);
  const id=jobs.submit(async()=>42,()=>({message:'unexpected'}));
  await vi.advanceTimersByTimeAsync(10_000);
  expect(jobs.get(id)).toEqual({status:'queued'});
  gate.resolve();
  await first;
  await vi.advanceTimersByTimeAsync(0);
  expect(jobs.get(id)).toEqual({status:'complete',result:42});
  await vi.advanceTimersByTimeAsync(60_000);
  expect(jobs.get(id)).toBeUndefined();
});

it('сохраняет структурированную ошибку асинхронной заявки',async()=>{
  vi.useFakeTimers();
  const jobs=new QueryJobs(new QueryQueue(1));
  const id=jobs.submit(async()=>{throw new Error('test');},()=>({message:'Ошибка',line:2,column:3}));
  await vi.advanceTimersByTimeAsync(0);
  expect(jobs.get(id)).toEqual({status:'failed',error:{message:'Ошибка',line:2,column:3}});
});

it('отменяет отключившийся синхронный запрос в очереди',async()=>{
  const queue=new QueryQueue(1);
  const active=Promise.withResolvers<void>();
  const run=queue.run(new AbortController().signal,()=>active.promise);
  const disconnected=new AbortController();
  const work=vi.fn(async()=>{});
  const cancelled=queue.run(disconnected.signal,work);
  disconnected.abort();
  await expect(cancelled).rejects.toMatchObject({name:'AbortError'});
  active.resolve();
  await run;
  expect(work).not.toHaveBeenCalled();
});
