// One-time transfer into this deployment. Keys never leave the local folder except for HTTPS authentication.
const url="https://na-dvoih-appsanya.appsanya.workers.dev";
const keys=require("./.cloud-local/keys.json");
const qr=require("qrcode");
const fs=require("node:fs");
const {DatabaseSync}=require("node:sqlite");
const {isDeepStrictEqual}=require("node:util");
async function call(path,n,data){
 const res=await fetch(url+path,{method:data?"POST":"GET",redirect:"error",headers:n===undefined?{}:{Authorization:"Bearer "+keys[n]},body:data?JSON.stringify(data):undefined});
 if(!res.ok)throw Error(path+" "+res.status);
 return res.json();
}
async function main(){
 if((await fetch(url+"/state")).status!==403)throw Error("Expected unauthorized denial");
 for(let i=0;i<2;i++)if((await call("/share",i)).account!==i)throw Error("Account mismatch");
 console.log("Both logins verified. Anonymous request denied.");
 const db=new DatabaseSync("ledger.sqlite",{readOnly:true});
 const rows=table=>db.prepare("SELECT * FROM "+table+" ORDER BY id DESC").all().map(r=>({rev:1,...JSON.parse(r.value),id:r.id}));
 db.exec("BEGIN");
 const state={entries:rows("entries"),items:rows("items")};db.close();
 const before=await call("/state",0);
 if(!before.entries.length&&!before.items.length){
   try{await call("/seed",2,state)}catch(e){if(!e.message.endsWith("409"))throw e}
 }
 for(let i=0;i<2;i++){
  const remote=await call("/state",i);
  if(!isDeepStrictEqual(state,remote))throw Error("Journal differs");
  const link=url+"/#"+keys[i];
  const image=await qr.toDataURL(link,{width:360});
  const name=["Виталик","Саня"][i];
  fs.writeFileSync(".cloud-local/"+["vitalik","sanya"][i]+".html",`<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>На двоих · ${name}</title><style>body{font:18px system-ui;text-align:center;background:#101011;color:white;margin:6vh auto;padding:18px;max-width:470px}h1{color:#c2ff45}img{border-radius:16px;max-width:90%}a{display:block;background:#c2ff45;padding:17px;border-radius:20px;margin:22px;color:#111;font-weight:bold;text-decoration:none}p{color:#c6c6cc}</style><h1>На двоих · ${name}</h1><p>Отсканируйте камерой телефона или нажмите кнопку для входа на этом устройстве.</p><img src="${image}"><a href="${link}" rel="noreferrer">Войти · ${name}</a><p>Личный ключ даёт полный доступ к журналу. Храните его в тайне.</p></html>`);
 }
 console.log("Verified records",state.entries.length,state.items.length);
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
