import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { browse,compareQueries,queryInput,runQuery } from '../services/queries.js';
import { InputError } from '../parsers/common.js';
import { schema } from '../database/schema.js';
import { readOnly } from '../database/pool.js';
import { QueryQueue } from '../services/query-queue.js';
import { queryLimits } from '../services/query-limits.js';
import { QueryJobs } from '../services/query-jobs.js';
import { formatError } from './errors.js';
import { exercises } from '../exercises/index.js';

const queue=new QueryQueue(queryLimits.concurrency);
const jobs=new QueryJobs(queue);

function queued<Params>(work:(input:Pick<express.Request<Params>,'body'|'params'>)=>Promise<unknown>):express.RequestHandler<Params> {
  return async (req,res)=>{
    const input={body:req.body,params:req.params};
    if(req.get('Prefer')==='respond-async') {
      const id=jobs.submit(()=>work(input),err=>formatError(err,input.body).error);
      res.set('Cache-Control','no-store').set('Preference-Applied','respond-async')
        .location('/api/jobs/'+id).status(202).json({id});
      return;
    }
    const controller=new AbortController();
    const disconnect=()=>controller.abort();
    res.once('close',disconnect);
    try {
      if(res.destroyed) return;
      const result=await queue.run(controller.signal,()=>work(input));
      if(!res.destroyed) res.json(result);
    } catch(error) {
      if(!controller.signal.aborted) throw error;
    } finally {
      res.off('close',disconnect);
    }
  };
}

const checkDatabase=()=>readOnly(client=>client.query('SELECT 1 FROM medical."БОЛЬНИЦА" LIMIT 1'));
let healthCheck:ReturnType<typeof checkDatabase>|undefined;

export const api=express.Router();
api.get('/health',async (_req,res)=>{
  healthCheck ??= checkDatabase().finally(()=>{healthCheck=undefined;});
  await healthCheck;
  res.json({status:'ok'});
});
api.get('/jobs/:id',rateLimit({windowMs:60_000,limit:1200,standardHeaders:'draft-8',legacyHeaders:false}),
  (req,res)=>{
    res.set('Cache-Control','no-store');
    const job=jobs.get(req.params.id);
    if(!job) {
      res.status(404).json({error:{message:'Заявка больше недоступна. Выполните запрос снова.'}});
      return;
    }
    res.json(job);
  });
api.use(rateLimit({windowMs:60_000,limit:90,standardHeaders:'draft-8',legacyHeaders:false,
  message:{error:{message:'Слишком много запросов, повторите через минуту'}}}));
api.use(express.json({limit:'48kb'}));
api.get('/schema',(_req,res)=>{res.json(schema);});
api.get('/tables/:name',queued<{name:string}>(req=>browse(req.params.name)));
api.post('/query',queued(req=>runQuery(queryInput(req.body))));
api.post('/compare',queued(async req=>{
  if(req.body?.ordered!==undefined && typeof req.body.ordered!=='boolean') throw new InputError('ordered должен быть логическим значением');
  return compareQueries(queryInput(req.body?.left),queryInput(req.body?.right),req.body?.ordered);
}));
api.get('/exercises',(_req,res)=>{res.json(exercises.map(({answers,...rest})=>rest));});
api.get('/exercises/:id/answer',(req,res)=>{
  const task=exercises.find(t=>String(t.id)===req.params.id);
  if(!task) throw new InputError('Неизвестное задание');
  res.json(task.answers);
});
api.post('/exercises/:id/check',queued<{id:string}>(async req=>{
  const task=exercises.find(t=>String(t.id)===req.params.id);
  if(!task) throw new InputError('Неизвестное задание');
  const q=queryInput(req.body);
  return compareQueries(q,{language:q.language,query:task.answers[q.language]});
}));
