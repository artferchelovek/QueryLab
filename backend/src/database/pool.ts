import pg, {type PoolClient} from 'pg';
import Cursor from 'pg-cursor';
import { queryLimits } from '../services/query-limits.js';
import { InputError } from '../parsers/common.js';

const pool=new pg.Pool({
  host:process.env.PGHOST??'localhost', port:Number(process.env.PGPORT??5432),
  database:process.env.PGDATABASE??'querylab', user:'querylab',
  password:process.env.QUERYLAB_DB_PASSWORD, max:queryLimits.concurrency+1, connectionTimeoutMillis:1500,
});
pool.on('error',()=>console.error('Неактивное соединение с PostgreSQL закрыто'));

export async function readOnly<T>(run:(client:PoolClient)=>Promise<T>):Promise<T> {
  let client:PoolClient|undefined;
  let discard=false;
  try {
    client=await pool.connect();
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL search_path = pg_catalog, medical, pg_temp");
    await client.query("SET LOCAL statement_timeout = '3s'");
    return await run(client);
  } finally {
    try { await client?.query('ROLLBACK'); }
    catch { discard=true; }
    client?.release(discard);
  }
}

export const stopPool=()=>pool.end();
export type Cell=unknown;
export type Result={columns:{name:string;type:number}[];rows:Cell[][];rowCount:number;truncated:boolean;executionTimeMs:number};

export async function fetchRows(client:PoolClient,sql:string,params:(string|null)[],deadline:number):Promise<Result> {
  const started=performance.now();
  const remaining=Math.floor(deadline-started);
  if(remaining<=0) throw new InputError('Превышено время выполнения');
  await client.query('SELECT pg_catalog.set_config($1,$2,true)', ['statement_timeout',String(remaining)]);
  const cursor=client.query(new Cursor<Cell[]>(sql,params,{
    rowMode:'array',
    types:{getTypeParser:(oid,format)=>[1082,1114,1184].includes(oid)?(value:string)=>value:pg.types.getTypeParser(oid,format)},
  }));
  try {
    return await new Promise<Result>((resolve,reject)=>{
      cursor.read(501,(error,rows,result)=>{
        if(error) { reject(error); return; }
        const shown:Cell[][]=[];
        let size=0;
        for(const row of rows.slice(0,500)) {
          size+=Buffer.byteLength(JSON.stringify(row));
          if(size>768_000) break;
          shown.push(row);
        }
        resolve({
          columns:result.fields.map(f=>({name:f.name,type:f.dataTypeID})),rows:shown,
          rowCount:shown.length,truncated:shown.length<rows.length,executionTimeMs:Math.round(performance.now()-started),
        });
      });
    });
  } finally { await cursor.close(); }
}
