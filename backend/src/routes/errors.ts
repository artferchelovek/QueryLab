import { InputError } from '../parsers/common.js';

const publicErrors:Record<string,string>={
  '42601':'Синтаксическая ошибка SQL','42703':'Неизвестный столбец','42P01':'Неизвестное отношение',
  '42702':'Неоднозначная ссылка на столбец','42883':'Не найдена операция для этих типов',
  '42804':'Несовместимые типы','42803':'Некорректная группировка','22012':'Деление на ноль',
  '22P02':'Неверное значение','22007':'Неверный формат даты или времени','57014':'Превышено время выполнения',
  '42501':'Доступ запрещён','54000':'Превышен лимит ресурсов','53400':'Превышен лимит ресурсов',
};

export function formatError(error:unknown, body?:{language?:string;query?:unknown}) {
  if(error instanceof InputError) {
    return {status:400,error:{message:error.message,line:error.line,column:error.column}};
  }
  const err=(error??{}) as {type?:string;code?:string;position?:string};
  if(err.type==='entity.too.large'||err.type==='entity.parse.failed') {
    return {status:err.type==='entity.too.large'?413:400,error:{message:'Недопустимый размер или формат JSON'}};
  }
  const message=err.code && Object.hasOwn(publicErrors,err.code)?publicErrors[err.code]:undefined;
  const query=body?.query;
  let position={};
  if(message && body?.language==='sql' && typeof query==='string' && Number(err.position)>0) {
    const lines=Array.from(query).slice(0,Number(err.position)-1).join('').split('\n');
    position={line:lines.length,column:lines.at(-1)!.length+1};
  }
  return {status:message?400:503,error:{message:message??'Сервис временно недоступен',...position}};
}
