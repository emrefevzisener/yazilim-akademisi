/* Giriş, iki adımlı kod ve ilk kurulum aynı sayfada */
{
navigator.serviceWorker?.register('/sw.js').catch(()=>{});
const f=document.getElementById('f');let csrf=null,hal='giris',jeton=null;
const al=async(u,g)=>{const r=await fetch('/api/uyelik/'+u,g?{method:'POST',headers:{'content-type':'application/json',...(csrf?{'x-csrf':csrf}:{})},body:JSON.stringify(g)}:{}),j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.mesaj||'Sunucuya ulaşılamadı. Yeniden dene.'),j);return j};
const sifreAlani=(ad,oto)=>`<label>${ad}<input id="sifre" type="password" autocomplete="${oto}" required maxlength="200"></label><label class="goz"><input type="checkbox" id="goz">Şifreyi göster</label>`;
const S={giris:()=>`<h1>Giriş yap</h1><label>E-posta<input id="eposta" type="email" autocomplete="username" required maxlength="254"></label>${sifreAlani('Şifre','current-password')}<p class="ht" role="alert"></p><button type="submit">Giriş yap</button>`,
 kod:()=>`<h1>Telefonundaki kod</h1><p>Doğrulama uygulamandaki 6 haneli kodu yaz.</p><label>Kod<input id="kod" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label><p class="ht" role="alert"></p><button type="submit">Doğrula</button>`,
 kur:()=>`<h1>Üyeliğini oluştur</h1><p>Bu sitede tek üyelik vardır ve bu bağlantı bir kez çalışır.</p><label>E-posta<input id="eposta" type="email" autocomplete="username" required maxlength="254"></label>${sifreAlani('Yeni şifre','new-password')}<p>En az 12 karakter. Dört beş kelimeyi yan yana yazman yeterli.</p><p class="ht" role="alert"></p><button type="submit">Üyeliği oluştur</button>`,
 bekle:()=>`<h1>Üyelik henüz açılmadı</h1><p>Kurulum bağlantısı sunucunun günlüğünde yazıyor. Render'da siteni aç, <b>Logs</b> sayfasındaki <b>/giris#kur</b> ile biten adresi kullan.</p>`};
const ciz=h=>{hal=h;f.innerHTML=S[h]();f.querySelector('input')?.focus()},hata=m=>{const e=f.querySelector('.ht');if(e)e.textContent=m};
f.addEventListener('change',e=>{if(e.target.id=='goz')f.querySelector('#sifre').type=e.target.checked?'text':'password'});
f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('button'),v=id=>f.querySelector('#'+id)?.value??'';if(!b||b.disabled)return;b.disabled=true;hata('');
 try{if(hal=='kod')await al('kod',{kod:v('kod')});else if(hal=='kur')await al('kur',{jeton,eposta:v('eposta'),sifre:v('sifre')});else{const r=await al('giris',{eposta:v('eposta'),sifre:v('sifre')});if(r.kod){csrf=(await al('durum')).csrf;ciz('kod');return}}
  location.replace('/')}
 catch(x){hata(x.message);b.disabled=false;if(hal=='kod'&&x.kod=='kilit')setTimeout(()=>ciz('giris'),2500)}});
(async()=>{const h=location.hash.match(/^#kur\.([\w-]{20,60})$/);if(h){jeton=h[1];history.replaceState(null,'','/giris')}
 try{const d=await al('durum');csrf=d.csrf;if(d.uye&&!jeton)return location.replace('/');ciz(jeton?'kur':d.bekliyor?'kod':d.kurulu?'giris':'bekle')}catch(x){f.innerHTML='<h1>Site uyanıyor</h1><p>Birkaç saniye içinde yeniden denenecek.</p>';setTimeout(()=>location.reload(),5000)}})();
}
