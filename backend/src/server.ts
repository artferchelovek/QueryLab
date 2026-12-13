import express from 'express';
import { api } from './routes/api.js';
import { formatError } from './routes/errors.js';
import { stopPool } from './database/pool.js';

const app=express();
app.disable('x-powered-by');
app.set('trust proxy',process.env.BEHIND_NGINX==='1'?1:false);
app.use('/api',api);
app.use((_req,res)=>{res.status(404).json({error:{message:'Маршрут не найден'}});});
const handleError:express.ErrorRequestHandler=(err,req,res,_next)=>{
  const {status,error}=formatError(err,req.body);
  res.status(status).json({error});
};
app.use(handleError);
const server=app.listen(Number(process.env.PORT??3001),'0.0.0.0');
server.requestTimeout=15_000;
process.on('SIGTERM',()=>server.close(()=>void stopPool()));
