// Only deployed on the HTTPS version.
async function online(){
 const credential=location.hash.slice(1)||localStorage.keyToken;
 history.replaceState(null,"",location.pathname+location.search);
 function login(message){
   document.querySelector("main").hidden=true;
   document.querySelector("nav").hidden=true;
   show("На двоих",message);
   $("close").hidden=true;
   modal.oncancel=e=>e.preventDefault();
   const form=append($("content"),"form");
   const input=append(form,"input");
   input.type="password";input.placeholder="Личная ссылка или ключ";input.required=true;
   input.autocomplete="current-password";
   const button=append(form,"button","Войти");button.className="primary";
   form.onsubmit=e=>{
    e.preventDefault();
    const value=input.value.trim().split("#").pop();
    if(!/^[0-9a-f]{64}$/.test(value)){input.setCustomValidity("Проверьте личную ссылку");input.reportValidity();return}
    localStorage.keyToken=value;location.reload();
   };
   input.oninput=()=>input.setCustomValidity("");
 }
 if(!credential)return login("Откройте свою ссылку из файла доступа или вставьте её ниже.");
 key=credential;
 try{
   const {account}=await api("share");
   localStorage.resident=account;
   localStorage.keyToken=credential;
   $("connect").hidden=true;
   profile();
   $("profile").onclick=()=>{
    show(names[account],"Личный вход на этом устройстве. Для повторного входа понадобится ваша ссылка.");
    btn($("content"),"Выйти",()=>{localStorage.removeItem("keyToken");localStorage.removeItem("resident");location.replace("/")});
   };
   route(requestedPage(),false);
   await init();
 }catch(e){login("Не удалось войти. Проверьте соединение и личную ссылку.")}
}
online();
