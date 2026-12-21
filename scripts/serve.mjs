import http from 'node:http';import {stat,readFile} from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../web');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.ogg':'audio/ogg','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.avif':'image/avif'};
http.createServer(async(req,res)=>{
 try{const u=new URL(req.url,'http://localhost');const target=path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));if(!target.startsWith(root+path.sep))throw Error('invalid path');const info=await stat(target);if(!info.isFile())throw Error('not file');
 const data=await readFile(target);const type=mime[path.extname(target)]||'application/octet-stream';const match=req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
 if(match){const start=Number(match[1]||0);const end=match[2]?Math.min(Number(match[2]),data.length-1):data.length-1;if(start>end||end>=data.length){res.writeHead(416,{'Content-Range':'bytes */'+data.length});res.end();return;}res.writeHead(206,{'Content-Type':type,'Content-Length':end-start+1,'Content-Range':`bytes ${start}-${end}/${data.length}`,'Accept-Ranges':'bytes'});res.end(data.subarray(start,end+1));}
 else{res.writeHead(200,{'Content-Type':type,'Content-Length':data.length,'Accept-Ranges':'bytes'});res.end(data);}
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(4173,'127.0.0.1',()=>console.log('Open http://localhost:4173 (private, local only)'));
