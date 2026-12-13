import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { downloadArchive,OllamaRuntime } from './ollama-runtime.mjs';

async function fixture(t,respond) {
  const directory=await mkdtemp(join(tmpdir(),'querylab-ollama-test-'));
  const server=createServer(respond).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    server.close();
    await rm(directory,{recursive:true,force:true});
  });
  return {directory,origin:'http://127.0.0.1:'+server.address().port};
}

test('downloads the pinned size and SHA-256 and rejects a different archive',async t=>{
  const data=Buffer.from('Ollama fixture');
  const {directory,origin}=await fixture(t,(_request,response)=>response.end(data));
  const options={size:data.length,sha256:createHash('sha256').update(data).digest('hex')};
  const progress=[];
  const valid=join(directory,'valid');
  await downloadArchive(origin,options,valid,undefined,percent=>progress.push(percent));
  assert.deepEqual(await readFile(valid),data);
  assert.equal(progress.at(-1),100);
  await assert.rejects(downloadArchive(origin,{...options,sha256:'bad'},join(directory,'invalid'),undefined,()=>{}),
    /Контрольная сумма/);
  await assert.rejects(downloadArchive(origin,{...options,size:data.length-1},join(directory,'oversize'),undefined,()=>{}),
    /Размер архива/);
});

test('reuses an existing Ollama and leaves it running on close',async t=>{
  const {origin,directory}=await fixture(t,(request,response)=>{
    assert.equal(request.url,'/api/tags');
    response.setHeader('Content-Type','application/json');
    response.end(JSON.stringify({models:[{name:'qwen3:4b'}]}));
  });
  const runtime=new OllamaRuntime(directory,origin);
  assert.deepEqual(await runtime.status(),{state:'ready',engineBytes:0});
  await runtime.prepare(()=>assert.fail('External runtime and its model are already available'));
  await runtime.close();
  assert.equal((await fetch(origin+'/api/tags')).ok,true);
});
