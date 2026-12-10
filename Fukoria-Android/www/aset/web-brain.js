/* Fukoria Web Brain — mesin personalisasi lokal berbasis profil, bukan AI Assistant. */
(function (w) {
  "use strict";
  var VERSION = "1.0.0";
  function read(key, fallback) {
    try { if (w.FukoriaData) return w.FukoriaData.load(key, fallback); var v=JSON.parse(localStorage.getItem("fk_"+key)); return v===null?fallback:v; }
    catch (_) { return fallback; }
  }
  function write(key, value) {
    try { if (w.FukoriaData) w.FukoriaData.save(key,value); else localStorage.setItem("fk_"+key,JSON.stringify(value)); return true; }
    catch (_) { return false; }
  }
  function id(prefix) { return prefix+"_"+(w.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,10)); }
  function clean(v) { return String(v==null?"":v).trim(); }
  function profileSummary(p) {
    p=p||{};
    var role=p.activityStatus||"other";
    var education=(role==="school"||role==="college")?(p.education||{}):null;
    var work=(role==="employee"||role==="freelance"||role==="business"||role==="jobseeker")?(p.work||{}):null;
    return { activityStatus:role, age:(p.identity&&p.identity.age)||null, education:education, work:work,
      goals:Array.isArray(p.goals)?p.goals:[], challenges:Array.isArray(p.challenges)?p.challenges:[],
      focusPreference:(p.learning&&p.learning.focusPreference)||"flexible",
      planningStyle:(p.personality&&p.personality.planningStyle)||"balanced",
      restPreference:Array.isArray(p.restPreference)?p.restPreference:[], updatedAt:Date.now(), engine:VERSION };
  }
  function restMinutes(value) {
    var match=String(value==null?"":value).match(/(\d+)/);
    return match?Math.max(1,Math.min(120,Number(match[1]))):10;
  }
  function chooseTime(p, index) {
    var slot=(p.routine&&p.routine.freeTime)||"afternoon";
    var bases={morning:["08:00","08:35","09:15"],afternoon:["16:00","16:35","17:15"],evening:["19:00","19:35","20:15"],flexible:["09:00","14:00","19:00"]};
    return (bases[slot]||bases.afternoon)[index%3];
  }
  function buildRecommendations(p) {
    var out=[], role=p.activityStatus||"other", goal=(p.goals||[]), challenge=(p.challenges||[]), focus=(p.learning&&p.learning.focusPreference)||"medium", mins=focus==="short"?15:focus==="long"?45:25;
    var context="aktivitas harian";
    if(role==="school") context="belajar sekolah"+(p.education&&p.education.major?" · "+p.education.major:"");
    else if(role==="college") context="kuliah"+(p.education&&p.education.major?" · "+p.education.major:"");
    else if(role==="employee") context="pekerjaan";
    else if(role==="freelance") context="proyek freelance";
    else if(role==="business") context="mengelola usaha";
    var primary=goal[0]||"menjaga konsistensi aktivitas";
    out.push({id:id("proposal"),text:role==="school"||role==="college"?"Selesaikan satu prioritas "+context:"Kerjakan satu prioritas "+context,durationMin:mins,time:chooseTime(p,0),reason:"Dipilih karena aktivitas utama kamu adalah "+context+" dan prioritasmu: "+primary+".",category:"priority"});
    if(challenge.indexOf("procrastination")>=0||challenge.indexOf("consistency")>=0) out.push({id:id("proposal"),text:"Pecah satu tugas besar menjadi 3 langkah kecil",durationMin:15,time:chooseTime(p,1),reason:"Membantu memulai tugas tanpa membebani diri dengan target besar.",category:"consistency"});
    else if(goal.indexOf("focus")>=0||goal.indexOf("productivity")>=0) out.push({id:id("proposal"),text:"Selesaikan satu sesi fokus tanpa multitasking",durationMin:mins,time:chooseTime(p,1),reason:"Selaras dengan tujuan meningkatkan fokus.",category:"focus"});
    var rest=(p.restPreference||[]); var restName=rest[0]==="walk"?"Jalan ringan":rest[0]==="music"?"Istirahat sambil mendengarkan musik":"Jeda relaksasi tanpa layar";
    out.push({id:id("proposal"),text:restName,durationMin:restMinutes(p.routine&&p.routine.restDuration),time:chooseTime(p,2),reason:"Mengikuti preferensi istirahat yang kamu pilih.",category:"recovery"});
    if(goal.length>1) out.push({id:id("proposal"),text:"Tinjau progres untuk tujuan: "+goal[1],durationMin:10,time:chooseTime(p,2),reason:"Membantu menjaga tujuan kedua tetap terlihat.",category:"review"});
    return out.slice(0,4);
  }
  function analyse(p) {
    var signals=[], role=p.activityStatus||"other";
    if((p.challenges||[]).indexOf("procrastination")>=0) signals.push("Pengguna menyebut penundaan sebagai hambatan; prioritaskan langkah awal yang kecil.");
    var planning=p.personality&&p.personality.planningStyle;
    if(planning==="Spontan"||planning==="Sangat spontan") signals.push("Jadwal sebaiknya fleksibel dan tidak terlalu padat.");
    else if(planning==="Sangat terencana"||planning==="Terencana") signals.push("Rencana bertahap dan daftar prioritas dapat membantu menjaga alur aktivitas.");
    if(p.learning&&p.learning.focusPreference==="short") signals.push("Sesi fokus pendek lebih sesuai dengan preferensi yang dilaporkan.");
    if(p.learning&&p.learning.focusPreference==="long") signals.push("Pengguna menyukai sesi fokus panjang; tetap sediakan jeda.");
    return {engine:VERSION, generatedAt:Date.now(), activityContext:role, needs:(p.goals||[]), challenges:(p.challenges||[]), signals:signals, confidence:"rule-based; berdasarkan jawaban pengguna, bukan diagnosis", revision:1};
  }
  function commitProfile(profile, accepted, reminders) {
    var existing=read("tasks",[]); if(!Array.isArray(existing)) existing=[];
    var known={}; existing.forEach(function(t){if(t&&t.id)known[t.id]=true;});
    (accepted||[]).forEach(function(p){ if(!p||!clean(p.text))return; var taskId=id("task"); if(known[taskId])return;
      existing.push({id:taskId,text:clean(p.text),completed:false,createdAt:Date.now(),source:"web-brain",category:p.category||"personal",scheduledTime:p.time||null,durationMin:Number(p.durationMin)||25,reminderEnabled:!!(reminders&&reminders.enabled)});
    });
    var savedProfile=write("profile",profile), savedAnalysis=write("brain_analysis",analyse(profile));
    var savedTasks=write("tasks",existing), savedReminders=write("reminders",reminders||{enabled:false,rules:[]});
    return {ok:!!(savedProfile&&savedAnalysis&&savedTasks&&savedReminders),profile:profile,analysis:analyse(profile),tasks:existing,
      saved:{profile:!!savedProfile,analysis:!!savedAnalysis,tasks:!!savedTasks,reminders:!!savedReminders}};
  }
  w.FukoriaWebBrain={version:VERSION,read:read,write:write,analyse:analyse,buildRecommendations:buildRecommendations,commitProfile:commitProfile,profileSummary:profileSummary};
})(window);
