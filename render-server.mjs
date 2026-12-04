import {createServer} from "node:http";
import {createReadStream, createWriteStream} from "node:fs";
import {mkdir, readdir, readFile, rename, stat, unlink} from "node:fs/promises";
import {join, resolve} from "node:path";
import {Readable} from "node:stream";
import {pipeline} from "node:stream/promises";
import {DatabaseSync} from "node:sqlite";
import app from "./dist/server/index.js";

const hosted = process.env.RENDER === "true";
const databaseUrl = process.env.DATABASE_URL?.trim();
const bookingMode = process.env.BOOKING_MODE;
const data = resolve(process.env.DATA_DIR || "storage");
const uploads = join(data,"media");
const usePostgres = bookingMode !== "phone" && Boolean(databaseUrl);
const postgres = usePostgres ? await (await import("./postgres-store.mjs")).connectPostgres(databaseUrl) : null;
let useDisk = bookingMode !== "phone" && !usePostgres && !hosted;
if (hosted && !usePostgres && bookingMode==="online") {
  const mount = process.env.DATA_DIR ? await stat(data).catch(error=>{
    if(error.code!=="ENOENT") throw error;
    return null;
  }) : null;
  useDisk=Boolean(mount?.isDirectory());
  if(!useDisk) console.warn("No persistent database configured. Using WhatsApp booking mode.");
}
if (useDisk) await mkdir(uploads,{recursive:true});
const sql = useDisk ? new DatabaseSync(join(data,"salon.sqlite")) : null;
sql?.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS applied_migrations (file TEXT PRIMARY KEY);");
const migrations = new URL("./drizzle/", import.meta.url);
const migrationFiles = !useDisk ? [] : (await readdir(migrations)).filter(name=>name.endsWith(".sql")).sort();
for (const file of migrationFiles) {
  if (sql.prepare("SELECT 1 FROM applied_migrations WHERE file=?").get(file)) continue;
  const migration = await readFile(new URL(file,migrations),"utf8");
  transaction(()=>{
    sql.exec(migration);
    sql.prepare("INSERT INTO applied_migrations VALUES (?)").run(file);
  });
}
function transaction(work) {
  sql.exec("BEGIN IMMEDIATE");
  try {const result=work();sql.exec("COMMIT");return result;}
  catch (error) {sql.exec("ROLLBACK");throw error;}
}
const types = {jpg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",webm:"video/webm"};
function fileRange(value,size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value ?? "");
  if (!match || (!match[1] && !match[2])) return undefined;
  const start = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1;
  return start<=end ? {offset:start,length:end-start+1} : undefined;
}
const publicVideos = new URL("./web/videos/", import.meta.url);
async function serveVideo(incoming,outgoing,name) {
  if (!["GET","HEAD"].includes(incoming.method)) {outgoing.writeHead(405,{Allow:"GET, HEAD"}).end();return;}
  const file = new URL(name,publicVideos);
  const info = await stat(file).catch(error=>{if(error.code!=="ENOENT") throw error;return null;});
  if (!info?.isFile()) {outgoing.writeHead(404).end();return;}
  const {size}=info;
  const range=fileRange(incoming.headers.range,size);
  if (incoming.headers.range && !range) {outgoing.writeHead(416,{"Content-Range":"bytes */"+size}).end();return;}
  const headers={"Content-Type":"video/mp4","X-Content-Type-Options":"nosniff","Accept-Ranges":"bytes","Content-Length":range?.length ?? size,"Cache-Control":"public, max-age=86400"};
  if (range) headers["Content-Range"]="bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+size;
  outgoing.writeHead(range ? 206 : 200,headers);
  if (incoming.method==="HEAD") {outgoing.end();return;}
  await pipeline(createReadStream(file,range ? {start:range.offset,end:range.offset+range.length-1} : {}),outgoing);
}
const env = {
  ...process.env,
  DB:postgres ?? (useDisk ? {
    prepare(query){
      return {bind(...args){
        const statement=sql.prepare(query);
        return {
          first:()=>statement.get(...args),
          all:()=>({results:statement.all(...args)}),
          run:()=>({meta:statement.run(...args)})
        };
      }};
    },
    batch(statements){return transaction(()=>statements.map(statement=>statement.run()));}
  } : undefined),
  BUCKET:postgres?.media ?? (useDisk ? {
    async put(key,stream){
      const target=join(uploads,key);
      const temp=target+".tmp";
      try {await pipeline(Readable.fromWeb(stream),createWriteStream(temp,{flags:"wx"}));await rename(temp,target);}
      catch(error){await unlink(temp).catch(()=>{});throw error;}
    },
    async get(key,options){
      const target=join(uploads,key);
      const info=await stat(target).catch(error=>{if(error.code!=="ENOENT") throw error;return null;});
      if(!info) return null;
      const range=fileRange(options?.range.get("Range"),info.size);
      const stream=createReadStream(target,range ? {start:range.offset,end:range.offset+range.length-1} : {});
      return {size:info.size,range,body:Readable.toWeb(stream),writeHttpMetadata(headers){headers.set("Content-Type",types[key.split(".").pop()]);}};
    }
  } : undefined)
};
createServer(async (incoming,outgoing)=>{
  try {
    const host=incoming.headers.host;
    const target=new URL((hosted?"https://":"http://")+host);
    const url=new URL(incoming.url,target);
    if (url.origin!==target.origin) {outgoing.writeHead(400).end();return;}
    if(url.pathname==="/health") {if(postgres) await postgres.check(); else sql?.prepare("SELECT 1").get();outgoing.writeHead(200).end("OK");return;}
    const video=/^\/videos\/([a-z0-9-]+\.mp4)$/.exec(url.pathname);
    if (video) {await serveVideo(incoming,outgoing,video[1]);return;}
    const headers=new Headers(incoming.headers);
    const forwarded = headers.get("X-Forwarded-For")?.split(",").at(-1)?.trim();
    headers.set("CF-Connecting-IP", (hosted && forwarded) || incoming.socket.remoteAddress || "unknown");
    const hasBody=!["GET","HEAD"].includes(incoming.method);
    const upload=url.pathname==="/api/admin/upload";
    const limit=upload?25*1024*1024:1024*1024;
    const chunks=[];
    let length=0;
    if(hasBody){
      for await (const chunk of incoming){
        length+=chunk.length;
        if(length>limit){
          outgoing.writeHead(413,{"Content-Type":"application/json; charset=utf-8","Connection":"close"}).end(JSON.stringify({error:"Fichier ou requête trop volumineux."}));
          return;
        }
        chunks.push(chunk);
      }
      headers.set("Content-Length",String(length));
    }
    const response=await app.fetch(new Request(url,{method:incoming.method,headers,...(hasBody?{body:Buffer.concat(chunks)}:{})}),env);
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body && incoming.method!=="HEAD") await pipeline(Readable.fromWeb(response.body),outgoing);
    else {await response.body?.cancel();outgoing.end();}
  } catch(error) {
    if(!outgoing.headersSent) outgoing.writeHead(500,{"Content-Type":"text/plain; charset=utf-8"}).end("Erreur serveur.");
    else if(!outgoing.destroyed) outgoing.destroy();
    if(error.code!=="ERR_STREAM_PREMATURE_CLOSE") console.error("Render request failed",error.name);
  }
}).listen(Number(process.env.PORT || 3000),"0.0.0.0",()=>console.log("Salon server ready"));
