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
