import { useEffect,useRef } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import 'monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController';
import 'monaco-editor/esm/vs/editor/contrib/hover/browser/hoverContribution';
import 'monaco-editor/esm/vs/basic-languages/sql/sql.contribution';
import Worker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import { type ApiError,type Language,type Relation } from './model';

import { materialTheme } from './material-theme';

self.MonacoEnvironment={getWorker:()=>new Worker()};
let schema:Relation[]=[];
for(const [id,words] of Object.entries({
  codd:'SELECT WHERE PROJECT OVER UNION MINUS INTERSECT TIMES JOIN DIVIDE BY AND OR NOT IS NULL RESULT TRUE FALSE LIKE',
  alpha:'GET RANGE UP DOWN EXISTS SOME FORALL EVERY AND OR NOT IFF IMPLIES IS NULL TRUE FALSE',
  sql:'SELECT DISTINCT FROM WHERE JOIN ON USING GROUP BY HAVING ORDER LIMIT WITH UNION INTERSECT EXCEPT EXISTS',
})) {
  if(id!=='sql') {
    monaco.languages.register({id});
    monaco.languages.setMonarchTokensProvider(id,{
      ignoreCase:true,
      keywords:words.split(' '),
      tokenizer:{root:[
        [/--.*$/,'comment'],[/'(?:''|[^'])*'|‘[^’]*’/,'string'],[/"(?:""|[^"])*"/,'identifier'],
        [/\d+(?:\.\d+)?/,'number'],[/[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z_0-9]*(?:[/-][А-Яа-яЁёA-Za-z_0-9]+)*/,{cases:{'@keywords':'keyword','@default':'identifier'}}],
        [/[→∃∀∧∨¬⌉↔≠≥≤=<>+*/%-]+/,'operator'],[/[(),.:;]/,'delimiter'],
      ]},
    });
  }
  monaco.languages.registerCompletionItemProvider(id,{
    triggerCharacters:['.','"'],
    provideCompletionItems(model,pos){
      const prefix=model.getLineContent(pos.lineNumber).slice(0,pos.column-1);
      const fragment=prefix.match(/"?[А-Яа-яЁёA-Za-z_0-9/-]*$/)?.[0]??'';
      const range=new monaco.Range(pos.lineNumber,pos.column-fragment.length,pos.lineNumber,pos.column);
      const candidates=new Map<string,boolean>();
      for(const r of schema) {
        candidates.set(r.name,true);
        for(const c of r.columns) candidates.set(c.name,true);
      }
      for(const word of words.split(' ')) candidates.set(word,false);
      return {suggestions:[...candidates].map(([label,db])=>({label,range,
        kind:db?monaco.languages.CompletionItemKind.Field:monaco.languages.CompletionItemKind.Keyword,
        insertText:db&&id==='sql'?'"'+label+'"':label,
      }))};
    },
  });
}
const colors = materialTheme;
monaco.editor.defineTheme('lab-light', {
  base: 'vs',
  inherit: true,
  rules: [
    {token: 'keyword', foreground: colors.primary.slice(1), fontStyle: 'bold'},
    {token: 'string', foreground: colors.tertiary.slice(1)},
    {token: 'number', foreground: colors.primary.slice(1)},
    {token: 'comment', foreground: colors.onSurfaceVariant.slice(1), fontStyle: 'italic'},
  ],
  colors: {
    'editor.background': colors.surfaceContainerLowest,
    'editor.foreground': colors.onSurface,
    'editorLineNumber.foreground': colors.onSurfaceVariant,
    'editorLineNumber.activeForeground': colors.primary,
    'editor.lineHighlightBackground': colors.surfaceContainerLow,
    'editor.selectionBackground': colors.secondaryContainer,
    'editorCursor.foreground': colors.primary,
    'editorError.foreground': colors.error,
    'editorWidget.background': colors.surfaceContainerHigh,
    'editorWidget.border': colors.outlineVariant,
  },
});

type Props={language:Language;drafts:Record<Language,string>;schema:Relation[];error?:ApiError;onChange:(l:Language,s:string)=>void;run:()=>void;inserter:React.RefObject<((s:string)=>void)|null>;lineJumper:React.RefObject<((line:number)=>void)|null>};
export function Editor(props:Props){
  const host=useRef<HTMLDivElement>(null);
  const instance=useRef<monaco.editor.IStandaloneCodeEditor>(null);
  const models=useRef<Partial<Record<Language,monaco.editor.ITextModel>>>({});
  const states=useRef<Partial<Record<Language,monaco.editor.ICodeEditorViewState|null>>>({});
  const current=useRef(props);
  current.current=props;
  useEffect(()=>{
    const p=current.current;
    const entries=(Object.entries(p.drafts) as [Language,string][]).map(([k,source])=>{
      const model=monaco.editor.createModel(source,k);
      models.current[k]=model;
      const change=model.onDidChangeContent(()=>current.current.onChange(k,model.getValue()));
      return {model,change};
    });
    const ed=monaco.editor.create(host.current!,{
      model:models.current[p.language],theme:'lab-light',automaticLayout:true,
      minimap:{enabled:false},fontFamily:'"Roboto Mono Variable", Menlo, monospace',fontSize:15,
      padding:{top:18},scrollBeyondLastLine:false,wordWrap:'on',ariaLabel:'Редактор запросов',
    });
    instance.current=ed;
    const font = '15px "Roboto Mono Variable"';
    void document.fonts.load(font, 'SELECT ВРАЧ').then(() => monaco.editor.remeasureFonts());
    ed.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.Enter,()=>current.current.run());
    p.inserter.current=(s:string)=>{
      ed.executeEdits('symbol',[{range:ed.getSelection()!,text:s,forceMoveMarkers:true}]);
      ed.focus();
    };
    p.lineJumper.current=(line:number)=>{
      ed.setPosition({lineNumber:line,column:1});
      ed.revealLineInCenter(line);
      ed.focus();
    };
    return ()=>{
      p.lineJumper.current=null;
      p.inserter.current=null;
      ed.dispose();
      instance.current=null;
      for(const {model,change} of entries){change.dispose();model.dispose();}
    };
  },[]);
  useEffect(()=>{
    const ed=instance.current!;
    const old=ed.getModel()?.getLanguageId() as Language;
    if(old!==props.language){
      states.current[old]=ed.saveViewState();
      ed.setModel(models.current[props.language]!);
      const view=states.current[props.language];
      if(view) ed.restoreViewState(view);
    }
    const model=models.current[props.language]!;
    if(model.getValue()!==props.drafts[props.language]) model.setValue(props.drafts[props.language]);
  },[props.language,props.drafts]);
  useEffect(()=>{schema=props.schema;},[props.schema]);
  useEffect(()=>{
    const model=models.current[props.language]!;
    const e=props.error;
    const position=e?.line&&e.column?model.validatePosition(new monaco.Position(e.line,e.column)):undefined;
    monaco.editor.setModelMarkers(model,'querylab',position?[{
      severity:monaco.MarkerSeverity.Error,message:e!.message,startLineNumber:position.lineNumber,endLineNumber:position.lineNumber,
      startColumn:position.column,endColumn:position.column+1,
    }]:[]);
    return ()=>{if(!model.isDisposed()) monaco.editor.setModelMarkers(model,'querylab',[]);};
  },[props.error,props.language]);
  return <div ref={host} className="editor-host"/>;
}
