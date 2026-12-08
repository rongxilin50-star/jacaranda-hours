import {copyFile, readFile, writeFile} from 'node:fs/promises';

const path=new URL('../dist/',import.meta.url);
let html=await readFile(new URL('index.html',path),'utf8');
const js=html.match(/<script type="module"[^>]+src="([^"]+)"><\/script>/);
const css=html.match(/<link rel="stylesheet"[^>]+href="([^"]+)">/);
if(!js||!css)throw Error('未找到 Vite 构建资源');
const content=await readFile(new URL(js[1],path),'utf8');
const style=await readFile(new URL(css[1],path),'utf8');
const icon=await readFile(new URL('petal.svg',path));
html=html.replace(js[0],'').replace(css[0],()=>'<style>'+style+'</style>')
  .replaceAll('./petal.svg','data:image/svg+xml;base64,'+icon.toString('base64'))
  .replace('</body>',()=>'<script type="module">'+content.replace(/<\/script/gi,'<\\/script')+'</script>\n</body>');
await writeFile(new URL('standalone.html',path),html);
await copyFile(new URL('../node_modules/three/LICENSE',import.meta.url),new URL('THREE-LICENSE.txt',path));
