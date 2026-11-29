import {collections,dailyIndex,dailyMessage,localDay} from './daily-content.js?v=17';
const $=s=>document.querySelector(s), app=$('#app'), cfg=window.EVEN_WHEN||{}, live=!!(/^https:\/\/[^/]+\.supabase\.co\/?$/.test(cfg.supabaseUrl||'')&&cfg.supabaseAnonKey);
const adminArea=document.body.dataset.area==='admin', assetRoot=adminArea?'../':'';
const cleanText=s=>String(s??'').replace(/\s*\u2014\s*/g,', ');
const esc=s=>cleanText(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let session=null, profile={}, entries=[], letters=[], chat=[], mood='', mode='Just listen', page='welcome', previewPhoto=null, expiryTimer=null, nelaPending=false, nelaDraft='', sharedNotes=[];
const nav=[['home','⌂','Home'],['first-letter','♡','A letter from Nest'],['check','♡','Tell me about your day'],['letters','✉','Letters for you'],['nela','✦','Talk to Nela'],['open','❀','Open when…'],['memories','▧','Our little memories'],['journal','✎','Dear diary'],['joys','☼','Little joys'],['journey','↗','Your journey'],['settings','⚙','Make it yours'],['creator','✎','Creator studio']];
const builtLetters=[
 ['For an ordinary day','Even the quietest moments of your life are worth remembering. I hope you find a little joy in the ordinary today.'],
 ['For a difficult day','You do not have to have everything figured out today. Take a breath, drink some water, and give yourself permission to rest.'],
 ['A little appreciation','I hope you notice the quiet effort you put into everything you do. You deserve kindness, especially from yourself.'],
 ['Just because','There does not have to be a special occasion to remind someone that they matter. I hope these flowers brighten your day.'],
 ['Before you sleep','May tonight be gentle with your thoughts. Whatever remains unfinished can wait until tomorrow.'],
 ['For your future self','I hope you become someone you feel at peace with, at your own pace.']];
const openLetters=[['You need a hug','Imagine a warm hug and take one slow breath. You deserve tenderness, even when words feel difficult.'],['You miss me','Distance can feel heavy. I hope we can share a real conversation when we are both able.'],['You feel lonely','You deserve meaningful connection. If you feel up to it, reach out to someone you trust.'],['Your thoughts get too loud','Try naming one thing you know for sure and one small thing you can do now. You do not need to solve it all.'],['You doubt yourself','One difficult moment does not define you. Remember something you have learned, even if it feels small.'],['You are proud of yourself','Pause and enjoy this little victory. Your effort is worth celebrating.']];
const toast=t=>{const el=$('#toast');el.textContent=cleanText(t);el.style.display='block';setTimeout(()=>el.style.display='none',3500)};
function modal(title,body){const d=document.createElement('div');d.className='dialog';d.innerHTML='<div class="card"><div class="eyebrow">A little note</div><h2>'+esc(title)+'</h2>'+body+'<button class="secondary" id="close-modal">Close gently</button></div>';document.body.append(d);d.querySelector('#close-modal').onclick=()=>d.remove()}
async function api(path,method='GET',body,extra={}){
 const r=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+path,{method,headers:{apikey:cfg.supabaseAnonKey,...(session?.access_token?{Authorization:'Bearer '+session.access_token}:{}),'Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)});
 const raw=await r.text();let data=null;
 if(raw.trim()){try{data=JSON.parse(raw)}catch{if(r.ok){const err=Error('The server returned an unexpected response.');err.status=r.status;throw err}}}
 if(!r.ok){const err=Error('The connection needs a little attention (HTTP '+r.status+').');err.status=r.status;err.code=typeof data?.code==='string'?data.code:'';throw err}
 // PostgREST INSERT may return 201 with an empty body; DELETE may return 204.
 return data;
}
async function load(){if(!live||!session)return;[entries,letters]=await Promise.all([api('/rest/v1/entries?select=*&order=created_at.desc'),api('/rest/v1/letters?select=*&order=created_at.desc')]);const p=await api('/rest/v1/profiles?select=*&id=eq.'+session.user.id);profile=p[0]||{};if(!profile.role)throw Error('Private invitation required')}
function clearSession(){clearTimeout(expiryTimer);session=null;profile={};entries=[];letters=[];chat=[];sharedNotes=[];nelaPending=false;nelaDraft='';firstNoteSeenInSession=false;previewPhoto=null;mood='';document.querySelectorAll('.dialog').forEach(d=>d.remove())}
function authenticated(){return live&&!!session?.access_token&&['recipient','creator'].includes(profile.role)&&Date.now()<session.deadline}
function go(p){if(location.hash==='#'+p)render();else location.hash=p}
function welcome(){app.innerHTML='<main class="welcome"><div class="welcome-copy"><div class="badge">✿ &nbsp; A LITTLE PIECE OF ME</div><h1>Hey, you.<br>I brought you <em>flowers.</em></h1><p>If I could be there, I’d give you these myself. Until then, here is a little corner of the world made especially for you.</p><p class="muted">Come as you are. The beautiful days, the messy days, and everything in between.</p><button id="enter">Step inside my little gift ♡</button><p><small>With love, Nest.</small></p></div><div class="stage"><button class="flower-gift" type="button" aria-label="Accept a bouquet of flowers"><img class="giving-character" src="'+assetRoot+'assets/nest-giving-flowers.png" alt="Nest holding a bouquet with both hands"></button><span class="gift-shimmer" aria-hidden="true">✦</span></div>'+Array.from({length:12},(_,i)=>'<span class="petal" style="left:'+i*8+'%;animation-delay:-'+i*.62+'s">❀</span>').join('')+'</main>';$('#enter').onclick=()=>go(authenticated()&&profile.role==='recipient'?'home':'login');const gift=()=>{toast('These flowers are for you. I hope they make you smile. ♡');const sprite=$('.giving-character');if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)sprite.animate([{transform:'translateY(0) scale(1)'},{transform:'translateY(-8px) scale(1.07)'},{transform:'translateY(0) scale(1)'}],{duration:900,easing:'ease-in-out'})};$('.flower-gift').onclick=gift}
const card=(title,desc,link,icon='♡')=>'<div class="card"><div class="icon">'+icon+'</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p><button class="secondary" data-go="'+link+'">Take a little look →</button></div>';
const counters=new Map();
function encouragement(item){const key=(session?.user?.id||'local')+':'+localDay()+':'+item.theme;let count=counters.get(key);if(count===undefined){try{count=Number(localStorage.getItem('even-when:enc:'+key))||0}catch{count=0}}const idx=(dailyIndex()+count)%365;counters.set(key,(count+1)%365);try{localStorage.setItem('even-when:enc:'+key,String((count+1)%365))}catch{}return dailyMessage(item,idx)}
function showEncouragement(item){const content=encouragement(item);modal(content.title,'<p>'+esc(content.body)+'</p><p class="muted">A little encouragement ♡</p><button type="button" class="secondary" id="next-encouragement">Another little thought ♡</button> ');$('#next-encouragement').onclick=()=>{document.querySelectorAll('.dialog').forEach(d=>d.remove());showEncouragement(item)}}
const sectionNames={home:'Home',check:'Tell Me About Your Day',journal:'Dear Diary',memories:'Our Little Memories',journey:'Your Journey','first-letter':'A Letter from Nest',settings:'Make It Yours'};
function sectionEncouragement(){const item=collections.sections.find(x=>x.name===sectionNames[page]);return item&&profile.role==='recipient'?'<div class="card encouragement-strip"><span>♡ A little encouragement for you</span><button type="button" class="secondary" id="section-encouragement">Read a little thought</button></div>':''}
async function setSharing(item,share){if(!confirm(share?'Send this photo, story and mood to Nest? They will be visible in the Creator Studio. You can stop sharing later.':'Stop sharing this moment with Nest? Previously viewed copies cannot be recalled.'))return;try{const ok=await api('/rest/v1/rpc/set_moment_sharing','POST',{entry_id:item.id,share_with_creator:share});if(ok!==true)throw Error('Sharing failed');item.shared=share;document.querySelectorAll('.dialog').forEach(d=>d.remove());toast(share?'Your moment was sent to Nest.':'Your moment is private again.');render()}catch{toast('Sharing is unavailable. Please ask Nest to install the sharing update.')}}
function shareControl(item){return '<button type="button" class="secondary" data-share-moment="'+esc(item.id)+'">'+(item.shared?'Stop sharing':'Send to Nest ♡')+'</button>'}
function bindSharing(){document.querySelectorAll('[data-share-moment]').forEach(b=>b.onclick=()=>{const item=entries.find(x=>x.id===b.dataset.shareMoment&&x.user_id===session.user.id);if(item)setSharing(item,!item.shared)})}
async function sendNote(kind,body){if(!body.trim()||!confirm('Send this selected text to Nest? Only this message will be shared, not your other private entries or chat.'))return;try{await api('/rest/v1/shared_notes','POST',{user_id:session.user.id,kind,body:body.slice(0,4000)},{Prefer:'return=minimal'});toast('Your note was sent to Nest. ♡')}catch{toast('Could not send your note. Please ask Nest to install the sharing update.')}}
const heading=(t,d)=>'<div class="eyebrow">Even when • made with care</div><h1>'+esc(t)+'</h1><p class="muted">'+esc(d)+'</p>';
function shell(body){app.innerHTML='<div class="layout"><button type="button" id="sidebar-backdrop" class="sidebar-backdrop" aria-label="Close navigation" hidden></button><aside class="sidebar" id="sidebar"><div class="sidebar-heading"><div class="brand">Even When ♡</div><button type="button" id="sidebar-close" class="sidebar-close ghost" aria-label="Close menu" title="Close menu">×</button></div><small>A little closer, always.</small><nav class="nav">'+nav.filter(n=>profile.role==='creator'?['creator','settings'].includes(n[0]):n[0]!=='creator').map(([p,i,n])=>'<a href="#'+p+'" class="'+(page===p?'active':'')+'">'+i+' &nbsp; '+n+'</a>').join('')+'</nav><p><small>'+(profile.role==='creator'?'Creator account · Nest':'Recipient account · A private space')+'</small></p></aside><main class="main"><div class="top"><button type="button" class="menu-toggle ghost" id="menu" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false">☰</button><span class="eyebrow">A LITTLE CORNER OF YOUR WORLD</span><img class="avatar" src="'+assetRoot+'assets/nest.png" alt="Nest"></div>'+body+sectionEncouragement()+'</main><nav class="bottom">'+(profile.role==='creator'?'<a href="#creator">✎ Creator Studio</a><a href="#settings">⚙ Settings</a>':'<a href="#home">⌂ Home</a><a href="#check">♡ Check-in</a><a href="#letters">✉ Letters</a><a href="#nela">✦ Nela</a>')+'</nav></div>';const sidebar=$('#sidebar'),menu=$('#menu'),backdrop=$('#sidebar-backdrop'),close=$('#sidebar-close');
 function closeMenu(returnFocus=false){sidebar.classList.remove('open');backdrop.hidden=true;menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open menu');if(returnFocus)menu.focus()}
 menu.onclick=()=>{if(sidebar.classList.contains('open')){closeMenu(true);return}sidebar.classList.add('open');backdrop.hidden=false;menu.setAttribute('aria-expanded','true');menu.setAttribute('aria-label','Close menu');close.focus()};
 close.onclick=()=>closeMenu(true);backdrop.onclick=()=>closeMenu(true);
 sidebar.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>closeMenu()));
 sidebar.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();closeMenu(true)}};
 document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));const se=$('#section-encouragement');if(se)se.onclick=()=>showEncouragement(collections.sections.find(x=>x.name===sectionNames[page]))}
const firstNote=[
 'One of my biggest fears is that someday, when life gets a little too heavy, you might find yourself facing everything alone, and I won’t be able to be there beside you.',
 'So, I spent the past few days creating this little space especially for you.',
 'Every little detail, every flower, every letter, and every word was put here with you in mind.',
 'I know this could never replace having someone beside you, but I hope it brings you a little comfort on the days when you need it most.',
 'Tell me about your day, collect your little memories, open a letter, or talk to Nela whenever you feel like it.',
 'I hope that, even when I cannot be there, life will still surround you with kindness, warmth, and people who genuinely care about you.',
 'You deserve to feel heard, understood, and appreciated.',
 'Welcome to Even When. A little something I made, simply because you matter to me.'
];
let firstNoteSeenInSession=false;
function firstNoteKey(){return 'even-when:first-letter:'+session?.user?.id}
function firstNoteSeen(){if(firstNoteSeenInSession||profile.first_letter_seen_at)return true;try{return localStorage.getItem(firstNoteKey())==='1'}catch{return false}}
async function acknowledgeFirstNote(){
 firstNoteSeenInSession=true;try{localStorage.setItem(firstNoteKey(),'1')}catch{}
 if(Object.prototype.hasOwnProperty.call(profile,'first_letter_seen_at')){try{const result=await api('/rest/v1/rpc/acknowledge_first_letter','POST',{});if(result===true)profile.first_letter_seen_at=new Date().toISOString()}catch{toast('Your letter is saved on this device.')}} 
}
function firstLetter(){
 const isFirst=!firstNoteSeen();
 shell('<section class="first-letter-page"><div class="first-letter-stage"><div class="first-envelope" aria-hidden="true"><div class="first-envelope-flap"></div><span>♡</span></div><img class="first-giving-character" src="'+assetRoot+'assets/nest-giving-flowers.png" alt="Nest holding flowers for The Painite"></div><article class="card first-letter-card"><div class="eyebrow">A LITTLE PIECE OF ME</div><h1>Dear The Painite,</h1><div id="first-letter-message" class="first-letter-message">'+firstNote.map((t,i)=>'<p class="'+(i===firstNote.length-1?'first-note-final':'')+'" data-first-paragraph="'+i+'">'+esc(t)+'</p>').join('')+'</div><p class="first-signature">With love,<br><strong>Nest. ♡</strong></p><div class="first-letter-actions"><button id="first-letter-continue">Let’s Make Some Little Memories ♡</button><button type="button" class="ghost" id="first-letter-skip" hidden>Show full letter</button></div></article></section>');
 const current=$('#first-letter-message'),paragraphs=[...current.querySelectorAll('[data-first-paragraph]')],skip=$('#first-letter-skip');
 let timer=null;
 function showAll(){clearInterval(timer);paragraphs.forEach((p,i)=>p.textContent=firstNote[i]);skip.hidden=true}
 if(isFirst&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  paragraphs.forEach((p,i)=>{p.setAttribute('aria-label',firstNote[i]);p.textContent=''});
  skip.hidden=false;let line=0,pos=0;
  timer=setInterval(()=>{if(!current.isConnected){clearInterval(timer);return}pos+=3;paragraphs[line].textContent=firstNote[line].slice(0,pos);if(pos>=firstNote[line].length){line++;pos=0;if(line>=firstNote.length)showAll()}},24);
 }
 skip.onclick=showAll;
 $('#first-letter-continue').onclick=async e=>{showAll();e.currentTarget.disabled=true;await acknowledgeFirstNote();go('home')};
}
function greetingAt(now=new Date()){
 const h=now.getHours();return h>=5&&h<12?['A LITTLE SUNSHINE','Good morning, sleepyhead.','A fresh little day is beginning. I hope you find something lovely to smile about this morning.']:h>=12&&h<17?['A LITTLE AFTERNOON PAUSE','Good afternoon, lovely.','How is your day going? Take a little pause, enjoy something refreshing, and be kind to yourself.']:h>=17&&h<21?['A LITTLE EVENING WARMTH','Good evening, lovely.','The day is slowing down. I hope you find a peaceful moment to unwind and appreciate what you managed today.']:['A LITTLE MOONLIGHT','Good night, dear.','It is time to let the world slow down. Whatever today brought, you deserve a gentle moment of rest.'];
}
function refreshGreeting(now=new Date()){
 const g=greetingAt(now);for(const [id,value] of [['#home-eyebrow',g[0]],['#home-greeting',g[1]],['#home-message',g[2]]]){const el=$(id);if(el)el.textContent=value}
 const clock=$('#home-clock');if(clock)clock.textContent=new Intl.DateTimeFormat('en',{weekday:'long',hour:'numeric',minute:'2-digit'}).format(now)+' · Your local time';
}
function home(){shell('<div class="hero"><div class="copy"><span class="eyebrow" id="home-eyebrow"></span><h2 id="home-greeting"></h2><p id="home-message"></p><small class="home-clock" id="home-clock"></small><button data-go="check">Tell me about your day ♡</button></div><img src="'+assetRoot+'assets/bouquet.png" alt="Flowers"></div><div class="section"><h2>Little things waiting for you</h2><div class="grid">'+card('A letter for you','A little joy tucked inside an envelope.','letters','✉')+card('Meet Nela','A gentle AI companion for your thoughts.','nela','✦')+card('Your little moments','Look back at your daily photo gallery.','memories','❀')+card('A quiet moment','Take a breath. You deserve a little pause.','joys','☼')+'</div></div>');refreshGreeting()}
function entryId(){
 if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
function statusLabel(err){return err?.status?' (HTTP '+err.status+(err.code&&/^[A-Za-z0-9_]{1,60}$/.test(err.code)?' · '+err.code:'')+')':''}
async function addEntry(kind,text,photo,mood,shared){
 if(!text.trim())throw Error('Please write a little something first.');
 const e={id:entryId(),kind,text,mood,shared,created_at:new Date().toISOString(),photo_path:null};
 if(live){
  e.user_id=session.user.id;
  if(photo){
   e.photo_path=e.user_id+'/'+e.id+'.jpg';
   try{const r=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1/object/moments/'+e.photo_path.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'image/jpeg'},body:photo});if(!r.ok){const err=Error('Upload failed');err.status=r.status;throw err}}
   catch(err){throw Error('Your photo could not be uploaded'+statusLabel(err)+'. Please check your connection and try again.')}
  }
  try{await api('/rest/v1/entries','POST',e,{Prefer:'return=minimal'})}
  catch(err){
   // A save response may have been interrupted after the insert committed. Check by ID before reporting failure.
   try{const saved=await api('/rest/v1/entries?select=id&id=eq.'+e.id);if(!Array.isArray(saved)||!saved.some(x=>x.id===e.id))throw Error('Not saved')}
   catch{throw Error('Your story could not be confirmed as saved'+statusLabel(err)+'. Please check Our Little Memories before trying again.')}
  }
 }else if(photo)e.preview=URL.createObjectURL(photo);
 entries.unshift(e);return e;
}
const moodChoices=[['Happy','😊'],['Peaceful','😌'],['Excited','🤩'],['Tired','😴'],['Overwhelmed','😵‍💫'],['Lonely','🥺'],['Confused','😕'],['A little of everything','🌈']];
function check(){
 mood='';previewPhoto=null;
 let photoUrl=null, processing=false, selection=0;
 shell(heading('Tell me about your day','The big things, the tiny things, and everything in between.')+
 '<form id="check-form" class="card"><label>How is your heart today?</label><div class="moods" style="margin-top:12px">'+moodChoices.map(([x,emoji])=>'<button type="button" data-mood="'+esc(x)+'" aria-pressed="false"><span aria-hidden="true">'+emoji+'</span> '+esc(x)+'</button>').join('')+'</div>'+
 '<div id="mood-encouragement" class="mood-encouragement" hidden><p id="mood-note"></p><button type="button" id="mood-next" class="secondary">Another little thought ♡</button></div><div class="field"><label>A little picture of your day <span class="required-mark">*</span></label><div class="photo-options"><button type="button" id="take-photo" class="secondary">📸 Take a photo</button><button type="button" id="choose-photo" class="secondary">🖼️ Choose from gallery</button></div>'+
 '<input id="camera" type="file" accept="image/*" capture="environment" hidden><input id="photo" type="file" accept="image/*" hidden><div id="photo-status" class="muted" role="status">No photo selected yet.</div><img id="preview" class="preview" hidden alt="Your selected photo"><button type="button" id="remove-photo" class="ghost" hidden>Remove photo</button><small>A sunset, a cup of tea, or any little moment you feel comfortable sharing. No face or location needed. Your photo and story stay private unless you choose to send them to Nest.</small></div>'+
 '<div class="field"><label for="story">Tell me a little story <span class="required-mark">*</span></label><textarea id="story" required maxlength="4000" placeholder="Today, I…"></textarea></div><p class="muted">A photo and a little story are required to unlock your special letter. You can still visit Nela or the comfort letters whenever you need them.</p><p class="login-error" id="check-error" role="alert" hidden></p><div class="row"><button id="check-submit" type="submit">Keep my little moment ♡</button><button id="check-share" type="submit" class="secondary">Send to Nest &amp; unlock ♡</button></div><small>Send to Nest shares this photo, mood and story with Nest. Keeping it private also unlocks your letter.</small></form>');
 const form=$('#check-form'),camera=$('#camera'),gallery=$('#photo'),preview=$('#preview'),status=$('#photo-status'),remove=$('#remove-photo'),submit=$('#check-submit'),error=$('#check-error');
 const showError=t=>{error.textContent=t;error.hidden=!t};
 const moodNote=()=>{const item=collections.moods.find(x=>x.name===mood);if(item){$('#mood-encouragement').hidden=false;$('#mood-note').textContent=encouragement(item).body}};
 $('#mood-next').onclick=moodNote;
 document.querySelectorAll('[data-mood]').forEach(b=>b.onclick=()=>{mood=b.dataset.mood;moodNote();document.querySelectorAll('[data-mood]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))})});
 $('#take-photo').onclick=()=>{camera.value='';camera.click()};
 $('#choose-photo').onclick=()=>{gallery.value='';gallery.click()};
 function resetPhoto(){selection++;processing=false;previewPhoto=null;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;preview.removeAttribute('src');preview.hidden=true;remove.hidden=true;camera.value='';gallery.value='';status.textContent='No photo selected yet.';submit.disabled=false}
 remove.onclick=()=>{resetPhoto();showError('')};
 async function selectPhoto(e){
  const f=e.target.files?.[0];if(!f)return;
  const current=++selection;processing=true;previewPhoto=null;submit.disabled=true;showError('');status.textContent='Preparing your little snapshot…';if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;preview.hidden=true;remove.hidden=true;
  try{
   let im, sourceUrl;
   try{im=await createImageBitmap(f)}catch{sourceUrl=URL.createObjectURL(f);try{im=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=sourceUrl})}finally{URL.revokeObjectURL(sourceUrl)}}
   const scale=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close?.();
   const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!blob||!blob.size||blob.size>3000000)throw Error('Invalid image');
   if(current!==selection||!form.isConnected)return;previewPhoto=blob;photoUrl=URL.createObjectURL(blob);preview.src=photoUrl;preview.hidden=false;remove.hidden=false;status.textContent='Your little snapshot is ready! ♡';
  }catch{if(current===selection&&form.isConnected){resetPhoto();showError('That picture could not be opened. Please try a JPG, PNG, or another supported photo.')}}finally{if(current===selection&&form.isConnected){processing=false;submit.disabled=false}}
 }
 camera.onchange=selectPhoto;gallery.onchange=selectPhoto;
 form.onsubmit=async e=>{
  e.preventDefault();showError('');const story=$('#story').value.trim();
  if(processing||submit.disabled)return;
  if(!previewPhoto){showError('Please take or choose a photo to unlock your special letter.');return}
  if(!story){showError('Please tell me a little about your day.');return}
  submit.disabled=true;$('#take-photo').disabled=true;$('#choose-photo').disabled=true;remove.disabled=true;
  const share=e.submitter?.id==='check-share';if(share&&!confirm('Send your photo, story and mood to Nest? Your letter can also be unlocked privately.')){submit.disabled=false;$('#take-photo').disabled=false;$('#choose-photo').disabled=false;remove.disabled=false;return}$('#check-share').disabled=true;try{await addEntry('check',story,previewPhoto,mood,share);if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null}if(live){try{letters=await api('/rest/v1/letters?select=*&order=created_at.desc')}catch{toast('Your moment is saved. Please reopen Letters for you to try loading your letter.');go('memories');return}}toast('A special letter is waiting for you!');go('letters')}
  catch(err){showError(err.message);submit.disabled=false;$('#check-share').disabled=false;$('#take-photo').disabled=false;$('#choose-photo').disabled=false;remove.disabled=false}
 };
}
async function letterPage(open=false){if(open)return dailyPage('open');if(live&&entries.some(e=>e.kind==='check'&&e.photo_path)&&!letters.length){try{const result=await api('/rest/v1/letters?select=*&order=created_at.desc');if(page!=='letters')return;letters=result||[]}catch{toast('Your moment is saved, but letters could not be loaded. Please try again.')}}const unlocked=profile.role==='creator'||entries.some(e=>e.kind==='check'&&e.text&&(e.photo_path||e.preview));const list=open?openLetters:live?(unlocked?letters.map(l=>[l.title,l.body,l.id]):[['A special letter','']]):[...builtLetters,...letters.map(l=>[l.title,l.body])];shell(heading(open?'Open when…':'Letters for you',open?'A few gentle words for the moments you need them.':'A little bit of warmth, folded into an envelope.')+(!open&&!unlocked?'<div class="notice">A special letter is waiting. Share a picture and story if you feel comfortable. <button data-go="check">Share a little moment</button></div>':'')+'<div class="grid">'+list.map(([t,d],i)=>'<article class="card letter"><div class="seal">'+(open||unlocked?'✉':'♡')+'</div><h3>'+esc(t)+'</h3><p>'+ (open||unlocked?'A little note, just for you.':'An unopened letter waiting patiently.')+'</p><button class="secondary" data-letter="'+i+'" '+(!open&&!unlocked?'disabled':'')+'>'+(open||unlocked?'Open gently':'Still tucked away')+'</button></article>').join('')+'</div>'+(unlocked?'<h2>Little encouragement letters</h2><div class="grid">'+collections.letters.map((item,i)=>'<article class="card letter"><div class="icon">'+item.icon+'</div><h3>'+esc(item.name)+'</h3><p>365 prepared messages, one little thought at a time.</p><button class="secondary" data-enc-letter="'+i+'">Open gently ♡</button></article>').join('')+'</div>':''));document.querySelectorAll('[data-enc-letter]').forEach(b=>b.onclick=()=>showEncouragement(collections.letters[Number(b.dataset.encLetter)]));document.querySelectorAll('[data-letter]').forEach(b=>b.onclick=()=>{const [t,d]=list[Number(b.dataset.letter)];modal(t,'<p>'+esc(d).replaceAll('\n','<br>')+'</p><p class="muted">With care ♡</p>')})}
const nelaModes=[['Just listen','💗'],['Give me advice','💡'],['Make me smile','🌷'],['Help me reflect','🌙'],['Career thoughts','🌱']];
function nelaError(err){
 const status=err?.status, code=err?.code;
 const known={401:'Please sign in again and try once more.',403:'Your invitation could not be verified. Please check your account setup.',404:'The AI service could not be found. Please check the Edge Function deployment.',429:'The daily AI limit or service rate limit has been reached. Please try again later.',500:'The AI service encountered a configuration error. Please check Edge Function logs.',503:'The AI provider is temporarily unavailable. Please check the Groq configuration and function logs.'};
 return 'I’m having trouble connecting right now. '+(known[status]||'Please check your connection and try again.')+(status?' (HTTP '+status+(code&&/^[A-Z_]{1,60}$/.test(code)?' · '+code:'')+')':' (Connection error)');
}
function nela(){
 const avatar='<img class="nela-avatar" src="'+assetRoot+'assets/nela.png" alt="Nela">';
 const greeting={role:'assistant',content:'Hi, The Painite. ♡ I’m Nela. You can tell me as much or as little as you like. How are you feeling today?'};
 const bubbles=[greeting,...chat].map((m,i)=>{
  const user=m.role==='user';
  return '<div class="nela-message '+(user?'from-user':'from-nela')+'">'+(user?'':avatar)+'<div class="nela-message-content"><span class="nela-sender">'+(user?'The Painite':'Nela · AI')+'</span><div class="bubble '+(user?'user':'')+'">'+esc(m.content)+(m.sources?.length?'<details class="nela-sources"><summary>A little thought behind this</summary><small>'+esc(m.sources.join(' • '))+'</small></details>':'')+'</div>'+(user?'<button type="button" class="nela-share-note ghost" data-chat-share="'+(i-1)+'">Send this message to Nest</button>':'')+'</div></div>';
 }).join('');
 shell('<section class="nela-page"><header class="nela-title"><div><div class="eyebrow">YOUR LITTLE COMPANION</div><h1>Meet Nela<span> ♡</span></h1><p class="muted">A gentle space for your thoughts, created by Nest.</p></div></header>'+
 '<div class="nela-workspace"><aside class="nela-profile"><div class="nela-portrait"><span class="nela-sparkle sparkle-one">✦</span><span class="nela-sparkle sparkle-two">♡</span><img src="'+assetRoot+'assets/nela.png" alt="Nela’s illustrated character"></div><div class="nela-profile-copy"><span class="eyebrow">MADE WITH CARE</span><h2>Hey, The Painite.</h2><p>Take your time. Whatever is on your mind, we can explore it together.</p><span class="nela-ai-label">✦ AI companion</span><p class="nela-profile-note">I’m Nela, an AI, not Nest or a therapist.</p></div></aside>'+
 '<section class="nela-chat-panel" aria-label="Conversation with Nela"><header class="nela-chat-header">'+avatar+'<div><strong>Nela</strong><small>AI companion · listening space</small></div><span class="nela-ai-label">✦ AI</span></header>'+
 '<div class="nela-mode-area"><span class="nela-mode-label">What would feel helpful right now?</span><div class="nela-modes">'+nelaModes.map(([x,emoji])=>'<button type="button" data-mode="'+esc(x)+'" aria-pressed="'+(x===mode)+'" class="'+(x===mode?'selected':'')+'"><span aria-hidden="true">'+emoji+'</span> '+esc(x)+'</button>').join('')+'</div><button type="button" class="ghost nela-mode-note" id="nela-mode-note">A little encouragement ♡</button></div>'+
 '<div class="nela-conversation" id="chat" role="log" aria-live="polite">'+bubbles+(nelaPending?'<div class="nela-message from-nela">'+avatar+'<div class="nela-message-content"><span class="nela-sender">Nela · AI</span><div class="bubble nela-thinking"><i></i><i></i><i></i><span>Thinking of a thoughtful reply…</span></div></div></div>':'')+'</div>'+
 '<form id="chat-form" class="nela-composer"><label for="message" class="nela-mode-label">A little thought to share</label><div class="nela-input-row"><textarea id="message" required maxlength="3000" rows="2" placeholder="What’s on your mind?">'+esc(nelaDraft)+'</textarea><button type="submit" class="nela-send" aria-label="Send message" title="Send message" '+(nelaPending?'disabled':'')+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/></svg></button></div></form></section></div></section>');
 document.querySelectorAll('[data-chat-share]').forEach(b=>b.onclick=()=>{const item=chat[Number(b.dataset.chatShare)];if(item?.role==='user')sendNote('chat',item.content)});
 const thread=$('#chat'),input=$('#message'),form=$('#chat-form');
 function sizeInput(){input.style.height='auto';input.style.height=Math.min(112,Math.max(52,input.scrollHeight))+'px'}
 input.oninput=()=>{nelaDraft=input.value;sizeInput()};sizeInput();
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))})});
 const modeNote=$('#nela-mode-note');if(modeNote)modeNote.onclick=()=>showEncouragement(collections.sections.find(x=>x.name===mode));thread.scrollTop=thread.scrollHeight;
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!nelaPending&&input.value.trim())form.requestSubmit()}};
 form.onsubmit=async e=>{
  e.preventDefault();const text=input.value.trim();if(!text||nelaPending)return;
  const originalSession=session,requestMode=mode;nelaDraft='';chat.push({role:'user',content:text});nelaPending=true;nela();
  try{const r=await api('/functions/v1/'+encodeURIComponent(cfg.nelaFunction||'smart-responder'),'POST',{messages:chat.slice(-8).map(({role,content})=>({role,content})),mode:requestMode});if(session!==originalSession)return;if(typeof r?.reply!=='string'||!r.reply.trim()){const e=Error('Invalid AI response');e.status=503;e.code='INVALID_REPLY';throw e}chat.push({role:'assistant',content:cleanText(r.reply),sources:Array.isArray(r.sources)?r.sources.map(cleanText):[]})}
  catch(err){if(session!==originalSession)return;console.warn('[Even When] Nela request failed:',cfg.nelaFunction||'smart-responder',err?.status||'network',err?.code||'');chat.push({role:'assistant',content:nelaError(err)})}
  finally{if(session===originalSession){nelaPending=false;if(location.hash==='#nela'&&authenticated()){nela();$('#message').focus()}}}
 };
}
async function journal(){shell(heading('Dear diary','A quiet place for your thoughts. Your journal is private by default.')+'<form class="card" id="journal-form"><div class="field"><label>Dear me…</label><textarea id="journal-text" placeholder="Today I want to remember…" required maxlength="4000"></textarea></div><button>Keep this close</button></form><div class="section"><h2>Your pages</h2><div class="card">'+entries.filter(e=>e.kind==='journal').map(e=>'<div class="entry"><small>'+esc(new Date(e.created_at).toLocaleString())+'</small><p>'+esc(e.text)+'</p><button class="ghost" data-delete="'+e.id+'">Delete entry</button> <button class="secondary" data-share-diary="'+esc(e.id)+'">Send this page to Nest ♡</button></div>').join('')+'</div></div>');$('#journal-form').onsubmit=async e=>{e.preventDefault();try{await addEntry('journal',$('#journal-text').value.trim(),null,'',false);journal()}catch(err){toast(err.message)}};bindDelete();document.querySelectorAll('[data-share-diary]').forEach(b=>b.onclick=()=>{const item=entries.find(x=>x.id===b.dataset.shareDiary&&x.user_id===session.user.id);if(item)sendNote('diary',item.text)})}
function bindDelete(){document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this little moment permanently?'))return;try{const e=entries.find(x=>x.id===b.dataset.delete);if(live){if(e.photo_path){const r=await fetch(cfg.supabaseUrl+'/storage/v1/object/moments/'+e.photo_path,{method:'DELETE',headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+session.access_token}});if(!r.ok)throw Error('Could not delete the picture.')}await api('/rest/v1/entries?id=eq.'+e.id,'DELETE')}entries=entries.filter(x=>x!==e);document.querySelectorAll('.dialog').forEach(d=>d.remove());if(live)letters=await api('/rest/v1/letters?select=*&order=created_at.desc');render()}catch(err){toast(err.message)}})}
async function memories(journey=false){if(!journey)return trackingGallery();const list=entries.filter(e=>e.kind==='check'&&(!live||e.user_id===session.user.id));shell(heading(journey?'Your journey':'Our little memories',journey?'Every small step matters. No scores, no pressure.':'Ordinary moments can become beautiful memories.')+(journey?'<div class="grid"><div class="card"><h2>'+list.length+'</h2>Little moments kept</div><div class="card"><h2>'+esc(list[0]?.mood||'Not recorded')+'</h2>Latest shared feeling</div></div>':'')+'<div class="grid">'+(list.length?list.map(e=>'<article class="card"><small>'+esc(new Date(e.created_at).toLocaleDateString())+'</small><h3>'+esc(e.mood||'A little moment')+'</h3>'+(e.preview?'<img class="preview" src="'+e.preview+'" alt="Your moment">':e.photo_path?'<img class="preview" data-photo="'+esc(e.photo_path)+'" alt="Your moment">':'')+'<p>'+esc(e.text)+'</p><small>'+ (e.shared?'Shared with Nest':'Private')+'</small><br><button class="ghost" data-delete="'+e.id+'">Delete entry</button></article>').join(''):'<div class="card"><p>Your story begins whenever you are ready.</p><button data-go="check">Keep a little moment</button></div>')+'</div>');bindDelete();for(const img of document.querySelectorAll('[data-photo]')){try{const r=await api('/storage/v1/object/sign/moments/'+img.dataset.photo,'POST',{expiresIn:60});img.src=cfg.supabaseUrl+'/storage/v1'+r.signedURL}catch{img.hidden=true}}}
let galleryMonth='';
function trackingGallery(){
 const own=entries.filter(e=>e.kind==='check'&&e.photo_path&&e.user_id===session.user.id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const ymd=value=>{const d=new Date(value);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const months=[...new Set(own.map(e=>ymd(e.created_at).slice(0,7)))];
 if(galleryMonth&&!months.includes(galleryMonth))galleryMonth='';
 const filtered=own.filter(e=>!galleryMonth||ymd(e.created_at).startsWith(galleryMonth));
 const groups=[...new Set(filtered.map(e=>ymd(e.created_at)))];
 shell(heading('Our little memories','Your private photo tracking gallery. A little snapshot of each day.')+'<div class="gallery-bar card"><div><strong>'+own.length+'</strong> snapshots <span class="muted"> · '+new Set(own.map(e=>ymd(e.created_at))).size+' days captured</span></div><label>Browse by month <select id="gallery-month"><option value="">All months</option>'+months.map(m=>'<option value="'+m+'" '+(m===galleryMonth?'selected':'')+'>'+esc(new Date(m+'-01T12:00:00').toLocaleDateString('en',{month:'long',year:'numeric'}))+'</option>').join('')+'</select></label></div>'+
 (groups.length?groups.map(day=>'<section class="gallery-section"><h2>'+esc(new Date(day+'T12:00:00').toLocaleDateString('en',{weekday:'long',month:'long',day:'numeric',year:'numeric'}))+'</h2><div class="tracking-grid">'+filtered.filter(e=>ymd(e.created_at)===day).map(e=>'<article class="gallery-tile"><button type="button" class="gallery-image" data-gallery="'+esc(e.id)+'"><img data-gallery-photo="'+esc(e.id)+'" alt="Snapshot from '+esc(day)+'"><span>View memory ♡</span></button><div class="gallery-caption"><strong>'+esc(e.mood||'A little moment')+'</strong><small>'+esc(new Date(e.created_at).toLocaleTimeString('en',{hour:'numeric',minute:'2-digit'}))+'</small></div></article>').join('')+'</div></section>').join(''):'<div class="card gallery-empty"><h2>Your gallery is waiting to bloom.</h2><p>Take a photo in your daily check-in to begin collecting memories.</p><button data-go="check">Capture a little moment ♡</button></div>'));
 $('#gallery-month').onchange=e=>{galleryMonth=e.target.value;trackingGallery()};
 const images=new Map();
 for(const img of document.querySelectorAll('[data-gallery-photo]')){
  const item=own.find(e=>e.id===img.dataset.galleryPhoto);if(!item)continue;
  api('/storage/v1/object/sign/moments/'+item.photo_path,'POST',{expiresIn:300}).then(r=>{if(!img.isConnected)return;const url=cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1'+r.signedURL;images.set(item.id,url);img.src=url}).catch(()=>{if(img.isConnected)img.alt='Photo unavailable · please try again.'});
 }
 document.querySelectorAll('[data-gallery]').forEach(b=>b.onclick=async()=>{
  const item=own.find(e=>e.id===b.dataset.gallery);if(!item)return;
  let url=images.get(item.id);try{if(!url){const r=await api('/storage/v1/object/sign/moments/'+item.photo_path,'POST',{expiresIn:300});url=cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1'+r.signedURL}}catch{toast('Your photo could not be loaded.');return}
  if(!b.isConnected)return;
  modal(item.mood||'A little moment','<img class="gallery-full" src="'+esc(url)+'" alt="Your private memory"><p><small>'+esc(new Date(item.created_at).toLocaleString('en'))+'</small></p><p>'+esc(item.text)+'</p><small>'+ (item.shared?'Shared with Nest':'Private')+'</small><div class="row"><button class="ghost" data-delete="'+esc(item.id)+'">Delete entry</button>'+shareControl(item)+'</div>');bindDelete();bindSharing();
 });
}
function dailyPage(kind,now=new Date()){
 const index=dailyIndex(now), items=collections[kind], open=kind==='open';
 shell(heading(open?'Open when…':'Little joys',open?'A new little letter for every kind of day.':'A fresh little joy, at your own pace.')+'<div class="daily-banner"><span>✦ Today’s collection</span><small>'+esc(now.toLocaleDateString('en',{weekday:'long',month:'long',day:'numeric'}))+' · '+(index+1)+' / 365</small></div><div class="grid daily-grid">'+items.map((item,i)=>{const content=dailyMessage(item,index);return '<article class="card letter daily-card"><div class="icon">'+item.icon+'</div><span class="daily-category">'+esc(item.name)+'</span><h3>'+esc(content.title)+'</h3><p>'+esc(content.body.split('. ')[0].replace(/\.$/,''))+'.</p><button class="secondary" data-daily="'+i+'">'+(open?'Open gently ♡':'Take a moment ♡')+'</button></article>'}).join('')+'</div><p class="muted"><small>A new title and message for each category every local calendar day. No check-in required for these comfort notes.</small></p>');
 document.querySelectorAll('[data-daily]').forEach(b=>b.onclick=()=>{const item=items[Number(b.dataset.daily)];showEncouragement(item)});
}
function joys(){dailyPage('joys')}
async function loadSharedNotes(){try{const notes=await api('/rest/v1/shared_notes?select=*&order=created_at.desc');const el=$('#shared-note-list');if(!el)return;el.innerHTML=notes.map(n=>'<div class="entry"><small>'+esc(n.kind)+' · '+esc(new Date(n.created_at).toLocaleString())+'</small><p>'+esc(n.body)+'</p><button class="ghost" data-revoke-note="'+esc(n.id)+'">Stop sharing note</button></div>').join('')||'<p class="muted">No notes shared yet.</p>';document.querySelectorAll('[data-revoke-note]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this note from the Creator Studio? Previously viewed copies cannot be recalled.'))return;try{await api('/rest/v1/shared_notes?id=eq.'+b.dataset.revokeNote,'DELETE');loadSharedNotes()}catch{toast('Could not remove your note.')}})}catch{const el=$('#shared-note-list');if(el)el.textContent='Sharing update is not installed yet.'}}
function settings(){shell(heading('Make it yours','Your space, your boundaries.')+'<div class="card"><p>'+(!live?'You are exploring a preview. Your entries disappear when you reload.':'You are signed in to your own private account.')+'</p><button id="export" class="secondary">Download my own entries</button> <button id="signout" class="ghost">See you again soon</button><p><small>Delete individual entries from your diary or memories. Personal data is never public.</small></p><p><small>Even When · Build 17</small></p>'+(profile.role==='recipient'?'<p><small>Nela generates AI replies using Groq. Your messages are sent to that service. Please avoid sharing sensitive identifying information.</small></p>':'')+'</div>'+(profile.role==='recipient'?'<section class="card section"><h2>My shared notes</h2><p>Review or remove text you chose to send to Nest.</p><form id="send-general-note"><div class="field"><label for="general-note">A note for Nest</label><textarea id="general-note" maxlength="4000" required placeholder="Something I would like Nest to know…"></textarea></div><button type="submit" class="secondary">Send this note to Nest ♡</button></form><div id="shared-note-list">Loading…</div></section>':''));if(profile.role==='recipient'){loadSharedNotes();$('#send-general-note').onsubmit=async e=>{e.preventDefault();await sendNote('note',$('#general-note').value);loadSharedNotes()}}$('#export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(entries.filter(e=>!live||e.user_id===session.user.id).map(({preview,...e})=>e),null,2)],{type:'application/json'}));a.download='my-little-moments.json';a.click();URL.revokeObjectURL(a.href)};$('#signout').onclick=async()=>{const token=session?.access_token;clearSession();go(adminArea?'creator-login':'welcome');if(live&&token)try{await api('/auth/v1/logout','POST',undefined,{Authorization:'Bearer '+token})}catch{}}}
let creatorFilter='',creatorSearch='';
async function creator(){
 if(!authenticated()||profile.role!=='creator'){go('creator-login');return}
 const currentSession=session;
 shell(heading('Creator studio','A little space for Nest to read moments that The Painite chooses to send.')+'<div class="card">Loading shared moments…</div>');
 let shareError=false;
 try{[entries,letters]=await Promise.all([api('/rest/v1/entries?shared=eq.true&select=*&order=created_at.desc'),api('/rest/v1/letters?select=*&order=created_at.desc')]);try{sharedNotes=await api('/rest/v1/shared_notes?select=*&order=created_at.desc')}catch{sharedNotes=[];shareError=true}}catch{toast('Could not refresh the Creator Studio.')}
 if(session!==currentSession||page!=='creator')return;
 const ownEntries=entries.filter(e=>e.shared&&e.user_id!==session.user.id);
 const all=[...ownEntries.map(e=>({...e,kind:'check'})),...sharedNotes.filter(n=>n.user_id!==session.user.id).map(n=>({...n,text:n.body}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 function view(){
 const q=creatorSearch.toLowerCase(),filtered=all.filter(e=>(!creatorFilter||e.kind===creatorFilter)&&(!q||[e.text,e.mood].some(t=>String(t||'').toLowerCase().includes(q))));
 shell(heading('Creator studio','A little space for Nest to read moments that The Painite chooses to send.')+
 '<div class="grid creator-stats"><div class="card"><small>Shared moments</small><h2>'+ownEntries.length+'</h2></div><div class="card"><small>Shared photos</small><h2>'+ownEntries.filter(e=>e.photo_path).length+'</h2></div><div class="card"><small>Shared notes</small><h2>'+sharedNotes.length+'</h2></div><div class="card"><small>Personal letters</small><h2>'+letters.length+'</h2></div></div>'+
 (shareError?'<div class="notice">Run the sharing migration to enable diary and chat notes.</div>':'')+
 '<section class="card"><div class="row"><h2>Shared inbox</h2><button class="secondary" id="refresh-creator">Refresh</button></div><p class="muted">Only content explicitly sent to you is displayed. Private journals and conversations are not monitored.</p><div class="creator-filter"><label>Content type<select id="creator-type"><option value="">All shared content</option><option value="check">Daily moments</option><option value="diary">Diary notes</option><option value="chat">Chat excerpts</option><option value="note">Other notes</option></select></label><label>Search stories or mood<input id="creator-search" type="search" placeholder="Search…" value="'+esc(creatorSearch)+'"></label></div><div id="creator-items">'+(filtered.length?filtered.map(e=>'<article class="creator-entry"><div><span class="chip">'+esc(e.kind==='check'?'Daily moment':e.kind==='diary'?'Diary note':e.kind==='chat'?'Chat excerpt':'Note')+'</span><small> '+esc(new Date(e.created_at).toLocaleString())+'</small></div><h3>'+esc(e.mood||'A little note')+'</h3>'+(e.photo_path?'<img class="creator-photo" data-photo="'+esc(e.photo_path)+'" alt="Photo shared by The Painite">':'')+'<p>'+esc(e.text)+'</p></article>').join(''):'<p class="muted">No shared content matches your selection yet.</p>')+'</div></section>'+
 '<section class="section"><h2>Write a personal letter</h2><form class="card" id="letter-form"><div class="field"><label for="title">Letter title</label><input id="title" required maxlength="120"></div><div class="field"><label for="body">Your own words</label><textarea id="body" required maxlength="5000"></textarea></div><button>Save a little letter</button></form></section><section class="section"><h2>Published letters</h2><div class="grid">'+letters.map(l=>'<article class="card"><h3>'+esc(l.title)+'</h3><p>'+esc(l.body)+'</p></article>').join('')+'</div></section>');
 $('#creator-type').value=creatorFilter;$('#creator-type').onchange=e=>{creatorFilter=e.target.value;view()};
 $('#creator-search').onchange=e=>{creatorSearch=e.target.value;view()};$('#refresh-creator').onclick=creator;
 for(const img of document.querySelectorAll('[data-photo]'))api('/storage/v1/object/sign/moments/'+img.dataset.photo,'POST',{expiresIn:60}).then(r=>{if(img.isConnected)img.src=cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1'+r.signedURL}).catch(()=>{img.alt='Photo unavailable'});
 $('#letter-form').onsubmit=async e=>{e.preventDefault();const l={title:$('#title').value.trim(),body:$('#body').value.trim()};try{await api('/rest/v1/letters','POST',l,{Prefer:'return=minimal'});toast('Your little letter is ready.');creator()}catch(err){toast(err.message)}};
 }
 view();
}
function login(role='recipient'){
 const creatorLogin=role==='creator'&&adminArea;
 app.innerHTML='<main class="welcome"><div class="welcome-copy"><div class="badge">'+(creatorLogin?'✎ PRIVATE CREATOR STUDIO':'♡ YOUR PRIVATE INVITATION')+'</div><h1>'+(creatorLogin?'Welcome back, Nest.':'Come on in ♡')+'</h1><p>'+(creatorLogin?'A little space for you to create something beautiful.':'Your little corner of the world is waiting for you.')+'</p>'+(!live?'<div class="notice">This private space is not connected yet. Nest needs to finish the Supabase setup before anyone can sign in.</div>':'')+'<form id="login"><div class="field"><label for="email">Email</label><input id="email" type="email" required autocomplete="username"></div><div class="field"><label for="password">Password</label><div class="password-wrap"><input id="password" type="password" required autocomplete="current-password"><button id="password-toggle" class="password-toggle" type="button" aria-label="Show password" aria-pressed="false" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="eye-slash" d="m3 3 18 18" style="display:none"/></svg></button></div></div><p id="login-error" role="alert" class="login-error" hidden></p><button id="login-submit" '+(!live?'disabled':'')+'>'+(creatorLogin?'Open my creator dashboard':'Open my little space')+' ♡</button></form>'+(creatorLogin?'':'<p><a class="creator-link" href="#welcome">Back to the welcome flowers</a></p>')+'</div><div class="stage"><img class="portrait" src="'+assetRoot+'assets/'+(creatorLogin?'nest.png':'bouquet.png')+'" alt="'+(creatorLogin?'Nest':'Flowers for you')+'"></div></main>';
 const passwordInput=$('#password'), toggle=$('#password-toggle');
 toggle.onclick=()=>{const show=passwordInput.type==='password';passwordInput.type=show?'text':'password';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'Hide password':'Show password');toggle.title=show?'Hide password':'Show password';toggle.querySelector('.eye-slash').style.display=show?'':'none';};
 $('#login').onsubmit=async e=>{
  e.preventDefault();if(!live)return;
  const form=e.currentTarget, submit=form.querySelector('#login-submit'), error=form.querySelector('#login-error'), email=form.querySelector('#email').value.trim(),password=form.querySelector('#password').value;
  if(submit.disabled)return;
  submit.disabled=true;submit.textContent='Opening your little space…';error.hidden=true;
  try{
   const result=await api('/auth/v1/token?grant_type=password','POST',{email,password});
   // Never commit account data if the visitor has navigated away from this form.
   if(!form.isConnected)return;
   clearSession();session=result;
   const rows=await api('/rest/v1/profiles?select=role&id=eq.'+session.user.id);
   if(!form.isConnected){clearSession();return}
   const actualRole=rows[0]?.role;
   if(actualRole!==role){try{await api('/auth/v1/logout','POST')}catch{}clearSession();throw Error('This invitation belongs to a different account type. Please use the correct sign-in page.')}
   await load();if(!form.isConnected){clearSession();return}
   session.deadline=Date.now()+Math.max(0,(Number(result.expires_in)||3600)-30)*1000;
   expiryTimer=setTimeout(()=>{clearSession();go(creatorLogin?'creator-login':'login');toast('Your session has ended. Please sign in again.')},Math.max(0,session.deadline-Date.now()));
   go(creatorLogin?'creator':firstNoteSeen()?'home':'first-letter');
  }catch(err){clearSession();error.textContent=err.message.startsWith('This invitation')?err.message:'We could not open your little space. Please check your email and password.';error.hidden=false;submit.disabled=false;submit.textContent=creatorLogin?'Open my creator dashboard ♡':'Open my little space ♡'}
 }
}
function render(){
 page=location.hash.slice(1)||(adminArea?'creator-login':'welcome');
 if(adminArea){
  if(!authenticated()||profile.role!=='creator'){
   if(session)clearSession();
   if(page!=='creator-login')return go('creator-login');
   return login('creator');
  }
  if(page==='settings')return settings();
  if(page!=='creator')return go('creator');
  return creator();
 }
 if(page==='welcome')return welcome();
 if(page==='creator'||page==='creator-login')return go(authenticated()&&profile.role==='recipient'?'home':'login');
 if(page==='login'){
  if(authenticated()&&profile.role==='recipient')return go(firstNoteSeen()?'home':'first-letter');
  if(session)clearSession();
  return login('recipient');
 }
 if(!authenticated()||profile.role!=='recipient'){clearSession();return go('login')}
 return ({home,'first-letter':firstLetter,check,letters:()=>letterPage(),open:()=>letterPage(true),nela,journal,memories:()=>memories(),journey:()=>memories(true),joys,settings}[page]||home)()
}
window.addEventListener('hashchange',render);render();let lastDay=localDay();function updateClock(){if(page==='home')refreshGreeting();const day=localDay();if(day!==lastDay){lastDay=day;if(authenticated()&&['open','joys'].includes(page))dailyPage(page==='open'?'open':'joys')}}setInterval(updateClock,1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClock()});if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register(assetRoot+'sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
