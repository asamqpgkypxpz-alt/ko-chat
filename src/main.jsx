import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { MessageCircle, Mic2, Gift, Crown, Users, ImagePlus, LogIn, LogOut, Search, Plus, Send, Coins, Heart, Radio, Sparkles } from "lucide-react";
import "./style.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const demoRooms = [
  {id:"r1",name:"سوالف المساء",topic:"تعرف على أصدقاء جدد",members:28,live:true},
  {id:"r2",name:"قهوة وهدوء",topic:"جلسة خفيفة وموسيقى",members:14,live:true},
  {id:"r3",name:"أصدقاء كو",topic:"غرفة الأصدقاء",members:9,live:false}
];
const demoFriends = [{id:"f1",name:"ليان",online:true,initial:"ل"},{id:"f2",name:"سامي",online:true,initial:"س"},{id:"f3",name:"نور",online:false,initial:"ن"}];

function App(){
  const [session,setSession]=useState(null), [profile,setProfile]=useState(null);
  const [tab,setTab]=useState("home"), [rooms,setRooms]=useState(demoRooms), [friends,setFriends]=useState(demoFriends);
  const [messages,setMessages]=useState([]), [activeChat,setActiveChat]=useState("ليان");
  const [draft,setDraft]=useState(""), [authEmail,setAuthEmail]=useState(""), [authPass,setAuthPass]=useState("");
  const [authName,setAuthName]=useState(""), [authMode,setAuthMode]=useState("login"), [notice,setNotice]=useState("");
  const [coins,setCoins]=useState(120), [selectedRoom,setSelectedRoom]=useState(null), [photoBusy,setPhotoBusy]=useState(false);
  const configured=!!supabase;

  useEffect(()=>{
    if(!supabase) return;
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));
    return ()=>subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!supabase || !session?.user) {setProfile(null);return;}
    supabase.from("profiles").select("*").eq("id",session.user.id).maybeSingle().then(({data})=>setProfile(data));
  },[session]);
  useEffect(()=>{
    if(!supabase || !session?.user) return;
    const channel=supabase.channel("public-chat")
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},payload=>{
        setMessages(old=>[...old,payload.new]);
      }).subscribe();
    return ()=>supabase.removeChannel(channel);
  },[session]);

  const displayName=profile?.display_name || session?.user?.email?.split("@")[0] || "زائر كو";
  async function authSubmit(e){
    e.preventDefault(); if(!supabase){setNotice("اربط المشروع بقاعدة Supabase أولاً لتفعيل الحسابات الحقيقية.");return;}
    const result=authMode==="signup"
      ? await supabase.auth.signUp({email:authEmail,password:authPass,options:{data:{display_name:authName}}})
      : await supabase.auth.signInWithPassword({email:authEmail,password:authPass});
    if(result.error) setNotice(result.error.message); else setNotice(authMode==="signup"?"تم إنشاء الحساب. تحقق من بريدك إذا طُلب ذلك.":"أهلاً بعودتك!");
  }
  async function logout(){await supabase?.auth.signOut();setSession(null);setNotice("تم تسجيل الخروج.");}
  async function sendMessage(e){
    e.preventDefault(); if(!draft.trim())return;
    if(!supabase || !session){setMessages(old=>[...old,{id:Date.now(),body:draft,sender_name:displayName,created_at:new Date().toISOString()}]);setDraft("");return;}
    const {error}=await supabase.from("messages").insert({body:draft,sender_id:session.user.id,room_id:null,recipient_label:activeChat});
    if(error)setNotice(error.message); else setDraft("");
  }
  async function uploadPhoto(e){
    const file=e.target.files?.[0]; if(!file)return;
    if(!supabase || !session){setNotice("رفع الصور الحقيقي يحتاج ربط Supabase وتسجيل الدخول.");return;}
    setPhotoBusy(true);
    const path=`${session.user.id}/${Date.now()}-${file.name}`;
    const {error}=await supabase.storage.from("chat-media").upload(path,file,{upsert:false});
    if(error)setNotice(error.message); else {
      const {data}=supabase.storage.from("chat-media").getPublicUrl(path);
      const {error:msgErr}=await supabase.from("messages").insert({body:"",image_url:data.publicUrl,sender_id:session.user.id,recipient_label:activeChat});
      setNotice(msgErr?msgErr.message:"تم إرسال الصورة.");
    }
    setPhotoBusy(false);
  }
  async function follow(name){
    if(!supabase || !session){setNotice("سجّل الدخول لتفعيل متابعة الأصدقاء.");return;}
    setNotice("أضف جدول profiles للأصدقاء من لوحة Supabase ثم فعّل المتابعة."); 
  }
  async function sendGift(gift){
    if(coins<gift.cost){setNotice("رصيد العملات غير كافٍ.");return;}
    setCoins(c=>c-gift.cost); setNotice(`أرسلت ${gift.name}! (رصيد العرض التجريبي فقط)`);
  }
  const nav=[["home","الرئيسية",Sparkles],["rooms","الغرف الصوتية",Mic2],["chat","الرسائل",MessageCircle],["friends","الأصدقاء",Users],["wallet","الهدايا والعملات",Gift],["vip","VIP",Crown]];
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark">كو</div><div><b>كو شات</b><small>قريبين مهما بعدنا</small></div></div>
      <div className="top-actions"><div className="coin-pill"><Coins size={16}/>{coins} <span>عملة</span></div>
      {session?<button className="icon-btn" onClick={logout} title="خروج"><LogOut size={18}/></button>:<button className="login-btn" onClick={()=>setTab("account")}><LogIn size={16}/> دخول</button>}</div>
    </header>
    <div className="layout">
      <aside className="sidebar"><div className="user-mini"><div className="avatar">{displayName.slice(0,1)}</div><div><b>{displayName}</b><small>{session?"عضو كو":"زائر — جرّب الموقع"}</small></div><span className="online-dot"/></div>
        <nav>{nav.map(([id,label,Icon])=><button key={id} className={tab===id?"nav-item active":"nav-item"} onClick={()=>setTab(id)}><Icon size={19}/><span>{label}</span>{id==="chat"&&<i>2</i>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><Sparkles size={18}/><b>مساحتك، أصدقاؤك</b><p>كو شات يجمع الناس في مكان واحد.</p></div><small>© 2026 Ko Chat</small></div>
      </aside>
      <main className="content">
        {tab==="home"&&<><section className="welcome"><div><span className="eyebrow">أهلاً بك في كو شات</span><h1>مكانك للّمة الحلوة ✨</h1><p>تعرّف على أصدقاء، ادخل غرفتك المفضلة وابدأ الحديث.</p><button className="primary" onClick={()=>setTab("rooms")}>اكتشف الغرف <Radio size={17}/></button></div><div className="welcome-art"><div className="orbit o1"/><div className="orbit o2"/><div className="bubble b1">👋</div><div className="bubble b2">💬</div><div className="big-mic"><Mic2 size={48}/></div></div></section>
        <div className="section-head"><div><h2>غرف نشطة الآن</h2><p>انضم إلى محادثة تناسب مزاجك</p></div><button className="text-btn" onClick={()=>setTab("rooms")}>عرض الكل</button></div>
        <div className="room-grid">{rooms.slice(0,3).map((r,i)=><RoomCard key={r.id} room={r} index={i} onClick={()=>{setSelectedRoom(r);setTab("rooms")}}/>)}</div>
        <div className="section-head"><div><h2>أصدقاء مقترحون</h2><p>ابدأ التعارف وتابع أصدقاءك</p></div></div><div className="friend-row">{friends.map(f=><div className="friend-card" key={f.id}><div className="avatar">{f.initial}</div><div className="friend-info"><b>{f.name}</b><small>{f.online?"متصل الآن":"غير متصل"}</small></div><button className="follow-btn" onClick={()=>follow(f.name)}>متابعة</button></div>)}</div></>}
        {tab==="rooms"&&<><div className="page-title"><span className="eyebrow">الصوت يجمعنا</span><h1>الغرف الصوتية</h1><p>اختر غرفة وابدأ جلسة ممتعة مع الآخرين.</p></div><div className="room-grid">{rooms.map((r,i)=><RoomCard key={r.id} room={r} index={i} onClick={()=>setSelectedRoom(r)}/>)}</div>{selectedRoom&&<div className="room-panel"><div><span className="live-tag">● غرفة مختارة</span><h2>{selectedRoom.name}</h2><p>{selectedRoom.topic}</p><small>هذه واجهة الغرفة. تفعيل الصوت المباشر يتطلب إعداد خدمة صوت مثل LiveKit وخادماً آمناً للتذاكر.</small></div><button className="primary" onClick={()=>setNotice("واجهة الغرفة جاهزة؛ اربط LiveKit لتشغيل الميكروفونات مباشرة.")}><Mic2 size={17}/> دخول الغرفة</button></div>}</>}
        {tab==="chat"&&<><div className="page-title"><span className="eyebrow">رسائلك</span><h1>المحادثات الخاصة</h1><p>تواصل مع أصدقائك برسالة أو صورة.</p></div><div className="chat-layout"><div className="chat-list"><div className="searchbox"><Search size={16}/><input placeholder="ابحث عن محادثة"/></div>{friends.map(f=><button className={activeChat===f.name?"chat-person selected":"chat-person"} onClick={()=>setActiveChat(f.name)} key={f.id}><div className="avatar small">{f.initial}</div><div><b>{f.name}</b><small>{f.online?"متصل":"آخر ظهور مؤخراً"}</small></div></button>)}</div><div className="chat-window"><div className="chat-header"><div className="avatar small">{activeChat.slice(0,1)}</div><div><b>{activeChat}</b><small>محادثة خاصة</small></div></div><div className="messages">{messages.map((m,i)=><div className="message" key={m.id||i}><b>{m.sender_name||"عضو"}</b><p>{m.body}</p>{m.image_url&&<img src={m.image_url} alt="صورة مرسلة"/>}<small>{m.created_at?new Date(m.created_at).toLocaleTimeString("ar",{hour:"2-digit",minute:"2-digit"}):"الآن"}</small></div>)}{messages.length===0&&<div className="empty-chat"><MessageCircle size={30}/><b>ابدأ المحادثة</b><span>اكتب أول رسالة إلى {activeChat}</span></div>}</div><form className="composer" onSubmit={sendMessage}><label className="attach"><ImagePlus size={19}/><input type="file" accept="image/*" onChange={uploadPhoto} disabled={photoBusy}/></label><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="اكتب رسالتك هنا..."/><button className="send-btn" type="submit"><Send size={18}/></button></form></div></div></>}
        {tab==="friends"&&<><div className="page-title"><span className="eyebrow">مجتمع كو</span><h1>الأصدقاء</h1><p>تابع الأشخاص الذين تحب التواصل معهم.</p></div><div className="friend-grid">{friends.map(f=><div className="friend-large" key={f.id}><div className="avatar xl">{f.initial}</div><b>{f.name}</b><small>{f.online?"● متصل الآن":"غير متصل"}</small><button className="primary" onClick={()=>follow(f.name)}> <Heart size={16}/> متابعة</button></div>)}</div></>}
        {tab==="wallet"&&<><div className="page-title"><span className="eyebrow">كرمك يفرّحهم</span><h1>الهدايا والعملات</h1><p>اختر هدية رمزية وأرسلها في الغرفة أو المحادثة.</p></div><div className="wallet-banner"><div><small>رصيدك الحالي</small><h2><Coins/>{coins} <span>عملة</span></h2></div><button className="primary" onClick={()=>setNotice("شراء العملات يحتاج ربط بوابة دفع آمنة والتحقق من عمليات الشراء.")}>شحن العملات</button></div><div className="gift-grid">{[{name:"وردة",emoji:"🌹",cost:10},{name:"قلب",emoji:"💖",cost:20},{name:"نجمة",emoji:"⭐",cost:50},{name:"تاج",emoji:"👑",cost:100}].map(g=><div className="gift-card" key={g.name}><span>{g.emoji}</span><b>{g.name}</b><small><Coins size={14}/>{g.cost}</small><button onClick={()=>sendGift(g)}>إرسال الهدية</button></div>)}</div></>}
        {tab==="vip"&&<><div className="vip-hero"><Crown size={42}/><span className="eyebrow">تميّز مع كو</span><h1>عضوية VIP</h1><p>مزايا إضافية وتجربة أكثر تميزاً داخل المجتمع.</p></div><div className="vip-grid">{["شارة VIP بجانب اسمك","إطار مميز للصورة الشخصية","هدايا حصرية","أولوية في بعض الغرف"].map(x=><div className="vip-benefit"><Sparkles size={18}/>{x}</div>)}</div><button className="primary vip-cta" onClick={()=>setNotice("تفعيل اشتراك VIP يحتاج إعداد خطة دفع واشتراكات على الخادم.")}>استكشف عضوية VIP <Crown size={17}/></button></>}
        {tab==="account"&&<><div className="page-title"><span className="eyebrow">حسابك في كو</span><h1>{authMode==="login"?"تسجيل الدخول":"إنشاء حساب جديد"}</h1><p>سجّل لتبدأ المحادثات ومتابعة الأصدقاء.</p></div><form className="auth-card" onSubmit={authSubmit}>{authMode==="signup"&&<label>الاسم الظاهر<input value={authName} onChange={e=>setAuthName(e.target.value)} required placeholder="اسمك في كو شات"/></label>}<label>البريد الإلكتروني<input type="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} required placeholder="name@example.com"/></label><label>كلمة المرور<input type="password" value={authPass} onChange={e=>setAuthPass(e.target.value)} required minLength="6" placeholder="6 أحرف على الأقل"/></label><button className="primary full" type="submit">{authMode==="login"?"دخول":"إنشاء الحساب"}</button><button type="button" className="text-btn centered" onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"ليس لديك حساب؟ أنشئ حساباً":"لديك حساب؟ سجّل الدخول"}</button>{!configured&&<p className="warning">وضع المعاينة: اربط مفاتيح Supabase لتفعيل الحسابات وقاعدة البيانات.</p>}</form></>}
        {notice&&<div className="toast" onClick={()=>setNotice("")}>{notice}<button>×</button></div>}
        <footer className="footer">كو شات · تواصل، شارك، واستمتع <span>نسخة تأسيسية قابلة للتطوير</span></footer>
      </main>
    </div>
  </div>
}
function RoomCard({room,index,onClick}){return <button className="room-card" onClick={onClick}><div className={`room-cover cover-${index%3}`}><span>{["🎙️","☕","🌙"][index%3]}</span>{room.live&&<i>مباشر</i>}</div><div className="room-details"><b>{room.name}</b><small>{room.topic}</small><div className="room-meta"><span><Users size={14}/>{room.members} عضو</span><span>دخول الغرفة ←</span></div></div></button>}
createRoot(document.getElementById("root")).render(<App/>);
