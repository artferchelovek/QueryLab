type Waiting = { start:()=>void };

export class QueryQueue {
  private active=0;
  private readonly waiting=new Set<Waiting>();

  constructor(private readonly concurrency:number) {}

  async run<T>(signal:AbortSignal, work:()=>Promise<T>):Promise<T> {
    await this.acquire(signal);
    try {
      signal.throwIfAborted();
      return await work();
    } finally {
      const next=this.waiting.values().next().value;
      if(next) {
        this.waiting.delete(next);
        next.start();
      } else {
        this.active--;
      }
    }
  }

  private async acquire(signal:AbortSignal):Promise<void> {
    signal.throwIfAborted();
    if(this.active<this.concurrency) {
      this.active++;
      return;
    }
    return new Promise<void>((resolve,reject)=>{
      const cancel=()=>{
        this.waiting.delete(entry);
        reject(signal.reason);
      };
      const entry:Waiting={start:()=>{
        signal.removeEventListener('abort',cancel);
        resolve();
      }};
      this.waiting.add(entry);
      signal.addEventListener('abort',cancel,{once:true});
    });
  }
}
