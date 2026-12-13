import express from 'express';
import { api } from './routes/api.js';
import { InputError } from './parsers/common.js';
import { stopPool } from './database/pool.js';

const app=express();
app.disable('x-powered-by');
app.set('trust proxy',process.env.BEHIND_NGINX==='1'?1:false);
app.use('/api',api);
app.use((_req,res)=>{res.status(404).json({error:{message:'Маршрут не найден'}});});
const publicErrors:Record<string,string>={
  '42601':'Синтаксическая ошибка SQL','42703':'Неизвестный столбец','42P01':'Неизвестное отношение',
  '42702':'Неоднозначная ссылка на столбец','42883':'Не найдена операция для этих типов',
  '42804':'Несовместимые типы','42803':'Некорректная группировка','22012':'Деление на ноль',
  '22P02':'Неверное значение','22007':'Неверный формат даты или времени','57014':'Превышено время выполнения',
  '42501':'Доступ запрещён','54000':'Превышен лимит ресурсов','53400':'Превышен лимит ресурсов',
};
const handleError:express.ErrorRequestHandler=(err,req,res,_next)=>{
  if(err instanceof InputError) {
    res.status(400).json({error:{message:err.message,line:err.line,column:err.column}}); return;
  }
  if(err.type==='entity.too.large'||err.type==='entity.parse.failed') {
    res.status(err.status).json({error:{message:'Недопустимый размер или формат JSON'}}); return;
  }
  const message=publicErrors[err.code];
  const query=req.body?.query;
  let position={};
  if(message && req.body?.language==='sql' && typeof query==='string' && Number(err.position)>0) {
    const lines=Array.from(query).slice(0,Number(err.position)-1).join('').split('\n');
    position={line:lines.length,column:lines.at(-1)!.length+1};
  }
  res.status(message?400:503).json({error:{message:message??'Сервис временно недоступен',...position}});
};
app.use(handleError);
const server=app.listen(Number(process.env.PORT??3001),'0.0.0.0');
server.requestTimeout=15_000;
process.on('SIGTERM',()=>server.close(()=>void stopPool()));
