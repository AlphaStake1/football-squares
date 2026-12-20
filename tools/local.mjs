import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { realpath, readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { handleClub } from '../services/clubhouses.mjs';
import { clubPath } from '../public/play/clubhouse-state.mjs';
import { handle, prune } from '../services/rooms.mjs';
import { MemoryStore } from '../services/local-store.mjs';
import { roomPath } from '../public/play/room-options.mjs';

const tools = fileURLToPath(new URL('./',import.meta.url));
const game = path.resolve(tools, '../public/play');
const mime = {'.css':'text/css','.mjs':'text/javascript','.js':'text/javascript',
  '.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2',
  '.ttf':'font/ttf','.txt':'text/plain','.mp4':'video/mp4','.png':'image/png'};
const secure = {
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store',
  'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'SAMEORIGIN',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'none'",
};
async function resource(base, rel) {
  if (!/^[a-zA-Z0-9._/-]+$/.test(rel) || rel.split('/').some(segment=>segment.startsWith('.'))) return;
  const ext = path.extname(rel);
  if (!Object.hasOwn(mime,ext)) return;
  const canonical = await realpath(base);
  const location = await realpath(path.resolve(canonical,rel));
  if (!location.startsWith(canonical+path.sep)) return;
  if (ext==='.mp4') return { video:location, type:mime[ext], size:(await stat(location)).size };
  return { content:await readFile(location), type:mime[ext] };
}
// Support seeking in the optional private library without buffering a whole clip.
function serveVideo(file, req, res) {
  const { size, type, video } = file;
  const range = req.headers.range;
  const headers = { ...secure, 'Content-Type':type, 'Accept-Ranges':'bytes' };
  let first = 0, last = size - 1;
  if (range) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (parts && (parts[1] || parts[2])) {
      first = parts[1] ? Number(parts[1]) : Math.max(0,size-Number(parts[2]));
      if (parts[1] && parts[2]) last = Math.min(last,Number(parts[2]));
    } else first = size;
    if (first > last || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)) {
      res.writeHead(416,{ ...headers, 'Content-Range':'bytes */'+size });
      return res.end();
    }
    headers['Content-Range'] = 'bytes '+first+'-'+last+'/'+size;
  }
  res.writeHead(range?206:200,{ ...headers, 'Content-Length':last-first+1 });
  if (req.method==='HEAD') return res.end();
  const stream = createReadStream(video,{ start:first, end:last });
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  stream.pipe(res);
}
export function makeServer() {
  const store = new MemoryStore();
  const clubs = new MemoryStore();
  const health = {requests:0,failed:0,upSince:Date.now()};
  return http.createServer(async (req,res)=>{
    const reply=(status,body,headers={})=>{
      res.writeHead(status,{...secure,...headers});
      res.end(req.method==='HEAD'?undefined:body);
    };
    const port = req.socket.localPort;
    const hosts = ['localhost:'+port,'127.0.0.1:'+port];
    if (!hosts.includes(req.headers.host) || req.socket.remoteAddress!=='127.0.0.1') return reply(403);
    const origin = 'http://'+req.headers.host;
    let pathname;
    try {
      const url = new URL(req.url,origin);
      if (url.origin!==origin) return reply(403);
      pathname = url.pathname;
    } catch { return reply(400); }
    if (req.headers.origin && req.headers.origin!==origin) return reply(403);
    if (pathname===roomPath || pathname===clubPath) {
      health.requests++;
      try {
        const request = new Request(origin+pathname, {method:req.method,headers:req.headers,
          ...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})});
        const action = pathname===clubPath ? await handleClub(request,clubs,origin) : await handle(request,store,origin);
        if (!action.ok) health.failed++;
        return reply(action.status,await action.text(),Object.fromEntries(action.headers));
      } catch { health.failed++; return reply(400); }
    }
    if(!['GET','HEAD'].includes(req.method))return reply(405);
    if(pathname==='/internal/health'){
      await prune(store);
      return reply(200,JSON.stringify({...health,rooms:(await store.list()).blobs.length}),{'Content-Type':'application/json'});
    }
    if(['/', '/play', '/god-mode'].includes(pathname))
      return reply(302,'',{Location:pathname==='/'?'/play/':pathname+'/'});
    try {
      let file;
      if(pathname.startsWith('/play/'))file=await resource(game,pathname.slice(6)||'index.html');
      else if(pathname.startsWith('/god-mode/'))file=await resource(path.join(tools,'operator'),pathname.slice(10)||'index.html');
      else if(pathname==='/tools/coach-operator.mjs')file=await resource(tools,'coach-operator.mjs');
      if (file?.video) return serveVideo(file,req,res);
      if (file) return reply(200,file.content,{'Content-Type':file.type,'Content-Length':file.content.byteLength});
    } catch { /* Do not expose host paths. */ }
    reply(404,'Page unavailable');
  });
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 3000);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Choose a local port from 1024 to 65535.');
  makeServer().listen(port,'127.0.0.1',()=>console.log('Local game http://localhost:'+port+'/play/ · Operator http://localhost:'+port+'/god-mode/'));
}
