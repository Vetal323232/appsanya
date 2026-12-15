import { DurableObject } from "cloudflare:workers";
import model from "./household.js";
import valid from "./valid.js";

function sqlite(storage){
 const exec=(query,...args)=>storage.sql.exec(query,...args);
 return {
  exec,
  transactionSync:fn=>storage.transactionSync(fn),
  prepare(query){
   return {
    all:()=>exec(query).toArray(),
    get:id=>exec(query,id).toArray()[0],
    run(...args){
     if(query.startsWith("INSERT"))return {lastInsertRowid:exec(query+" RETURNING id",...args).one().id};
     exec(query,...args);
    }
   }
  }
 }
}
const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export class House extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);
  this.db=sqlite(ctx.storage);
  this.db.exec("CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT,value TEXT NOT NULL)");
  this.db.exec("CREATE TABLE IF NOT EXISTS initialized(flag INTEGER PRIMARY KEY)");
  this.home=model.household(this.db,valid);
 }
 async fetch(request){
  const seed=new URL(request.url).pathname==="/seed";
  try{
    if(request.method==="POST"){
      const body=await request.text();
      if(body.length>(seed?8000000:65536))return reply(null,413);
      const data=JSON.parse(body);
      if(seed){
        return this.db.transactionSync(()=>{
          if(this.db.exec("SELECT * FROM initialized").toArray().length)return reply(null,409);
          for(const table of ["entries","items"]){
            for(const {id,...row} of data[table]){
              if(!Number.isSafeInteger(id)||(table==="entries"&&!valid(row)))throw Error("Invalid import");
              this.db.exec("INSERT INTO "+table+"(id,value) VALUES(?,?)",id,JSON.stringify(row));
            }
          }
          this.db.exec("INSERT INTO initialized VALUES(1)");
          return reply({ok:true});
        });
      }
      if(!this.db.exec("SELECT * FROM initialized").toArray().length)return reply(null,503);
      this.home.commit(data);
    }else if(request.method!=="GET"||seed)return reply(null,405);
    return reply(this.home.state());
  }catch(err){return reply(null,err.status||400)}
 }
}
export default {
 async fetch(request,env){
   const path=new URL(request.url).pathname;
   if(!["/state","/seed","/share"].includes(path))return reply(null,404);
   const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
   if(!token)return reply(null,403);
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
   const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
   const account=[env.V_HASH,env.S_HASH,env.SEED_HASH].indexOf(hash);
   if(account<0||(account===2)!==(path==="/seed"))return reply(null,403);
   if(path==="/share")return reply({account});
   const obj=env.HOUSE.get(env.HOUSE.idFromName("flat"));
   return obj.fetch(request);
 }
};
