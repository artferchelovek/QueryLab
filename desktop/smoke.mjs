import assert from 'node:assert/strict';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { app,BrowserWindow } from 'electron';
import { started } from './main.mjs';

async function smoke() {
  const profile=mkdtempSync(join(tmpdir(),'querylab-desktop-smoke-'));
  app.setPath('userData',profile);
  let status=0;
  const deadline=setTimeout(()=>{console.error("Electron smoke test timed out");app.exit(1);},process.env.QUERYLAB_TEST_OLLAMA==='1'?135_000:20_000);
  try {
    await started;
    const view=BrowserWindow.getAllWindows()[0];
    view.webContents.on('did-fail-load',(_event,code,description)=>console.error(code,description));
    view.webContents.on('console-message',event=>{if(event.level==='error') console.error(event.message);});
    if(view.webContents.isLoadingMainFrame()) await Promise.race([once(view.webContents,'did-finish-load'),delay(3500)]);
    for(let i=0;i<30;i++){
      if(await view.webContents.executeJavaScript('Boolean(document.querySelector(".editor-host .monaco-editor"))')) break;
      await delay(100);
    }
    assert.equal(await view.webContents.executeJavaScript(
      'Boolean(window.querylabDesktop && document.querySelector(".editor-host .monaco-editor"))'
    ),true);
    assert.equal(await view.webContents.executeJavaScript(
      'fetch("/api/health").then(async r=>r.ok&&(await r.json()).status==="ok")'
    ),true);
    assert.equal(await view.webContents.executeJavaScript(
      'window.querylabDesktop.server()'
    ),process.env.QUERYLAB_SERVER_URL);
    if(process.env.QUERYLAB_TEST_OLLAMA==='1') {
      assert.equal(await view.webContents.executeJavaScript('window.querylabDesktop.modelStatus().then(result=>result.state)'),'ready');
      const input={
        mode:'diagnose',language:'sql',
        query:'SELECT p."Р/Н"\nFROM "ПАЦИЕНТ" p\nWHERE EXISTS (SELECT 1 FROM "АНАЛИЗ" a WHERE a."Р/Н"=p."Р/Н")',
        intent:'Найти пациентов без анализов',schema:'ПАЦИЕНТ (Р/Н), АНАЛИЗ (Р/Н)',diagnostic:'',
      };
      const hint=await view.webContents.executeJavaScript('window.querylabDesktop.explain('+JSON.stringify(input)+')');
      assert.ok(hint.findings.some(item=>item.line===3&&item.text.includes('EXISTS')),JSON.stringify(hint));
      console.log('Qwen3: логическое расхождение найдено в строке 3');
    }
    console.log('Electron: упакованный интерфейс, Monaco, IPC и API доступны');
  } catch(error) {
    console.error(error);
    status=1;
  } finally {
    clearTimeout(deadline);
    await rm(profile,{recursive:true,force:true});
    app.exit(status);
  }
}

void smoke();
