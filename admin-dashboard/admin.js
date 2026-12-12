(() => {
"use strict";
const API = "https://fukoria-admin-api.nightfriendr.workers.dev";
const $ = id => document.getElementById(id);
let auth;
function status(message){$("global-status").textContent=message||"";}
async function request(path){
  const user=auth.currentUser;
  if(!user)throw new Error("Sesi login berakhir.");
  const token=await user.getIdToken(true);
  const response=await fetch(API+path,{headers:{Authorization:"Bearer "+token}});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Permintaan gagal.");
  return data;
}
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
async function loadUsers(){
  status("Memuat pengguna...");
  const data=await request("/api/users");
  const list=$("users");list.replaceChildren();
  if(!data.users.length)list.append(node("p","empty","Belum ada data pengguna."));
  data.users.forEach(user=>{
    const b=node("button","user-button");b.type="button";
    b.append(node("span","",user.fullName||"Tanpa nama"),node("small","",user.email||user.uid));
    b.addEventListener("click",()=>loadChats(user));list.append(b);
  });
  status(data.users.length+" pengguna dimuat.");
}
async function loadChats(user){
  const detail=$("detail");detail.replaceChildren(node("h2","",user.fullName||"Pengguna"),node("p","muted",(user.email||"")+" · UID: "+user.uid));
  const loading=node("p","muted","Memuat seluruh arsip chat...");detail.append(loading);
  try{
    const data=await request("/api/users/"+encodeURIComponent(user.uid)+"/chats");
    loading.remove();
    if(!data.chats.length){detail.append(node("p","empty","Belum ada percakapan."));return;}
    data.chats.sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
    data.chats.forEach(chat=>{
      const card=node("article","chat"+(chat.userDeleted?" deleted":""));
      const head=node("div","chat-head");head.append(node("strong","",chat.title));
      if(chat.userDeleted)head.append(node("span","tag","DIARSIPKAN PENGGUNA"));
      card.append(head,node("p","muted","ID: "+chat.id+" · "+(chat.messages||[]).length+" pesan"));
      (chat.messages||[]).forEach(message=>{
        const m=node("div","message "+(message.role==="user"?"user":""));
        m.append(node("div","role",message.role==="user"?"PENGGUNA":"ASSISTANT"),node("div","",String(message.text||"")));
        card.append(m);
      });
      detail.append(card);
    });
    status("Arsip "+user.fullName+" berhasil dimuat.");
  }catch(error){loading.textContent=error.message;status("Gagal memuat arsip.");}
}
async function start(){
  $("login").hidden=true;$("app").hidden=false;$("logout").hidden=false;
  try{await loadUsers();}catch(error){status(error.message);}
}
document.addEventListener("DOMContentLoaded",()=>{
  if(!window.FUKORIA_FIREBASE){$("login-status").textContent="Konfigurasi Firebase tidak ditemukan.";return;}
  if(!firebase.apps.length)firebase.initializeApp(window.FUKORIA_FIREBASE);
  auth=firebase.auth();
  $("login-form").addEventListener("submit",async event=>{
    event.preventDefault();$("login-status").textContent="Memverifikasi akun...";
    try{await auth.signInWithEmailAndPassword($("email").value.trim(),$("password").value);await start();}
    catch(error){$("login-status").textContent=error.message;}
  });
  $("refresh").addEventListener("click",()=>loadUsers().catch(e=>status(e.message)));
  $("logout").addEventListener("click",()=>auth.signOut().then(()=>location.reload()));
  auth.onAuthStateChanged(user=>{if(user)start();});
});
})();