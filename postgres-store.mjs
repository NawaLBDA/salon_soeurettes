import {readFile} from "node:fs/promises";
import pg from "pg";

export async function connectPostgres(connectionString) {
  const pool=new pg.Pool({connectionString,max:3,connectionTimeoutMillis:8000});
  pool.on("error",error=>console.error("PostgreSQL connection error",error.code ?? error.name));
  const schema=await readFile(new URL("./postgres-schema.sql",import.meta.url),"utf8");
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(31869352)");
    await client.query("CREATE TABLE IF NOT EXISTS salon_schema (version INTEGER PRIMARY KEY)");
    if (!(await client.query("SELECT 1 FROM salon_schema WHERE version=1")).rowCount) {
      await client.query(schema);
      await client.query("INSERT INTO salon_schema VALUES (1)");
    }
    if (!(await client.query("SELECT 1 FROM salon_schema WHERE version=2")).rowCount) {
      await client.query("CREATE TABLE IF NOT EXISTS salon_media (key TEXT PRIMARY KEY, content_type TEXT NOT NULL, content BYTEA NOT NULL)");
      await client.query("INSERT INTO salon_schema VALUES (2)");
    }
    await client.query("COMMIT");
  } catch(error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {client.release();}
  function statement(query,args) {
    let n=0;
    const insertIgnore=query.startsWith("INSERT OR IGNORE ");
    const updateIgnore=query.startsWith("UPDATE OR IGNORE ");
    const rendered=query.replace(/^(INSERT|UPDATE) OR IGNORE /,"$1 ").replace(/\?/g,()=>"$"+(++n));
    const sql=rendered+(insertIgnore?" ON CONFLICT DO NOTHING":"");
    const execute=async (connection=pool)=>{
      try {return await connection.query(sql,args);}
      catch(error){
        if(updateIgnore && connection===pool && error.code==="23505") return {rowCount:0,rows:[]};
        throw error;
      }
    };
    return {
      execute,
      async first(){return (await execute()).rows[0];},
      async all(){return {results:(await execute()).rows};},
      async run(){return {meta:{changes:(await execute()).rowCount}};}
    };
  }
  return {
    check:()=>pool.query("SELECT 1"),
    media:{
      async put(key,stream,{httpMetadata}){
        const content=Buffer.from(await new Response(stream).arrayBuffer());
        const client=await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("SELECT pg_advisory_xact_lock(31869353)");
          const {rows:[{size}]}=await client.query("SELECT COALESCE(SUM(octet_length(content)),0) AS size FROM salon_media");
          if(Number(size)+content.length>100*1024*1024) {
            const error=new Error("Media quota");
            error.code="SALON_MEDIA_QUOTA";
            throw error;
          }
          await client.query("INSERT INTO salon_media VALUES ($1,$2,$3)",[key,httpMetadata.contentType,content]);
          await client.query("COMMIT");
        }catch(error){await client.query("ROLLBACK");throw error;}
        finally{client.release();}
      },
      async get(key,{range:headers}={}){
        const {rows:[item]}=await pool.query("SELECT content_type,octet_length(content) AS size FROM salon_media WHERE key=$1",[key]);
        if(!item) return null;
        const match=/^bytes=(\d*)-(\d*)$/.exec(headers?.get("range") ?? "");
        const start=match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0,item.size-Number(match[2])) : 0;
        const end=match?.[1] && match[2] ? Math.min(item.size-1,Number(match[2])) : item.size-1;
        const range=match && start<=end ? {offset:start,length:end-start+1} : undefined;
        const {rows:[data]}=await pool.query("SELECT substring(content FROM $2::integer FOR $3::integer) AS body FROM salon_media WHERE key=$1",[key,(range?.offset ?? 0)+1,range?.length ?? item.size]);
        if(!data) return null;
        return {size:item.size,range,body:data.body,writeHttpMetadata:target=>target.set("Content-Type",item.content_type)};
      },
      delete:(key)=>pool.query("DELETE FROM salon_media WHERE key=$1",[key])
    },
    prepare:(query)=>({bind:(...args)=>statement(query,args)}),
    async batch(statements) {
      const client=await pool.connect();
      try{
        await client.query("BEGIN");
        const result=[];
        for (const item of statements) result.push(await item.execute(client));
        await client.query("COMMIT");
        return result;
      }catch(error){await client.query("ROLLBACK");throw error;}
      finally{client.release();}
    }
  };
}
