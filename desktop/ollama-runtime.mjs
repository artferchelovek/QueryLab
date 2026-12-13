import { spawn,execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream,createWriteStream } from 'node:fs';
import { access,mkdir,mkdtemp,rename,rm,writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { Readable,Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { createZstdDecompress } from 'node:zlib';
import { modelStatus,pullModel,explain } from './ollama.mjs';

const version='0.40.22';
const systemTool=name=>join(process.env.SystemRoot??'C:\\Windows','System32',name);
const runFile=promisify(execFile);

async function extractArchive(file,output,signal) {
  const tar=process.platform==='win32'?systemTool('tar.exe'):'/usr/bin/tar';
  if(!file.endsWith('.tar.zst')) {
    await runFile(tar,['-xf',file,'-C',output],{windowsHide:true,signal});
    return;
  }
  const child=spawn(tar,['-xf','-','-C',output],{stdio:['pipe','ignore','ignore'],signal});
  const done=new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('close',code=>code===0?resolve():reject(new Error('Не удалось распаковать Ollama.')));
  });
  await Promise.all([done,pipeline(createReadStream(file),createZstdDecompress(),child.stdin,{signal})]);
}
const archiveRoot='https://github.com/ollama/ollama/releases/download/v'+version+'/';
const mac={
  file:'ollama-darwin.tgz',size:193525367,
  sha256:'52d17a0e4611b998c30aab437361a93503e0a9d0c9dc89e8f7eec21794aaa042',
  executables:['ollama','bin/ollama'],
};
const archives={
  'darwin-arm64':mac,
  'darwin-x64':mac,
  'linux-x64':{
    file:'ollama-linux-amd64.tar.zst',size:1681162041,
    sha256:'6145ff43ff5238ad5ff4ddec271f45ab87e6f068dd6be8c288b95417e78c4bc2',
    executables:['bin/ollama','ollama'],
  },
  'win32-x64':{
    file:'ollama-windows-amd64.zip',size:1770695005,
    sha256:'8c07d3b7cdc20d8d5a5e129b44f2001e1bd55a06623c448ddcfa91673103f0a8',
    executables:['ollama.exe','bin/ollama.exe'],
  },
};

const exists=path=>access(path).then(()=>true,()=>false);
const quitNotice='Операция отменена при закрытии QueryLab.';

export async function downloadArchive(url,archive,target,signal,onProgress) {
  const response=await fetch(url,{signal});
  if(!response.ok||!response.body) throw new Error('Не удалось скачать Ollama с GitHub. Проверьте соединение.');
  const hash=createHash('sha256');
  let bytes=0;
  let previous=-1;
  const verify=new Transform({transform(chunk,_encoding,callback){
    bytes+=chunk.length;
    if(bytes>archive.size) {callback(new Error('Размер архива Ollama не совпал с ожидаемым.'));return;}
    hash.update(chunk);
    const percent=Math.floor(bytes/archive.size*100);
    if(percent>previous){previous=percent;onProgress(percent);}
    callback(null,chunk);
  }});
  await pipeline(Readable.fromWeb(response.body),verify,createWriteStream(target,{flags:'wx',mode:0o600}),{signal});
  if(bytes!==archive.size||hash.digest('hex')!==archive.sha256)
    throw new Error('Контрольная сумма архива Ollama не совпала. Повторите загрузку.');
}

async function openPort() {
  const server=createServer();
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      const port=server.address().port;
      server.close(error=>error?reject(error):resolve(port));
    });
  });
}

function terminateTree(child,force=false) {
  if(!child.pid) return Promise.resolve();
  if(process.platform==='win32'){
    if(child.exitCode!==null||child.signalCode!==null) return Promise.resolve();
    const executable=systemTool('taskkill.exe');
    return new Promise(resolve=>execFile(executable,['/pid',String(child.pid),'/t','/f'],
      {windowsHide:true,timeout:1500},error=>{if(error) child.kill();resolve();}));
  }
  try { process.kill(-child.pid,force?'SIGKILL':'SIGTERM'); } catch {}
  return Promise.resolve();
}

export class OllamaRuntime {
  constructor(directory,external='http://127.0.0.1:11434') {
    this.directory=directory;
    this.external=external;
    this.archive=archives[process.platform+'-'+process.arch];
    this.installDirectory=join(directory,'ollama-'+version);
    this.models=join(directory,'models');
    this.modelMarker=join(directory,'qwen3-4b.ready');
    this.controller=new AbortController();
  }

  get signal() { return this.controller.signal; }

  async executable(directory=this.installDirectory) {
    for(const path of this.archive?.executables??[]){
      const executable=join(directory,path);
      if(await exists(executable)) return executable;
    }
  }

  async status() {
    const active=this.child&&this.child.exitCode===null&&this.child.signalCode===null;
    const state=await modelStatus(active?this.origin:this.external,this.signal);
    if(state!=='offline') return {state,engineBytes:0};
    const executable=await this.executable();
    if(executable && await exists(this.modelMarker)) return {state:'ready',engineBytes:0};
    return {
      state:this.archive?'setup':'unsupported',
      engineBytes:this.archive&&!executable?this.archive.size:0,
    };
  }

  async install(progress) {
    if(!this.archive) throw new Error('Автоматическая загрузка Ollama недоступна на этой платформе.');
    await mkdir(this.directory,{recursive:true,mode:0o700});
    const temporary=await mkdtemp(join(this.directory,'.install-'));
    const file=join(temporary,this.archive.file);
    const output=join(temporary,'runtime');
    try {
      await downloadArchive(archiveRoot+this.archive.file,this.archive,file,this.signal,
        percent=>progress({phase:'engine',percent}));
      progress({phase:'extract'});
      await mkdir(output);
      await extractArchive(file,output,this.signal);
      this.signal.throwIfAborted();
      if(!await this.executable(output)) throw new Error('В архиве отсутствует исполняемый файл Ollama.');
      try { await rename(output,this.installDirectory); }
      catch(error) { if(!await this.executable()) throw error; }
    } finally { await rm(temporary,{recursive:true,force:true}); }
  }

  async connect(progress) {
    this.signal.throwIfAborted();
    if(this.child&&this.child.exitCode===null&&this.child.signalCode===null) return this.origin;
    if(await modelStatus(this.external,this.signal)!=='offline') return this.external;
    if(!await this.executable()){
      if(!progress) throw new Error('Сначала нажмите «Включить помощника».');
      await this.install(progress);
    }
    const executable=await this.executable();
    const port=await openPort();
    await mkdir(this.models,{recursive:true,mode:0o700});
    this.signal.throwIfAborted();
    const child=spawn(executable,['serve'],{
      cwd:this.installDirectory,stdio:'ignore',windowsHide:true,detached:process.platform!=='win32',
      env:{...process.env,OLLAMA_HOST:'127.0.0.1:'+port,OLLAMA_MODELS:this.models,OLLAMA_NO_CLOUD:'1',
        OLLAMA_NUM_PARALLEL:'1',OLLAMA_MAX_LOADED_MODELS:'1'},
    });
    this.child=child;
    this.origin='http://127.0.0.1:'+port;
    let failed=false;
    child.on('error',()=>{failed=true;});
    child.once('exit',()=>{
      if(process.platform!=='win32'&&!this.signal.aborted) void terminateTree(child,true);
      if(this.child===child) this.child=undefined;
    });
    const deadline=Date.now()+25_000;
    try {
      while(Date.now()<deadline&&!failed&&child.exitCode===null&&child.signalCode===null) {
        await delay(250,undefined,{signal:this.signal});
        if(await modelStatus(this.origin,this.signal)!=='offline') return this.origin;
      }
      throw new Error('Не удалось запустить локальный Ollama.');
    } catch(error) {
      await terminateTree(child,true);
      if(this.child===child) this.child=undefined;
      throw error;
    }
  }

  async prepare(progress) {
    const origin=await this.connect(progress);
    if(await modelStatus(origin,this.signal)!=='ready'){
      progress({phase:'model'});
      await pullModel(percent=>progress({phase:'model',percent}),origin,this.signal);
    }
    if(origin===this.origin) await writeFile(this.modelMarker,'ready\n',{mode:0o600});
  }

  async explain(input) {
    const origin=await this.connect();
    return explain(input,origin,this.signal);
  }

  async close() {
    this.controller.abort(new Error(quitNotice));
    const child=this.child;
    if(!child) return;
    if(process.platform==='win32') {
      await terminateTree(child,true);
    } else {
      await terminateTree(child);
      await delay(350);
      await terminateTree(child,true);
    }
  }
}
