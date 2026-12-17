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
    b.addEventListener("click",()=>loadDetail(user));list.append(b);
  });
  status(data.users.length+" pengguna dimuat.");
}
const NONE="Belum tersedia";
const LABELS={fullName:"Nama",name:"Nama",displayName:"Nama tampilan",email:"Email",identity:"Identitas",age:"Umur",hobby:"Hobi",hobbies:"Hobi",interests:"Minat",activityStatus:"Status aktivitas",education:"Pendidikan",major:"Jurusan",work:"Pekerjaan",goals:"Tujuan",challenges:"Hambatan",learning:"Belajar",focusPreference:"Preferensi fokus",personality:"Kepribadian",planningStyle:"Gaya perencanaan",restPreference:"Preferensi istirahat",routine:"Rutinitas",freeTime:"Waktu luang",productiveTime:"Jam aktif",restDuration:"Durasi istirahat",screenLimitHours:"Batas layar (jam)",completedAt:"Selesai pada",completed:"Selesai",createdAt:"Dibuat",updatedAt:"Diperbarui",startedAt:"Mulai",endedAt:"Berakhir",lastLoginAt:"Login terakhir",at:"Waktu",date:"Tanggal",text:"Isi",scheduledTime:"Jam dijadwalkan",durationMin:"Durasi (menit)",reminderEnabled:"Pengingat",sessions:"Jumlah sesi",focusSec:"Total fokus (detik)",focusedSeconds:"Fokus (detik)",plannedSeconds:"Rencana (detik)",energy:"Energi",clarity:"Kejernihan",difficulty:"Kesulitan",symptoms:"Keluhan",phase:"Tahap",checkins:"Check-in",breaks:"Jeda",rules:"Aturan",enabled:"Aktif",size:"Ukuran (byte)",contentType:"Tipe file",providers:"Metode login"};
const label=k=>LABELS[k]||String(k).replace(/^fk_/,"").replace(/_/g," ").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase());
const empty=v=>v===undefined||v===null||v===""||(typeof v==="object"&&!Object.keys(v).length);
function format(key,v){
  if(empty(v))return NONE;
  if(typeof v==="boolean")return v?"Ya":"Tidak";
  const isTime=/(At|^at|^end)$/.test(key);
  if(isTime&&(typeof v==="number"&&v>1e11||typeof v==="string"&&/^\d{4}-\d\d-\d\dT/.test(v)))return new Date(v).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"});
  return String(v);
}
function valueNode(key,v){
  if(!empty(v)&&Array.isArray(v)){
    if(v.every(x=>x===null||typeof x!=="object"))return node("span","",v.map(x=>format(key,x)).join(", "));
    const box=node("details");box.append(node("summary","",v.length+" entri"));
    v.forEach((item,i)=>box.append(node("h4","","Entri "+(i+1)),table(item&&typeof item==="object"&&!Array.isArray(item)?item:{Nilai:item})));
    return box;
  }
  if(!empty(v)&&typeof v==="object")return table(v);
  return node("span",empty(v)?"empty":"",format(key,v));
}
function table(obj){
  const t=node("table","info");const head=t.createTHead().insertRow();head.append(node("th","","Informasi"),node("th","","Data"));
  const body=t.createTBody();
  Object.entries(obj).forEach(([k,v])=>{const row=body.insertRow();row.append(node("th","",label(k)));row.insertCell().append(valueNode(k,v));});
  return t;
}
function block(title,state,build){
  const s=node("section","block");s.append(node("h3","",title));
  if(state.status==="error")s.append(node("p","failed","Gagal memuat: "+state.error));
  else if(empty(state.data))s.append(node("p","empty",NONE));
  else s.append(build(state.data));
  return s;
}
const SECTIONS=[
  ["Onboarding dan preferensi",["fk_onboarding_draft","fk_goals","fk_brain_analysis"]],
  ["Jadwal, pengingat, tugas, dan aktivitas",["fk_tasks","fk_reminders","fk_day","fk_run","fk_dur","fk_limit"]],
  ["Riwayat fokus dan sesi",["fk_history"]],
  ["Check-in, jeda, dan wellness",["fk_wellness"]],
  ["Riwayat Insight",[]],
  ["Pengaturan dan soundscape",["fk_settings","fk_vol","fk_active"]]
];
function renderDetail(detail,data){
  const app=data.collections.appData;
  const docs=Object.fromEntries((app.data||[]).map(d=>[d.id,d]));
  const used=new Set();
  const pick=keys=>({status:app.status,error:app.error,data:Object.fromEntries(keys.filter(k=>docs[k]).map(k=>{used.add(k);return[k,docs[k].fields.value];}))});
  const rows=state=>({status:state.status,error:state.error,data:(state.data||[]).map(d=>({id:d.id,...d.fields}))});
  detail.append(block("Akun",data.auth,a=>table({...a,"Status akun":(a.disabled?"Dinonaktifkan":"Aktif")+" & "+(a.emailVerified?"Terverifikasi":"Belum terverifikasi")})));
  detail.append(block("Profil dan identitas",data.profile,table));
  detail.append(block("Profil dari aplikasi",pick(["fk_profile"]),table));
  SECTIONS.forEach(([title,keys])=>{
    const prefix=title.startsWith("Pengaturan")?Object.keys(docs).filter(k=>k.startsWith("fk_sound_")):[];
    if(title==="Riwayat Insight"){
      detail.append(node("p","muted","Insight dihitung dari riwayat fokus dan wellness di atas; Web tidak menyimpannya terpisah."));return;
    }
    detail.append(block(title,pick([...keys,...prefix]),table));
    if(title.startsWith("Riwayat fokus"))detail.append(block("Sesi fokus tersimpan",rows(data.collections.focusSessions),list=>valueNode("sesi",list)));
    if(title.startsWith("Pengaturan"))detail.append(block("Lagu yang diunggah",rows(data.collections.soundscapes),list=>valueNode("lagu",list)));
  });
  detail.append(block("Percakapan AI",data.collections.assistantChats,chats=>{
    const box=node("div");
    chats.slice().sort((a,b)=>String(b.fields.updatedAt||"").localeCompare(String(a.fields.updatedAt||""))).forEach(c=>{
      const f=c.fields,card=node("details","chat"+(f.userDeleted?" deleted":""));
      card.append(node("summary","",(f.title||"Percakapan")+(f.userDeleted?" (diarsipkan pengguna)":"")+" · "+format("updatedAt",f.updatedAt)));
      (f.messages||[]).forEach(m=>{const el=node("div","message "+(m.role==="user"?"user":""));el.append(node("div","role",m.role==="user"?"PENGGUNA":"ASSISTANT"),node("div","",String(m.text||"")));card.append(el);});
      box.append(card);
    });
    return box;
  }));
  const rest=pick(Object.keys(docs).filter(k=>!used.has(k)&&k!=="fk_profile"));
  Object.entries(data.collections).forEach(([name,state])=>{
    if(!["appData","focusSessions","soundscapes","assistantChats"].includes(name))rest.data[name]=state.status==="error"?"Gagal memuat: "+state.error:rows(state).data;
  });
  detail.append(block("Data aplikasi lainnya",rest,table));
  if(data.discovery.status==="error")detail.append(node("p","failed","Pencarian koleksi tambahan gagal: "+data.discovery.error));
}
let selected="";
async function loadDetail(user){
  selected=user.uid;
  const detail=$("detail");detail.replaceChildren(node("h2","",user.fullName||"Pengguna"),node("p","muted",(user.email||"")+" · UID: "+user.uid));
  const loading=node("p","muted","Memuat data pengguna...");detail.append(loading);
  try{
    const data=await request("/api/users/"+encodeURIComponent(user.uid)+"/detail");
    if(selected!==user.uid)return;
    loading.remove();renderDetail(detail,data);
    status("Data "+(user.fullName||user.uid)+" selesai dimuat.");
  }catch(error){if(selected!==user.uid)return;loading.className="failed";loading.textContent="Gagal memuat: "+error.message;status("Gagal memuat data.");}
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