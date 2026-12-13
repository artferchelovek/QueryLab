import { cp,mkdir,rm,writeFile } from 'node:fs/promises';

const renderer=new URL('./renderer/',import.meta.url);
await rm(renderer,{recursive:true,force:true});
await mkdir(renderer,{recursive:true});
await cp(new URL('../frontend/dist/',import.meta.url),renderer,{recursive:true});
await cp(new URL('../frontend/src/fonts/LICENSE-material-symbols.txt',import.meta.url),
  new URL('./LICENSE-material-symbols.txt',renderer));
await cp(new URL('./build/icon.png',import.meta.url),new URL('./app-icon.png',renderer));
await writeFile(new URL('./default-server.txt',import.meta.url),process.env.QUERYLAB_SERVER_URL??'');
