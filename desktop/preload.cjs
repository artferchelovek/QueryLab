const { contextBridge,ipcRenderer } = require('electron');

async function invoke(channel,...args) {
  const response=await ipcRenderer.invoke(channel,...args);
  if(response.error) throw new Error(response.error);
  return response.value;
}

contextBridge.exposeInMainWorld('querylabDesktop',{
  server:()=>invoke('desktop:server'),
  saveServer:value=>invoke('desktop:save-server',value),
  modelStatus:()=>invoke('desktop:model-status'),
  prepareModel:()=>invoke('desktop:model-prepare'),
  explain:input=>invoke('desktop:explain',input),
  onProgress:listener=>{
    const handler=(_event,progress)=>listener(progress);
    ipcRenderer.on('desktop:model-progress',handler);
    return ()=>ipcRenderer.removeListener('desktop:model-progress',handler);
  },
});
