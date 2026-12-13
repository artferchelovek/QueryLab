import { useEffect,useRef,useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/roboto';
import '@fontsource-variable/roboto-mono';
import { applyMaterialTheme } from './material-theme';
import { Editor } from './editor';
import { Guide } from './guide';
import { Assistant,desktop,Downloads,ServerSettings } from './desktop';
import { api,ApiError,cell,defaults,languages,local,save,tsv,type Check,type Language,type Relation,type Result,type Task } from './model';
import './style.css';

function Icon({name, size = 20, label}:{name:string;size?:number;label?:string}) {
  return <span className="material-symbols-rounded" style={{fontSize:size}}
    role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>{name}</span>;
}

const symbols=['∃','∀','∧','∨','¬','→','↔','≠','≥','≤'];
const tabs={rows:'Результат',steps:'Промежуточные',sql:'Сгенерированный SQL'} as const;
type Tab=keyof typeof tabs;

function Grid({result}:{result:Result}){
  return <>
    <div className="table-scroll"><table><thead><tr><th scope="col">№</th>{result.columns.map((c,i)=><th key={i} scope="col">{c.name}</th>)}</tr></thead>
      <tbody>{result.rows.map((row,i)=><tr key={i}><th scope="row">{i+1}</th>{row.map((v,j)=><td key={j} className={v===null?'null':''}>{cell(v)}</td>)}</tr>)}</tbody>
    </table></div>
    {!result.rows.length&&<p className="placeholder">Запрос вернул пустое множество.</p>}
    {result.truncated&&<p className="notice">Показана часть результата. Сузьте выборку для просмотра остальных строк.</p>}
  </>;
}
function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
  const el=useRef<HTMLDialogElement>(null);
  useEffect(()=>{el.current?.showModal();},[]);
  return <dialog ref={el} onCancel={e=>{e.preventDefault();close();}}><header><h2>{title}</h2><button className="icon" aria-label="Закрыть" onClick={close}><Icon name="close" size={20}/></button></header><div className="dialog-content">{children}</div></dialog>;
}

function App(){
  const [language,setLanguage]=useState<Language>(()=>local('language','codd'));
  const [drafts,setDrafts]=useState(()=>({...defaults,...local('drafts',{})}));
  const [schema,setSchema]=useState<Relation[]>([]);
  const [tasks,setTasks]=useState<Task[]>([]);
  const [expanded,setExpanded]=useState('');
  const [filter,setFilter]=useState('');
  const [loadError,setLoadError]=useState('');
  const [panel,setPanel]=useState<'guide'|'tasks'|'downloads'|'server'|'assistant'>();
  const [task,setTask]=useState<Task>();
  const [progress,setProgress]=useState<Record<string,boolean>>(()=>local('progress',{}));
  const [answer,setAnswer]=useState<{id:number;answers:Record<Language,string>}>();
  const [hint,setHint]=useState(false);
  const [check,setCheck]=useState<Check>();
  const [result,setResult]=useState<Result>();
  const [tab,setTab]=useState<Tab>('rows');
  const [step,setStep]=useState(0);
  const [busy,setBusy]=useState(false);
  const [queryStatus,setQueryStatus]=useState<'queued'|'running'>('queued');
  const pending=useRef(false);
  const [error,setError]=useState<ApiError>();
  const [diagnostic,setDiagnostic]=useState<{language:Language;query:string;text:string}>();
  const [copied,setCopied]=useState('');
  const [preview,setPreview]=useState<{name:string;result?:Result;error?:string}>();
  const previewRequest=useRef(0);
  const inserter=useRef<((s:string)=>void)|null>(null);
  const lineJumper=useRef<((line:number)=>void)|null>(null);
  function loadSchema(){setLoadError('');void api<Relation[]>('/schema').then(setSchema,e=>setLoadError(e.message));}
  useEffect(()=>{
    loadSchema();
    void api<Task[]>('/exercises').then(setTasks,()=>{});
    if(desktop) void desktop.server().then(address=>{if(!address) setPanel('server');}).catch(()=>{});
  },[]);
  useEffect(()=>save('drafts',drafts),[drafts]);
  useEffect(()=>save('language',language),[language]);
  useEffect(()=>save('progress',progress),[progress]);

  async function run(verify=false){
    if(pending.current) return;
    if(!drafts[language].trim()){setError(new ApiError('Введите запрос'));return;}
    pending.current=true;
    setQueryStatus('queued');setBusy(true);setError(undefined);setDiagnostic(undefined);setCopied('');setCheck(undefined);setTab('rows');setStep(0);
    const input={language,query:drafts[language]};
    try {
      if(verify&&task){
        const outcome=await api<Check>('/exercises/'+task.id+'/check',input,setQueryStatus);
        setCheck(outcome);setResult(outcome.result);
        if(outcome.match) setProgress(p=>({...p,[task.id+'-'+language]:true}));
      } else setResult(await api<Result>('/query',input,setQueryStatus));
    } catch(e){
      const failure=e as ApiError;
      setResult(undefined);setError(failure);
      if(failure.line) setDiagnostic({...input,text:'Строка '+failure.line+', позиция '+failure.column+'. '+failure.message});
    }
    finally{pending.current=false;setBusy(false);}
  }
  async function browse(name:string){
    const id=++previewRequest.current;
    setPreview({name});
    try{
      const data=await api<Result>('/tables/'+encodeURIComponent(name),undefined,()=>{});
      if(id===previewRequest.current) setPreview({name,result:data});
    } catch(e){if(id===previewRequest.current) setPreview({name,error:(e as Error).message});}
  }
  async function reveal(){
    if(!task)return;
    try{setAnswer({id:task.id,answers:await api<Record<Language,string>>('/exercises/'+task.id+'/answer')});}
    catch(e){setError(e as ApiError);}
  }
  const visible=tab==='steps'?result?.intermediateResults?.[step]?.result:result;
  async function copy(){
    try{
      const text=tab==='sql'?result?.generatedSql:visible&&tsv(visible);
      if(text===undefined)return;
      if(navigator.clipboard&&window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const area=document.createElement('textarea');
        area.value=text; area.className='copy-target';document.body.appendChild(area);area.select();
        try {if(!document.execCommand('copy')) throw new Error('copy');} finally {area.remove();}
      }
      setCopied('Скопировано');
    }catch{setCopied('Копирование недоступно');}
  }
  return <div className="app">
    <main className="desk">
      <aside className="sidebar" aria-label="Схема базы данных">
        <div className="side-heading"><div className="side-icon"><Icon name="database" size={20}/></div><div><h2>Схема БД</h2><p>Медицинская база</p></div></div>
        <nav className="sidebar-actions" aria-label="Учебные материалы"><button onClick={()=>{setPanel('tasks');if(!tasks.length) void api<Task[]>('/exercises').then(setTasks,e=>setError(e));}}><Icon name="assignment" size={17}/> Задания</button>
      <button onClick={()=>setPanel('guide')}><Icon name="menu_book" size={17}/> Шпаргалка</button>
      </nav>
        <label className="schema-search"><Icon name="search" size={19}/><input aria-label="Найти отношение" placeholder="Найти отношение" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
        {loadError&&<p className="error">{loadError} <button onClick={loadSchema}>Повторить</button></p>}
        <div className="relations">{schema.filter(r=>r.name.toLowerCase().includes(filter.toLowerCase())).map(r=>
          <div className="relation" key={r.name}>
            <button className="relation-toggle" aria-expanded={expanded===r.name} onClick={()=>setExpanded(expanded===r.name?'':r.name)}><Icon name="chevron_right" size={14}/><Icon name="table_chart" size={15}/><span>{r.name}</span></button>
            {expanded===r.name&&<div className="attributes">{r.columns.map(c=>{
              const pk=r.primaryKey.includes(c.name), fk=r.foreignKeys.find(k=>k.columns.includes(c.name));
              return <div key={c.name}><span>{pk&&<Icon name="key" size={12} label="Первичный ключ"/>}{c.name}{fk&&<small title={'Внешний ключ → '+fk.relation}> FK</small>}</span><small>{c.type}</small></div>;
            })}<button onClick={()=>void browse(r.name)}>Открыть данные</button></div>}
          </div>)}
        </div>
        <div className="sidebar-secondary">
          {desktop?<button onClick={()=>setPanel('server')}>Адрес сервера</button>:<button onClick={()=>setPanel('downloads')}>Установить приложение</button>}
        </div>
      </aside>
      <section className="workspace" aria-label="Рабочая область">
        {task&&<section className="active-task">
          <div><h2>{task.id}. {task.title}</h2><p>Столбцы · {task.columns.join(', ')}</p></div>
          <div className="task-actions"><button onClick={()=>setHint(!hint)}>Подсказка</button><button onClick={()=>answer?.id===task.id?setAnswer(undefined):void reveal()}>{answer?.id===task.id?'Скрыть ответ':'Показать ответ'}</button>
            <button className="primary" disabled={busy} onClick={()=>void run(true)}>Проверить</button><button className="icon" aria-label="Закрыть задание" onClick={()=>{setTask(undefined);setCheck(undefined);}}><Icon name="close" size={17}/></button></div>
          {hint&&<p className="notice">{task.hint}</p>}
          {answer?.id===task.id&&<pre>{answer.answers[language]}</pre>}
          {check&&<p role="status" className={check.match?'success':'notice'}>{check.match?'Результат совпал.':'Результат отличается.'} {check.notice}</p>}
        </section>}
        <section className="editor-panel" aria-label="Редактор">
          <div className="toolbar"><div className="tabbar language-tabs" aria-label="Язык запроса">{(Object.keys(languages) as Language[]).map(l=>
            <button key={l} aria-pressed={l===language} disabled={busy} onClick={()=>{setLanguage(l);setError(undefined);setCheck(undefined);}}>{languages[l]}</button>)}</div>
            <div className="run-controls">{desktop&&<button onClick={()=>setPanel('assistant')}>Локальный помощник</button>}<kbd>Ctrl / ⌘ + Enter</kbd><button className="primary" disabled={busy} onClick={()=>void run()}><Icon name="play_arrow" size={16}/> {busy?(queryStatus==='queued'?'В очереди…':'Выполняется…'):'Выполнить'}</button></div>
          </div>
          {language==='alpha'&&<div className="symbols" aria-label="Символы ALPHA">{symbols.map(s=><button key={s} onClick={()=>inserter.current?.(s)}>{s}</button>)}</div>}
          <Editor language={language} drafts={drafts} schema={schema} error={error} inserter={inserter} lineJumper={lineJumper}
            run={()=>void run()} onChange={(l,s)=>{setDrafts(d=>d[l]===s?d:{...d,[l]:s});setError(undefined);setCheck(undefined);}}/>
        </section>
        <section className="result-panel" aria-label="Вывод запроса">
          <div className="toolbar"><div className="tabbar result-tabs">{(Object.keys(tabs) as Tab[]).map(t=>
            <button key={t} aria-pressed={t===tab} onClick={()=>{setTab(t);setCopied('');}}>{tabs[t]}</button>)}</div>
            <button className="icon" aria-label="Копировать результат" title="Копировать" disabled={busy||!(tab==='sql'?result?.generatedSql:visible)} onClick={()=>void copy()}><Icon name="content_copy" size={17}/></button>
          </div>
          <div className="output" aria-busy={busy}>
            {busy?<p role="status" className="placeholder">{queryStatus==='queued'?'Запрос в очереди…':'Запрос выполняется…'}</p>:error?<div className="error" role="alert"><strong>{error.message}</strong>{error.line&&<p>Строка {error.line}, позиция {error.column}</p>}</div>:
              tab==='sql'?(result?.generatedSql?<pre>{result.generatedSql}</pre>:<p className="placeholder">SQL появится после выполнения запроса на Кодде или ALPHA.</p>):
              tab==='steps'?(result?.intermediateResults?.length?<><div className="step-tabs">{result.intermediateResults.map((item,i)=><button key={item.name} aria-pressed={step===i} onClick={()=>setStep(i)}>{item.name}</button>)}</div>{visible&&<Grid result={visible}/>}</>:<p className="placeholder">Промежуточных отношений пока нет.</p>):
              result?<Grid result={result}/>:<p className="placeholder">Выполните запрос, чтобы увидеть строки результата.</p>}
          </div>
          <footer className="status" aria-live="polite"><span>{copied||(visible&&!error&&!busy&&tab!=='sql'?'Строк: '+visible.rowCount+' · '+visible.executionTimeMs+' мс':'')}</span><span className="readonly-status"><Icon name="lock" size={14}/>{languages[language]} · Только чтение</span></footer>
        </section>
      </section>
    </main>
    {panel==='downloads'&&<Dialog close={()=>setPanel(undefined)} title="Установить QueryLab"><Downloads/></Dialog>}
    {panel==='server'&&<Dialog close={()=>setPanel(undefined)} title="Сервер QueryLab"><ServerSettings onSaved={()=>{
      setPanel(undefined);setTasks([]);setResult(undefined);setCheck(undefined);setError(undefined);setDiagnostic(undefined);loadSchema();
      void api<Task[]>('/exercises').then(setTasks,()=>{});
    }}/></Dialog>}
    {panel==='assistant'&&<Dialog close={()=>setPanel(undefined)} title="Локальный помощник">
      <Assistant language={language} query={drafts[language]}
        schema={schema.map(r=>r.name+' ('+r.columns.map(c=>c.name).join(', ')+')').join('\n').slice(0,2400)}
        diagnostic={diagnostic?.language===language&&diagnostic.query===drafts[language]?diagnostic.text:''}
        onLine={line=>{setPanel(undefined);requestAnimationFrame(()=>lineJumper.current?.(line));}}/>
    </Dialog>}
    {panel==='guide'&&<Dialog close={()=>setPanel(undefined)} title="Шпаргалка"><Guide/></Dialog>}
    {panel==='tasks'&&<Dialog close={()=>setPanel(undefined)} title="Тренировочные задания"><ol className="task-list">{tasks.map(t=><li key={t.id}><button onClick={()=>{setTask(t);setPanel(undefined);setHint(false);setAnswer(undefined);setCheck(undefined);}}><span>{t.title}</span><small>{Object.keys(languages).filter(l=>progress[t.id+'-'+l]).length}/3 <Icon name="check_circle" size={14}/></small></button></li>)}</ol>
    {!tasks.length&&<p className="placeholder">Задания пока недоступны.</p>}</Dialog>}
    {preview&&<Dialog title={preview.name} close={()=>{previewRequest.current++;setPreview(undefined);}}>{preview.result?<Grid result={preview.result}/>:<p role="status">{preview.error??'Загрузка данных…'}</p>}</Dialog>}
  </div>;
}

applyMaterialTheme();
createRoot(document.getElementById('root')!).render(<App/>);
