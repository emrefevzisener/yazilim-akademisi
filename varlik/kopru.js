/* Sayfa ile sunucu arasındaki köprü: oturum, canlı eşitleme, yapay zekâ ve Hesabım sayfası */
{
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]),uyku=ms=>new Promise(r=>setTimeout(r,ms)),bildir=m=>window.YAG?.bildir(m);
let csrf=null,D=null;
const sorun=(code,m)=>Object.assign(new Error(m||code),{code});
/* Oturum kapanmışsa cihazdaki ders ve videolar da silinir */
async function cik(){try{for(const k of Object.keys(localStorage))if(k.startsWith('ya:'))localStorage.removeItem(k);await Promise.all(['ozel','video'].map(b=>caches.delete(b)))}catch{}location.replace('/giris')}
let kp=null;const kimlik=()=>kp??=fetch('/api/uyelik/durum',{signal:AbortSignal.timeout(90000)}).then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{if(!d.uye)cik();csrf=d.csrf}).catch(()=>{kp=null;throw sorun('ag','İnternet bağlantısı yok.')});
kimlik().catch(()=>{});
async function iste(u,o={}){if(o.method)await kimlik();let r;try{r=await fetch(u,{...o,headers:{...(o.body?{'content-type':'application/json'}:{}),...(o.method?{'x-csrf':csrf}:{}),...o.headers}})}catch(e){throw sorun(o.signal?.aborted?'durdu':'ag','İnternet bağlantısı yok.')}
 if(r.status==401){cik();throw sorun('giris')}
 if(!r.ok){const j=await r.json().catch(()=>({}));throw Object.assign(sorun(j.kod||'sunucu',j.mesaj||'Sunucu yanıt vermedi.'),{bekle:+r.headers.get('retry-after')||0})}return r}
const al=async u=>(await iste(u)).json(),yolla=async(u,g,m='POST')=>(await iste(u,{method:m,body:JSON.stringify(g||{})})).json();

/* ---- kayıtlar: hepsi bir kez alınır, sonra yalnız değişenler gelir ---- */
const K={},abone=[];let sira=0,ilk=null;
const isle=(L,haber)=>{const d=new Set;for(const[k,id,v,s]of L){(K[k]??={})[id]=v;sira=Math.max(sira,s);d.add(k)}if(haber)for(const[k,f]of abone)if(d.has(k))f(goruntu(k))};
const goruntu=k=>({docs:Object.entries(K[k]||{}).map(([id,v])=>({id,data:()=>v})),metadata:{fromCache:false}});
const yukle=()=>ilk??=al('/api/kayit').then(L=>{isle(L);ac()}).catch(e=>{ilk=null;throw e});
/* İnternet yokken açıldıysa bağlantı gelene kadar arada bir yeniden dener */
let sr=null;const surekli=()=>sr??=(async()=>{for(;;)try{return await yukle()}catch(e){if(e.code=='giris')throw e;await new Promise(r=>{const z=setTimeout(r,document.hidden?60000:8000);addEventListener('online',()=>{clearTimeout(z);r()},{once:true})})}})();
/* Canlı bağlantı yalnız sayfa kullanılırken açıktır; ücretsiz sunucu boşuna uyanık kalmaz */
let akis=null,son=Date.now();
const yakala=()=>al('/api/kayit?sonra='+Math.max(0,sira-50)).then(L=>L.length&&isle(L,1)).catch(()=>{});
function ac(){if(akis||document.hidden||!ilk)return;akis=new EventSource('/api/kayit/akis');let k=false;akis.onopen=()=>{if(k)yakala();k=true};akis.onmessage=e=>isle([JSON.parse(e.data)],1);akis.onerror=()=>{if(akis?.readyState==2){akis=null;al('/api/durum').catch(()=>{})}}}
const kapat=()=>{akis?.close();akis=null},oynuyor=()=>[...document.querySelectorAll('video')].some(v=>!v.paused);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!oynuyor())kapat()}else if(!akis&&ilk){yakala();ac()}});
for(const t of['pointerdown','keydown','touchstart'])addEventListener(t,()=>{son=Date.now();if(!akis&&ilk&&!document.hidden){yakala();ac()}},{passive:true});
setInterval(()=>{if(akis&&Date.now()-son>6e5&&!oynuyor())kapat()},6e4);
const db={doc:p=>({set:async v=>{isle([await yolla('/api/kayit/'+p.split('/').map(encodeURIComponent).join('/'),v,'PUT')],1)}}),
 collection:k=>({get:async()=>{await yukle();return goruntu(k)},onSnapshot:(f,h)=>{yukle().catch(e=>h?.(e));surekli().then(()=>{abone.push([k,f]);f(goruntu(k))},()=>{})}})};

/* ---- yapay zekâ ---- */
let kim=null;const durumAl=()=>al('/api/durum').then(d=>{D=d;kim=d.yapay;return d});const hazir=durumAl().catch(()=>{});
let kuyruk=Promise.resolve();const siraya=f=>{const p=kuyruk.then(f,f);kuyruk=p.catch(()=>{});return p};
const dizi=g=>typeof g=='string'?[{role:'user',content:g}]:g,temiz=t=>t.replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trim();
async function sor(g,o={}){await hazir;if(!D)await durumAl();if(!kim)throw sorun('anahtar');
 for(let d=0;;d++){try{const r=await iste('/api/yapay',{method:'POST',body:JSON.stringify({ileti:dizi(g),json:!!o.json}),signal:o.signal}),y=r.body.getReader(),c=new TextDecoder;let t='';for(;;){const{done,value}=await y.read();if(done)break;t+=c.decode(value,{stream:true});o.onText?.({text:temiz(t),delta:''})}return temiz(t)}
  catch(e){if(o.signal?.aborted)throw sorun('durdu');if(d>=3||!['rate_limited','sunucu','ag'].includes(e.code)||e.bekle>120)throw e.code?e:sorun('sunucu');await uyku(Math.min(65,e.bekle||12*(d+1))*1000)}}}
const ayikla=t=>{const i=t.search(/[[{]/);if(i<0)throw sorun('eksik');const s=t[i]=='['?t.lastIndexOf(']'):t.lastIndexOf('}');try{return JSON.parse(t.slice(i,s+1))}catch{throw sorun('eksik')}};
const sample=(g,o={})=>siraya(async()=>({text:await sor(g,o),truncated:false}));
sample.json=(g,o={})=>siraya(async()=>{for(let i=0;;i++)try{return ayikla(await sor(g,{...o,json:1,onText:null}))}catch(e){if(e.code!='eksik'||i)throw e}});
window.claude={use:async n=>n=='db'?db:n=='sample'?sample:n=='downloads'?{save:async x=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([x.data],{type:'application/json'}));a.download=x.filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}:null};
window.YAH={anahtar:'Yapay zekâ henüz bağlı değil. Karnem > Hesabım sayfasından bak.',gecersiz:'Yapay zekâ anahtarı kabul edilmedi.',ag:'İnternet bağlantısı yok.',uzun:'Bu metin yapay zekâ için çok uzun. Kısaltıp yeniden dene.',rate_limited:'Yapay zekâ kullanım sınırı doldu. Biraz sonra yeniden dene.'};

/* ---- uygulama olarak yükleme ---- */
navigator.serviceWorker?.register('/sw.js').catch(()=>{});
let teklif=null;const uygulamada=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();teklif=e;kurCiz()});addEventListener('appinstalled',()=>{teklif=null;bildir('Uygulama yüklendi.');kurCiz()});
const tarif=()=>{const u=navigator.userAgent;return/iPhone|iPad/.test(u)?'Safari\'de <b>Paylaş</b> düğmesine, sonra <b>Ana Ekrana Ekle</b>\'ye bas.':/Android/.test(u)?'Siteyi Chrome\'da aç, sağ üstteki üç noktadan <b>Uygulamayı yükle</b> ya da <b>Ana ekrana ekle</b> de.':/Mac/.test(u)&&!/Chrome/.test(u)?'Safari\'de <b>Dosya</b> menüsünden <b>Dock\'a Ekle</b> de.':'Siteyi Chrome ya da Edge\'de aç, adres çubuğunun sağındaki <b>yükle</b> simgesine bas.'};
const kurGovde=()=>uygulamada()?'<p>Şu an uygulamanın içindesin. Güncellemeler kendiliğinden gelir.</p>':teklif?'<p>Kendi simgesi ve penceresiyle açılır, güncellemeler kendiliğinden gelir.</p><div><button data-y="kur">Uygulamayı yükle</button></div>':'<p>'+tarif()+'</p>';
function kurCiz(){for(const e of document.querySelectorAll('[data-kur]')){if(e.dataset.kur=='bugun')e.hidden=uygulamada()||!teklif;else e.innerHTML=kurGovde()}}

/* ---- internetsiz izlemek için cihaza indirilen videolar ---- */
const VB='video',yolu=id=>'/video/'+id+'.mp4',mb=b=>Math.max(1,Math.round(b/1048576))+' MB',iner={},varMi='caches'in window;
const inmis=async()=>{if(!varMi)return[];const c=await caches.open(VB);return Promise.all((await c.keys()).map(async k=>({id:new URL(k.url).pathname.slice(7,-4),b:+(await c.match(k)).headers.get('content-length')||0})))};
async function indir(id){if(iner[id]!=null)return;iner[id]=0;inCiz();try{const r=await iste(yolu(id)),n=+r.headers.get('content-length')||0,o=r.body.getReader(),p=[];let t=0;for(;;){const{done,value}=await o.read();if(done)break;p.push(value);t+=value.length;iner[id]=n?t/n:0;const c=document.querySelector('[data-in="'+id+'"]');if(c)c.style.width=Math.round(iner[id]*100)+'%'}
   if(!t||n&&t!=n)throw sorun('eksik','Video yarım indi. Yeniden dene.');await al('/api/ders/'+id);await(await caches.open(VB)).put(yolu(id),new Response(new Blob(p,{type:'video/mp4'}),{headers:{'Content-Type':'video/mp4','Content-Length':String(t)}}));navigator.storage?.persist?.().catch(()=>{});return true}
  catch(e){bildir(e?.name=='QuotaExceededError'?'Cihazda yer yok.':e?.message||'Video indirilemedi.')}finally{delete iner[id];inCiz()}}
let ders=null;async function inCiz(){const k=document.getElementById('cvr');if(k&&ders){const L=await inmis(),v=L.find(x=>x.id==ders);k.innerHTML=!varMi?'':iner[ders]!=null?'<span style="flex:1"><b>İniyor</b><span class="cub" style="display:block;margin-top:6px"><i data-in="'+esc(ders)+'" style="width:'+Math.round(iner[ders]*100)+'%"></i></span></span>':v?'<span style="flex:1">Bu ders cihazında, internetsiz açılır.</span><button class="ik kc" data-y="videoSil" data-id="'+esc(ders)+'">Sil</button>':'<button class="ik" data-y="videoIndir" data-id="'+esc(ders)+'">İnternetsiz izlemek için indir</button>'}
 const h=document.getElementById('inl');if(h){const L=await inmis();h.innerHTML=!varMi?'<p>Bu tarayıcı videoları saklayamıyor.</p>':'<p>'+(L.length?L.length+' ders cihazında, '+mb(L.reduce((t,x)=>t+x.b,0))+'.':'Henüz ders indirmedin.')+(Object.keys(iner).length?' Şu an iniyor: '+esc(window.YAG.dersAd(Object.keys(iner)[0])):'')+'</p><div class="sat"><button data-y="sonrakiler" '+(Object.keys(iner).length?'disabled':'')+'>Sıradaki 5 dersi indir</button>'+(L.length?'<button class="ik" data-y="videolarSil">İndirilenleri sil</button>':'')+'</div>'}}

/* ---- Hesabım ---- */
const zaman=t=>new Date(t).toLocaleString('tr-TR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}),cihaz=u=>(/Android/.test(u)?'Android telefon':/iPhone|iPad/.test(u)?'iPhone ya da iPad':/Windows/.test(u)?'Windows bilgisayar':/Mac/.test(u)?'Mac':/Linux/.test(u)?'Linux':'Cihaz')+(/Edg\//.test(u)?', Edge':/SamsungBrowser/.test(u)?', Samsung':/Chrome\//.test(u)?', Chrome':/Firefox/.test(u)?', Firefox':/Safari/.test(u)?', Safari':'');
const OLAY={giris:'Giriş yapıldı',yanlis_giris:'Yanlış şifre denendi',yanlis_kod:'Yanlış kod denendi',sifre:'Şifre değişti',kurulum:'Üyelik oluşturuldu'},sf=(id,ad,oto='current-password')=>`<label class="iz" style="gap:6px"><b>${ad}</b><input id="${id}" type="password" autocomplete="${oto}" maxlength="200"></label>`;
async function ciz(){const k=document.getElementById('hsp');if(!k)return;let h,d;try{[h,d]=await Promise.all([al('/api/uyelik/hesap'),durumAl()])}catch(e){k.innerHTML=`<p>${esc(e.message)}</p>`;return}const v=d.drive;
 k.innerHTML=`<section class="iz"><h2>Üyeliğin</h2><p>${esc(h.eposta)}</p><div class="sat"><button class="ik" data-y="cikis">Çıkış yap</button></div></section>
 <section class="iz"><h2>Uygulama</h2><div class="iz" data-kur="hesap">${kurGovde()}</div></section>
 <section class="iz"><h2>İnternetsiz dersler</h2><div class="iz" id="inl"></div></section>
 <section class="iz"><h2>İki adımlı giriş</h2>${h.iki?`<p>Açık. Girişte şifrenden sonra telefonundaki kod da istenir.</p><details><summary>Kapat</summary><div class="iz">${sf('s-kapat','Şifren')}<div><button class="ik" data-y="ikiKapat">İki adımlı girişi kapat</button></div></div></details>`:`<p>Kapalı. Açarsan şifren çalınsa bile telefonundaki kod olmadan girilemez.</p><div id="iki" class="iz">${sf('s-iki','Şifren')}<div><button data-y="ikiBaslat">İki adımlı girişi aç</button></div></div>`}</section>
 <section class="iz"><h2>Videolar</h2><p>${v.bagli?v.video?`Google Drive bağlı, klasörde ${+v.video} ders videosu var.`:'Google Drive bağlı, klasörde henüz ders görünmüyor.':'Google Drive henüz bağlı değil.'}</p>${v.hata?`<p class="uy">${esc(v.hata)}</p>`:''}${v.eposta?`<p class="sl">Drive klasörünü Görüntüleyen olarak paylaşacağın adres:<br><b style="overflow-wrap:anywhere">${esc(v.eposta)}</b></p>`:''}${v.bagli?`<div class="sat"><button class="ik" data-y="tara">Yeni video var mı, bak</button></div>`:''}</section>
 <section class="iz"><h2>Yapay zekâ</h2><p>${d.yapay?'Bağlı: '+(d.yapay=='groq'?'Groq, ücretsiz ve günlük sınırlı':'Claude'):'Bağlı değil. Mentor ve yeni sorular için sunucuya bir anahtar eklenmeli.'}</p></section>
 <section class="iz"><h2>Açık oturumlar</h2><div class="isler">${h.oturumlar.map(o=>`<div><span><b>${esc(cihaz(o.cihaz))}</b><br><small>${o.bu?'Bu cihaz':'Son görülme '+zaman(o.goruldu)}, ${esc(o.ip)}</small></span>${o.bu?'':`<button class="ik kc" data-y="kapat" data-id="${esc(o.id)}">Çıkar</button>`}</div>`).join('')}</div>${h.oturumlar.length>1?'<div><button class="ik" data-y="kapat" data-id="digerleri">Öbür cihazların hepsinden çık</button></div>':''}</section>
 <section class="iz"><h2>Şifreni değiştir</h2>${sf('s-eski','Şimdiki şifren')}${sf('s-yeni','Yeni şifre, en az 12 karakter','new-password')}<div><button class="ik" data-y="sifre">Şifreyi değiştir</button></div></section>
 <section class="iz"><h2>Son girişler</h2><div class="isler">${h.olaylar.map(o=>`<div><span><b>${esc(OLAY[o.tur]||o.tur)}</b><br><small>${zaman(o.zaman)}, ${esc(o.ip)}</small></span></div>`).join('')}</div></section>`;inCiz()}
const deger=id=>document.getElementById(id)?.value||'';
const Y={async kur(){const t=teklif;if(!t)return;t.prompt();if((await t.userChoice).outcome=='accepted')teklif=null;kurCiz()},
 async videoIndir(e){if(await indir(e.dataset.id))bildir('İndi. Bu ders artık internetsiz de açılır.')},async videoSil(e){await(await caches.open(VB)).delete(yolu(e.dataset.id));inCiz()},
 async videolarSil(){await caches.delete(VB);bildir('İndirilen videolar silindi.');inCiz()},
 async sonrakiler(){const L=new Set((await inmis()).map(x=>x.id)),s=window.YAG.siradakiler().filter(id=>!L.has(id)).slice(0,5);if(!s.length)return bildir('Sıradaki videoların hepsi cihazında.');let n=0;for(const id of s)if(await indir(id))n++;else break;bildir(n+' ders indi.')},
 async cikis(){await yolla('/api/uyelik/cikis');await cik()},
 async kapat(e){await yolla('/api/uyelik/oturum-kapat',{id:e.dataset.id});bildir('Oturum kapatıldı.');ciz()},
 async tara(){const v=await yolla('/api/tara');bildir(v.hata||v.video+' ders videosu hazır.');if(!v.hata)setTimeout(()=>location.reload(),900)},
 async sifre(){await yolla('/api/uyelik/sifre',{sifre:deger('s-eski'),yeni:deger('s-yeni')});bildir('Şifren değişti, öbür cihazlardan çıkıldı.');ciz()},
 async ikiBaslat(){const r=await yolla('/api/uyelik/iki-baslat',{sifre:deger('s-iki')});document.getElementById('iki').innerHTML=`<p>Google Authenticator gibi bir doğrulama uygulamasıyla bu kareyi okut. Telefondaysan anahtarı uygulamaya elle yaz.</p><img src="${r.qr}" width="220" height="220" alt="Doğrulama uygulaması için kare kod" style="background:#fff;border-radius:12px"><p style="overflow-wrap:anywhere"><code>${esc(r.gizli)}</code></p><label class="iz" style="gap:6px"><b>Uygulamadaki 6 haneli kod</b><input id="s-kod" inputmode="numeric" maxlength="7" autocomplete="one-time-code"></label><div><button data-y="ikiAc">Doğrula ve aç</button></div>`},
 async ikiAc(){await yolla('/api/uyelik/iki-ac',{kod:deger('s-kod')});bildir('İki adımlı giriş açıldı.');ciz()},
 async ikiKapat(){await yolla('/api/uyelik/iki-kapat',{sifre:deger('s-kapat')});bildir('İki adımlı giriş kapandı.');ciz()}};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-y]');if(!b||b.disabled||!Y[b.dataset.y])return;b.disabled=true;try{await Y[b.dataset.y](b)}catch(x){bildir(x.message)}b.disabled=false});
window.YAS={al,kurCiz,inCiz(id){ders=id;inCiz()},kisa:()=>kim!='claude',sayfa:()=>'<div class="w iz2" style="--h:#00707c;--y:#fff"><h1>Hesabım</h1><div class="iz2" id="hsp" style="padding:0"><p class="sl">Yükleniyor.</p></div></div>',sonra:ciz};
}
