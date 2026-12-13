import { app, BrowserWindow, ipcMain, net, protocol } from 'electron';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { OllamaRuntime } from './ollama-runtime.mjs';

const origin='querylab://app';
const root=fileURLToPath(new URL('./renderer/',import.meta.url));
const appIcon=fileURLToPath(new URL('./renderer/app-icon.png',import.meta.url));
const preload=fileURLToPath(new URL('./preload.cjs',import.meta.url));
const policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'";
let window;
let server='';
let assistantOperation;

protocol.registerSchemesAsPrivileged([{scheme:'querylab', privileges:{standard:true,secure:true,supportFetchAPI:true,codeCache:true}}]);

function trusted(url) {
  const parsed=new URL(url);
  return parsed.protocol==='querylab:' && parsed.host==='app' && !parsed.username && !parsed.password;
}

function serverOrigin(value) {
  const url=new URL(value);
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if((url.protocol!=='https:'&&!(local&&url.protocol==='http:')) ||
    url.username || url.password || url.search || url.hash || url.pathname!=='/')
    throw new Error('Введите HTTPS-адрес сайта QueryLab без пути. Локальный адрес может использовать HTTP.');
  return url.origin;
}

function failure(message,status=503) {
  return Response.json({error:{message}},{status});
}

async function serve(request) {
  if(!trusted(request.url)) return failure('Ресурс недоступен',404);
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/')) {
    if(!server) return failure('Укажите адрес сервера в боковой панели.');
    if(!['GET','POST'].includes(request.method)) return failure('Метод недоступен',405);
    const headers=new Headers();
    for(const name of ['Content-Type','Prefer']) {
      const value=request.headers.get(name);
      if(value) headers.set(name,value);
    }
    try {
      const upstream=await fetch(server+url.pathname+url.search,{
        method:request.method,headers,redirect:'error',
        body:request.method==='POST'?await request.arrayBuffer():undefined,
        signal:AbortSignal.timeout(20_000),
      });
      return new Response(upstream.body,{
        status:upstream.status,
        headers:{'Content-Type':upstream.headers.get('Content-Type')??'application/json','Cache-Control':'no-store'},
      });
    } catch { return failure('Сервер QueryLab недоступен. Проверьте адрес и соединение.'); }
  }

  const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(name!=='index.html'&&!/^assets\/[\w.-]+$/.test(name)) return failure('Ресурс недоступен',404);
  try {
    const file=await net.fetch(pathToFileURL(join(root,name)).href);
    const headers=new Headers(file.headers);
    headers.set('Content-Security-Policy',policy);
    headers.set('X-Content-Type-Options','nosniff');
    return new Response(file.body,{status:file.status,headers});
  } catch { return failure('Ресурс недоступен',404); }
}

function handle(channel,callback) {
  ipcMain.handle(channel,async(event,...args)=>{
    if(!window || event.sender!==window.webContents || event.senderFrame!==window.webContents.mainFrame ||
      !trusted(event.senderFrame.url)) throw new Error('Недоступная операция');
    try { return {value:await callback(...args)}; }
    catch(error) {
      return {error:error instanceof TypeError || error.name==='TimeoutError' ?
        'Не удалось связаться с сервисом. Проверьте адрес и соединение.' : error.message};
    }
  });
}

function createWindow() {
  window=new BrowserWindow({
    title:'QueryLab',icon:appIcon,width:1260,height:850,minWidth:375,minHeight:520,
    backgroundColor:'#f4fbf8',
    webPreferences:{preload,sandbox:true,contextIsolation:true,nodeIntegration:false},
  });
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(event,url)=>{
    if(!trusted(url)) event.preventDefault();
  });
  window.on('closed',()=>{window=undefined;});
  void window.loadURL(origin+'/');
}

async function modelOperation(action) {
  if(assistantOperation) throw new Error('Помощник занят. Дождитесь окончания операции.');
  assistantOperation=action();
  try { return await assistantOperation; }
  finally { assistantOperation=undefined; }
}

let initialization;

function start() {
  initialization ??= app.whenReady().then(async()=>{
    if(!app.requestSingleInstanceLock()) { app.quit(); return; }
    app.on('second-instance',()=>{ window?.restore(); window?.focus(); });
    const settings=join(app.getPath('userData'),'querylab-server.txt');
    const bundled=await readFile(new URL('./default-server.txt',import.meta.url),'utf8').catch(()=>'');
    const candidate=(await readFile(settings,'utf8').catch(()=>process.env.QUERYLAB_SERVER_URL??bundled)).trim();
    try { server=serverOrigin(candidate); } catch { /* First launch requires a server address. */ }
    protocol.handle('querylab',serve);
    handle('desktop:server',()=>server);
    handle('desktop:save-server',async value=>{
      if(typeof value!=='string'||value.length>500) throw new Error('Введите адрес сервера QueryLab.');
      let address;
      try { address=serverOrigin(value.trim()); } catch(error) {
        throw new Error(error instanceof TypeError?'Введите полный адрес, начиная с https://.':error.message);
      }
      const health=await fetch(address+'/api/health',{redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!health.ok || (await health.json()).status!=='ok') throw new Error('По этому адресу нет доступного API QueryLab.');
      await writeFile(settings,address,'utf8');
      server=address;
      return server;
    });
    const runtime=new OllamaRuntime(join(app.getPath('userData'),'assistant'));
    handle('desktop:model-status',()=>runtime.status());
    handle('desktop:model-prepare',()=>modelOperation(()=>runtime.prepare(progress=>{
      if(window&&!window.isDestroyed()) window.webContents.send('desktop:model-progress',progress);
    })));
    handle('desktop:explain',input=>modelOperation(()=>runtime.explain(input)));
    let closing=false;
    app.on('before-quit',event=>{
      event.preventDefault();
      if(closing) return;
      closing=true;
      const pending=assistantOperation;
      void runtime.close().then(async()=>{
        if(pending) await Promise.race([pending.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1500))]);
      }).finally(()=>app.exit(0));
    });
    app.dock?.setIcon(appIcon);
    createWindow();
    app.on('activate',()=>{if(!window&&!closing) createWindow();});
    app.on('window-all-closed',()=>app.quit());
  });
  return initialization;
}

export const started=start();
void started.catch(error=>{console.error(error);app.exit(1);});
