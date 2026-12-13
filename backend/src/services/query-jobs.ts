import { randomUUID } from 'node:crypto';
import type { QueryQueue } from './query-queue.js';

export type QueryJob =
  | {status:'queued'|'running'}
  | {status:'complete';result:unknown}
  | {status:'failed';error:{message:string;line?:number;column?:number}};

export class QueryJobs {
  private readonly jobs=new Map<string,QueryJob>();

  constructor(private readonly queue:QueryQueue, private readonly resultTtlMs=60_000) {}

  submit(work:()=>Promise<unknown>, onError:(err:unknown)=>Extract<QueryJob,{status:'failed'}>['error']) {
    const id=randomUUID();
    this.jobs.set(id,{status:'queued'});
    void this.queue.run(new AbortController().signal,async()=>{
      this.jobs.set(id,{status:'running'});
      return work();
    }).then(
      result=>this.finish(id,{status:'complete',result}),
      error=>this.finish(id,{status:'failed',error:onError(error)}),
    );
    return id;
  }

  get(id:string) { return this.jobs.get(id); }

  private finish(id:string,job:QueryJob) {
    this.jobs.set(id,job);
    setTimeout(()=>this.jobs.delete(id),this.resultTtlMs).unref();
  }
}
