import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { browse,compareQueries,queryInput,runQuery } from '../services/queries.js';
import { InputError } from '../parsers/common.js';
import { schema } from '../database/schema.js';
import { readOnly } from '../database/pool.js';
import { exercises } from '../exercises/index.js';

export const api=express.Router();
api.get('/health',async (_req,res)=>{
  await readOnly(client=>client.query('SELECT 1 FROM medical."БОЛЬНИЦА" LIMIT 1'));
  res.json({status:'ok'});
});
api.use(rateLimit({windowMs:60_000,limit:90,standardHeaders:'draft-8',legacyHeaders:false,
  message:{error:{message:'Слишком много запросов, повторите через минуту'}}}));
api.use(express.json({limit:'48kb'}));
api.get('/schema',(_req,res)=>{res.json(schema);});
api.get('/tables/:name',async(req,res)=>{res.json(await browse(req.params.name));});
api.post('/query',async(req,res)=>{res.json(await runQuery(queryInput(req.body)));});
api.post('/compare',async(req,res)=>{
  if(req.body?.ordered!==undefined && typeof req.body.ordered!=='boolean') throw new InputError('ordered должен быть логическим значением');
  res.json(await compareQueries(queryInput(req.body?.left),queryInput(req.body?.right),req.body?.ordered));
});
api.get('/exercises',(_req,res)=>{res.json(exercises.map(({answers,...rest})=>rest));});
api.get('/exercises/:id/answer',(req,res)=>{
  const task=exercises.find(t=>String(t.id)===req.params.id);
  if(!task) throw new InputError('Неизвестное задание');
  res.json(task.answers);
});
api.post('/exercises/:id/check',async(req,res)=>{
  const task=exercises.find(t=>String(t.id)===req.params.id);
  if(!task) throw new InputError('Неизвестное задание');
  const q=queryInput(req.body);
  res.json(await compareQueries(q,{language:q.language,query:task.answers[q.language]}));
});
