import { useEffect,useState } from 'react';
import { type Language } from './model';

type ModelStatus={state:'setup'|'unsupported'|'missing'|'ready';engineBytes:number};
type DownloadProgress={phase:'engine'|'extract'|'model';percent?:number};
const downloadSize=(bytes:number)=>bytes>=1e9?(bytes/1e9).toFixed(1).replace('.',',')+' ГБ':Math.ceil(bytes/1e6)+' МБ';
const phaseLabels={engine:'Загрузка Ollama',extract:'Распаковка Ollama',model:'Загрузка Qwen3 4B'};
type HintInput={mode:'diagnose'|'explain';language:Language;query:string;intent:string;schema:string;diagnostic:string};
type Hint={summary:string;findings:{line:number;text:string}[]};

interface DesktopBridge {
  server():Promise<string>;
  saveServer(value:string):Promise<string>;
  modelStatus():Promise<ModelStatus>;
  prepareModel():Promise<void>;
  onProgress(listener:(progress:DownloadProgress)=>void):()=>void;
  explain(input:HintInput):Promise<Hint>;
}

declare global {
  interface Window { querylabDesktop?:DesktopBridge }
}

export const desktop=window.querylabDesktop;

const releases='https://github.com/artferchelovek/QueryLab/releases';
const downloads=[
  ['macOS','Apple Silicon','QueryLab-mac-arm64.dmg'],
  ['macOS','Intel','QueryLab-mac-x64.dmg'],
  ['Windows','64 бит','QueryLab-windows-x64.exe'],
  ['Linux','64 бит · AppImage','QueryLab-linux-x64.AppImage'],
];

export function Downloads(){
  const [available,setAvailable]=useState<Set<string>>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    void fetch('https://api.github.com/repos/artferchelovek/QueryLab/releases/latest',{signal:controller.signal})
      .then(async response=>{
        if(response.status===404){setAvailable(new Set());return;}
        if(!response.ok) throw new Error('GitHub Releases');
        const release=await response.json() as {assets:{name:string}[]};
        setAvailable(new Set(release.assets.map(asset=>asset.name)));
      }).catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[]);
  return <>
    <div className="downloads">{downloads.map(([os,details,file])=>{
      const label=<><strong>{os}</strong><small>{details}</small></>;
      return available?.has(file)
        ? <a key={file} href={releases+'/latest/download/'+file}>{label}</a>
        : <div key={file}>{label}</div>;
    })}</div>
    <p role="status">{failed?'Не удалось проверить наличие сборок. Откройте страницу релизов.':
      !available?'Проверяем наличие сборок…':available.size?'Локальный помощник включается прямо в приложении.':'Установщики появятся после публикации первого релиза.'}</p>
    <a href={releases}>Все релизы</a>
  </>;
}

export function ServerSettings({onSaved}:{onSaved:()=>void}){
  const [address,setAddress]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{void desktop!.server().then(setAddress).catch((e:Error)=>setError(e.message));},[]);
  async function save(){
    setBusy(true);setError('');
    try{await desktop!.saveServer(address);onSaved();}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <form className="desktop-form" onSubmit={e=>{e.preventDefault();void save();}}>
    <label>Адрес сайта QueryLab<input value={address} onChange={e=>setAddress(e.target.value)}
      size={35} type="url" required placeholder="https://querylab.example.org"/></label>
    {error&&<p className="error" role="alert">{error}</p>}
    <div><button className="primary" disabled={busy}>{busy?'Проверяем…':'Подключить'}</button></div>
  </form>;
}

export function Assistant({language,query,schema,diagnostic,onLine}:Omit<HintInput,'mode'|'intent'>&{onLine:(line:number)=>void}){
  const [status,setStatus]=useState<ModelStatus>();
  const [operation,setOperation]=useState<'pull'|'explain'>();
  const [progress,setProgress]=useState<DownloadProgress>();
  const [intent,setIntent]=useState('');
  const [answer,setAnswer]=useState<Hint>();
  const [error,setError]=useState('');
  function refresh(){void desktop!.modelStatus().then(setStatus).catch((e:Error)=>setError(e.message));}
  useEffect(()=>{
    refresh();
    return desktop!.onProgress(setProgress);
  },[]);
  async function pull(){
    setError('');setProgress(undefined);setOperation('pull');
    try{await desktop!.prepareModel();setStatus({state:'ready',engineBytes:0});}
    catch(e){setError((e as Error).message);}
    finally{setOperation(undefined);}
  }
  async function ask(mode:HintInput['mode']){
    setError('');setAnswer(undefined);setOperation('explain');
    try{setAnswer(await desktop!.explain({mode,language,query,intent,schema,diagnostic}));}
    catch(e){setError((e as Error).message);}
    finally{setOperation(undefined);}
  }
  return <div className="desktop-form">
    {status===undefined&&<p role="status">Проверяем помощника…</p>}
    {status?.state==='unsupported'&&<p>Для этой платформы автоматическая установка помощника недоступна.</p>}
    {(status?.state==='setup'||status?.state==='missing')&&<>
      <p>Qwen3 4B · около 2,5 ГБ{status.engineBytes>0?' и Ollama · '+downloadSize(status.engineBytes):''}. Загрузка нужна один раз.</p>
      <div><button className="primary" disabled={!!operation} onClick={()=>void pull()}>Включить помощника</button></div>
      {operation==='pull'&&<div role="status" className="download-progress">
        <progress aria-label={progress?phaseLabels[progress.phase]:'Подготовка помощника'} max={100} value={progress?.percent}/>
        <span>{progress?phaseLabels[progress.phase]:'Подготовка…'}{progress?.percent!==undefined?' · '+progress.percent+'%':''}</span>
      </div>}
    </>}
    {status?.state==='ready'&&<>
      <label>Что должен делать запрос?<textarea maxLength={1000} rows={3} value={intent}
        onChange={e=>setIntent(e.target.value)} placeholder="Например, показать пациентов без анализов"/></label>
      {diagnostic&&<p className="error">Диагностика QueryLab · {diagnostic}</p>}
      <div className="desktop-buttons">
        <button className="primary" disabled={!!operation||!query.trim()||(!intent.trim()&&!diagnostic)}
          onClick={()=>void ask('diagnose')}>Найти расхождение</button>
        <button disabled={!!operation||!query.trim()} onClick={()=>void ask('explain')}>Объяснить запрос</button>
      </div>
    </>}
    {operation==='explain'&&<p role="status">Локальная модель анализирует запрос…</p>}
    {error&&<p className="error" role="alert">{error}</p>}
    {answer&&<section aria-live="polite" className="assistant-answer">
      <h3>Подсказка Qwen</h3>
      <p>{answer.summary}</p>
      {answer.findings.map((item,i)=><div className="hint-line" key={i}>
        <button onClick={()=>onLine(item.line)}>Строка {item.line}</button><p>{item.text}</p>
      </div>)}
    </section>}
  </div>;
}
