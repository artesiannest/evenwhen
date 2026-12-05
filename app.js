import {collections,dailyIndex,dailyMessage,localDay} from './daily-content.js?v=24';
const $=s=>document.querySelector(s), app=$('#app'), cfg=window.EVEN_WHEN||{}, live=!!(/^https:\/\/[^/]+\.supabase\.co\/?$/.test(cfg.supabaseUrl||'')&&cfg.supabaseAnonKey);
const adminArea=document.body.dataset.area==='admin', assetRoot=adminArea?'../':'';
const cleanText=s=>String(s??'').replace(/\s*\u2014\s*/g,', ');
const esc=s=>cleanText(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let session=null, profile={}, entries=[], letters=[], chat=[], mood='', mode='Just listen', page='welcome', previewPhoto=null, expiryTimer=null, nelaPending=false, nelaDraft='', sharedNotes=[];
const nav=[['home','⌂','Home'],['first-letter','♡','A letter from Nest'],['check','♡','Tell me about your day'],['letters','✉','Letters for you'],['nela','✦','Talk to Nela'],['open','❀','Open when…'],['memories','▧','Our little memories'],['journal','✎','Dear diary'],['shared-notes','💌','Shared notes'],['joys','☼','Little joys'],['games','🎮','Games'],['journey','↗','Your journey'],['settings','⚙','Make it yours'],['creator','✎','Creator studio']];
const builtLetters=[
 ['For an ordinary day','Even the quietest moments of your life are worth remembering. I hope you find a little joy in the ordinary today.'],
 ['For a difficult day','You do not have to have everything figured out today. Take a breath, drink some water, and give yourself permission to rest.'],
 ['A little appreciation','I hope you notice the quiet effort you put into everything you do. You deserve kindness, especially from yourself.'],
 ['Just because','There does not have to be a special occasion to remind someone that they matter. I hope these flowers brighten your day.'],
 ['Before you sleep','May tonight be gentle with your thoughts. Whatever remains unfinished can wait until tomorrow.'],
 ['For your future self','I hope you become someone you feel at peace with, at your own pace.']];
const openLetters=[['You need a hug','Imagine a warm hug and take one slow breath. You deserve tenderness, even when words feel difficult.'],['You miss me','Distance can feel heavy. I hope we can share a real conversation when we are both able.'],['You feel lonely','You deserve meaningful connection. If you feel up to it, reach out to someone you trust.'],['Your thoughts get too loud','Try naming one thing you know for sure and one small thing you can do now. You do not need to solve it all.'],['You doubt yourself','One difficult moment does not define you. Remember something you have learned, even if it feels small.'],['You are proud of yourself','Pause and enjoy this little victory. Your effort is worth celebrating.']];
const toast=t=>{const el=$('#toast');el.textContent=cleanText(t);el.style.display='block';setTimeout(()=>el.style.display='none',3500)};
function modal(title,body){const d=document.createElement('div');d.className='dialog';d.innerHTML='<div class="card modal-card" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><header class="modal-header"><div class="eyebrow">A little note</div><h2>'+esc(title)+'</h2></header><div class="modal-content">'+body+'</div><footer class="modal-footer"><button type="button" class="secondary" id="close-modal">Close gently</button></footer></div>';document.body.append(d);d.querySelector('#close-modal').onclick=()=>d.remove()}
async function api(path,method='GET',body,extra={}){
 const r=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+path,{method,headers:{apikey:cfg.supabaseAnonKey,...(session?.access_token?{Authorization:'Bearer '+session.access_token}:{}),'Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body)});
 const raw=await r.text();let data=null;
 if(raw.trim()){try{data=JSON.parse(raw)}catch{if(r.ok){const err=Error('The server returned an unexpected response.');err.status=r.status;throw err}}}
 if(!r.ok){const err=Error('The connection needs a little attention (HTTP '+r.status+').');err.status=r.status;err.code=typeof data?.code==='string'?data.code:'';throw err}
 // PostgREST INSERT may return 201 with an empty body; DELETE may return 204.
 return data;
}
async function load(){if(!live||!session)return;[entries,letters]=await Promise.all([api('/rest/v1/entries?select=*&order=created_at.desc'),api('/rest/v1/letters?select=*&order=created_at.desc')]);const p=await api('/rest/v1/profiles?select=*&id=eq.'+session.user.id);profile=p[0]||{};if(!profile.role)throw Error('Private invitation required');await loadManagedMessages()}
function clearSession(){clearTimeout(expiryTimer);session=null;profile={};entries=[];letters=[];chat=[];sharedNotes=[];managedMessages=[];managedAvailable=false;seedSupported=false;nelaPending=false;nelaDraft='';firstNoteSeenInSession=false;previewPhoto=null;mood='';document.querySelectorAll('.dialog').forEach(d=>d.remove())}
function authenticated(){return live&&!!session?.access_token&&['recipient','creator'].includes(profile.role)&&Date.now()<session.deadline}
function go(p){if(location.hash==='#'+p)render();else location.hash=p}
function welcome(){app.innerHTML='<main class="welcome"><div class="welcome-copy"><div class="badge">✿ &nbsp; A LITTLE PIECE OF ME</div><h1>Hey, you.<br>I brought you <em>flowers.</em></h1><p>If I could be there, I’d give you these myself. Until then, here is a little corner of the world made especially for you.</p><p class="muted">Come as you are. The beautiful days, the messy days, and everything in between.</p><button id="enter">Step inside my little gift ♡</button><p><small>With love, Nest.</small></p></div><div class="stage"><button class="flower-gift" type="button" aria-label="Accept a bouquet of flowers"><img class="giving-character" src="'+assetRoot+'assets/nest-giving-flowers.png" alt="Nest holding a bouquet with both hands"></button><span class="gift-shimmer" aria-hidden="true">✦</span></div>'+Array.from({length:12},(_,i)=>'<span class="petal" style="left:'+i*8+'%;animation-delay:-'+i*.62+'s">❀</span>').join('')+'</main>';$('#enter').onclick=()=>go(authenticated()&&profile.role==='recipient'?'home':'login');const gift=()=>{toast('These flowers are for you. I hope they make you smile. ♡');const sprite=$('.giving-character');if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)sprite.animate([{transform:'translateY(0) scale(1)'},{transform:'translateY(-8px) scale(1.07)'},{transform:'translateY(0) scale(1)'}],{duration:900,easing:'ease-in-out'})};$('.flower-gift').onclick=gift}
const card=(title,desc,link,icon='♡')=>'<div class="card"><div class="icon">'+icon+'</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p><button class="secondary" data-go="'+link+'">Take a little look →</button></div>';
let managedMessages=[],managedAvailable=false,seedSupported=false;
async function loadManagedMessages(){
 const original=session;
 async function fetchRows(filter){const rows=[];for(let offset=0;;offset+=500){const chunk=await api('/rest/v1/message_overrides?select=*&'+filter+'order=collection.asc,category.asc,slot.asc&limit=500&offset='+offset)||[];rows.push(...chunk);if(chunk.length<500)break}return rows}
 try{let rows;try{rows=await fetchRows('is_seed=eq.false&');if(session===original)seedSupported=true}catch{rows=await fetchRows('');if(session===original)seedSupported=false}
  if(session===original){managedMessages=rows;managedAvailable=true}
 }catch{if(session===original){managedAvailable=false;seedSupported=false}}
}
function collectionOf(item){return Object.keys(collections).find(k=>collections[k].includes(item))}
function messageRows(item,includeHidden=false){
 const group=collectionOf(item),overrides=managedMessages.filter(x=>x.collection===group&&x.category===item.name),map=new Map(overrides.map(x=>[x.slot,x]));
 const rows=Array.from({length:365},(_,slot)=>{const base=dailyMessage(item,slot),change=map.get(slot);return {collection:group,category:item.name,slot,...base,hidden:false,...change,custom:false,edited:!!change}});
 overrides.filter(x=>x.slot>=365).forEach(x=>rows.push({...x,custom:true,edited:true}));rows.sort((a,b)=>a.slot-b.slot);
 return includeHidden?rows:rows.filter(x=>!x.hidden)
}
function managedDaily(item,index){const rows=messageRows(item);return rows.length?rows[((index%rows.length)+rows.length)%rows.length]:{title:'A quiet little moment',body:'There are no published messages in this category right now.'}}
async function saveManaged(row){await api('/rest/v1/message_overrides?on_conflict=collection,category,slot','POST',{collection:row.collection,category:row.category,slot:row.slot,title:row.title,body:row.body,hidden:!!row.hidden,...(seedSupported?{is_seed:false}:{}),updated_at:new Date().toISOString()},{Prefer:'resolution=merge-duplicates,return=minimal'});await loadManagedMessages()}
function managedRowQuery(row){return '/rest/v1/message_overrides?collection=eq.'+encodeURIComponent(row.collection)+'&category=eq.'+encodeURIComponent(row.category)+'&slot=eq.'+row.slot}
function mountBankEditor(){
 let currentGroup='all',categoryIndex='all',offset=0,search='',size=50,status='all';
 const groups=Object.keys(collections);
 const groupLabels={open:'Open When',joys:'Little Joys',moods:'Daily moods',letters:'Encouragement letters',sections:'Other sections and Nela modes'};
 const allItems=()=>groups.flatMap(g=>collections[g]);
 function selectedItems(){return currentGroup==='all'?allItems():categoryIndex==='all'?collections[currentGroup]:[collections[currentGroup][Number(categoryIndex)]]}
 function showCategories(){
  $('#bank-category').innerHTML='<option value="all">All categories</option>'+(currentGroup==='all'?'':collections[currentGroup].map((c,i)=>'<option value="'+i+'">'+esc(c.name)+'</option>').join(''));
  $('#bank-category').value=categoryIndex;renderRows();
 }
 function renderRows(){
  const all=selectedItems().flatMap(item=>messageRows(item,true)),q=search.toLowerCase();
  const filtered=all.filter(r=>(status==='all'||(status==='published'?!r.hidden:status==='hidden'?r.hidden:status==='custom'?r.custom:r.edited))&&(!q||[String(r.slot+1),r.category,r.title,r.body,groupLabels[r.collection]].some(x=>String(x).toLowerCase().includes(q))));
  if(offset>=filtered.length)offset=Math.max(0,Math.floor((filtered.length-1)/size)*size);
  const rows=filtered.slice(offset,offset+size);
  $('#bank-summary').textContent=all.length.toLocaleString()+' total · '+all.filter(x=>!x.hidden).length.toLocaleString()+' published · '+all.filter(x=>x.hidden).length+' hidden';
  $('#bank-total').textContent=allItems().reduce((n,c)=>n+messageRows(c,true).length,0).toLocaleString();
  $('#bank-categories').innerHTML=rows.map((r,i)=>'<article class="card bank-message"><small>'+esc(groupLabels[r.collection])+' · '+esc(r.category)+' · Variant '+(r.slot+1)+' · '+(r.hidden?'Hidden':r.custom?'Custom':r.edited?'Edited':'Original')+'</small><h3>'+esc(r.title)+'</h3><p class="creator-full-text">'+esc(r.body)+'</p><div class="row"><button class="secondary" type="button" data-bank-edit="'+i+'">Edit</button><button class="ghost" type="button" data-bank-toggle="'+i+'">'+(r.hidden?'Restore':'Hide')+'</button>'+(r.edited?'<button class="ghost" type="button" data-bank-reset="'+i+'">'+(r.custom?'Delete':'Reset original')+'</button>':'')+'</div></article>').join('')||'<p>No matching messages.</p>';
  $('#bank-page').textContent=(filtered.length?offset+1:0)+' to '+Math.min(offset+size,filtered.length)+' of '+filtered.length.toLocaleString();
  $('#bank-prev').disabled=offset===0;$('#bank-next-page').disabled=offset+size>=filtered.length;
  $('#bank-jump').max=String(Math.max(1,Math.ceil(filtered.length/size)));$('#bank-jump').value=String(Math.floor(offset/size)+1);
  document.querySelectorAll('[data-bank-edit]').forEach(b=>b.onclick=()=>edit(rows[Number(b.dataset.bankEdit)]));
  document.querySelectorAll('[data-bank-toggle]').forEach(b=>b.onclick=async()=>{const r=rows[Number(b.dataset.bankToggle)];if(!managedAvailable)return toast('Install seed_message_catalog.sql first.');try{await saveManaged({...r,hidden:!r.hidden});renderRows();toast(r.hidden?'Message restored.':'Message hidden.')}catch{toast('Unable to update message.')}});
  document.querySelectorAll('[data-bank-reset]').forEach(b=>b.onclick=async()=>{const r=rows[Number(b.dataset.bankReset)];if(!managedAvailable)return toast('Install seed_message_catalog.sql first.');if(!confirm(r.custom?'Delete this creator-written message?':'Reset this message to the original prepared version?'))return;try{
    if(!r.custom&&seedSupported){const item=collections[r.collection].find(c=>c.name===r.category);await api('/rest/v1/message_overrides?on_conflict=collection,category,slot','POST',{collection:r.collection,category:r.category,slot:r.slot,...dailyMessage(item,r.slot),hidden:false,is_seed:true},{Prefer:'resolution=merge-duplicates,return=minimal'});}
    else await api(managedRowQuery(r),'DELETE');
    await loadManagedMessages();renderRows();toast('Message updated.');
   }catch{toast('Unable to update message.')}});
 }
 function edit(row){
  if(!managedAvailable)return toast('Install seed_message_catalog.sql first.');
  const item=row?collections[row.collection].find(c=>c.name===row.category):selectedItems()[0];
  if(!row&&(currentGroup==='all'||categoryIndex==='all')){toast('Choose a collection and category before creating a message.');return}
  const all=messageRows(item,true),r=row||{collection:collectionOf(item),category:item.name,slot:Math.max(364,...all.map(x=>x.slot))+1,title:'',body:'',hidden:false};
  modal(row?'Edit encouragement':'Create encouragement','<form id="bank-edit-form"><p>'+esc(groupLabels[r.collection])+' · '+esc(r.category)+'</p><div class="field"><label for="bank-title">Title</label><input id="bank-title" maxlength="200" required value="'+esc(r.title)+'"></div><div class="field"><label for="bank-body">Message</label><textarea id="bank-body" maxlength="5000" required>'+esc(r.body)+'</textarea></div><button>Save message ♡</button></form>');
  $('#bank-edit-form').onsubmit=async e=>{e.preventDefault();const title=$('#bank-title').value.trim(),body=$('#bank-body').value.trim();if(!title||!body)return;const btn=e.target.querySelector('button');btn.disabled=true;try{await saveManaged({...r,title,body});document.querySelectorAll('.dialog').forEach(d=>d.remove());renderRows();toast('Message published.')}catch{btn.disabled=false;toast('Unable to save message.')}};
 }
 $('#bank-group').value='all';$('#bank-group').onchange=e=>{currentGroup=e.target.value;categoryIndex='all';offset=0;showCategories()};
 $('#bank-category').onchange=e=>{categoryIndex=e.target.value;offset=0;renderRows()};
 $('#bank-search').oninput=e=>{search=e.target.value;offset=0;renderRows()};
 $('#bank-status').onchange=e=>{status=e.target.value;offset=0;renderRows()};
 $('#bank-size').onchange=e=>{size=Number(e.target.value)||50;offset=0;renderRows()};
 $('#bank-prev').onclick=()=>{offset=Math.max(0,offset-size);renderRows()};$('#bank-next-page').onclick=()=>{offset+=size;renderRows()};
 $('#bank-jump-go').onclick=()=>{offset=(Math.max(1,Math.min(Number($('#bank-jump').value)||1,Number($('#bank-jump').max)||1))-1)*size;renderRows()};
 $('#bank-create').onclick=()=>edit(null);showCategories();
}
const counters=new Map();
function encouragement(item){const key=(session?.user?.id||'local')+':'+localDay()+':'+item.theme;let count=counters.get(key);if(count===undefined){try{count=Number(localStorage.getItem('even-when:enc:'+key))||0}catch{count=0}}const size=Math.max(1,messageRows(item).length),idx=(dailyIndex()+count)%size;counters.set(key,(count+1)%size);try{localStorage.setItem('even-when:enc:'+key,String((count+1)%size))}catch{}return managedDaily(item,idx)}
function showEncouragement(item){const content=encouragement(item);modal(content.title,'<p>'+esc(content.body)+'</p><p class="muted">A little encouragement ♡</p><button type="button" class="secondary" id="next-encouragement">Another little thought ♡</button> ');$('#next-encouragement').onclick=()=>{document.querySelectorAll('.dialog').forEach(d=>d.remove());showEncouragement(item)}}
const sectionNames={home:'Home',check:'Tell Me About Your Day',journal:'Dear Diary',memories:'Our Little Memories',journey:'Your Journey','first-letter':'A Letter from Nest',settings:'Make It Yours','shared-notes':'Shared Notes'};
function sectionEncouragement(){const item=collections.sections.find(x=>x.name===sectionNames[page]);return item&&profile.role==='recipient'?'<div class="card encouragement-strip"><span>♡ A little encouragement for you</span><button type="button" class="secondary" id="section-encouragement">Read a little thought</button></div>':''}
async function setSharing(item,share){if(!confirm(share?'Send this photo, story and mood to Nest? They will be visible in the Creator Studio. You can stop sharing later.':'Stop sharing this moment with Nest? Previously viewed copies cannot be recalled.'))return;try{const ok=await api('/rest/v1/rpc/set_moment_sharing','POST',{entry_id:item.id,share_with_creator:share});if(ok!==true)throw Error('Sharing failed');item.shared=share;document.querySelectorAll('.dialog').forEach(d=>d.remove());toast(share?'Your moment was sent to Nest.':'Your moment is private again.');render()}catch{toast('Sharing is unavailable. Please ask Nest to install the sharing update.')}}
function shareControl(item){return '<button type="button" class="secondary" data-share-moment="'+esc(item.id)+'">'+(item.shared?'Stop sharing':'Send to Nest ♡')+'</button>'}
function bindSharing(){document.querySelectorAll('[data-share-moment]').forEach(b=>b.onclick=()=>{const item=entries.find(x=>x.id===b.dataset.shareMoment&&x.user_id===session.user.id);if(item)setSharing(item,!item.shared)})}
async function sendNote(kind,body){if(!body.trim()||!confirm('Send this selected text to Nest? Only this message will be shared, not your other private entries or chat.'))return;try{await api('/rest/v1/shared_notes','POST',{user_id:session.user.id,kind,body:body.slice(0,4000)},{Prefer:'return=minimal'});toast('Your note was sent to Nest. ♡');return true}catch{toast('Could not send your note. Please ask Nest to install the sharing update.')}}
const heading=(t,d)=>'<div class="eyebrow">Even when • made with care</div><h1>'+esc(t)+'</h1><p class="muted">'+esc(d)+'</p>';
function shell(body){app.innerHTML='<div class="layout"><button type="button" id="sidebar-backdrop" class="sidebar-backdrop" aria-label="Close navigation" hidden></button><aside class="sidebar" id="sidebar"><div class="sidebar-heading"><div class="brand">Even When ♡</div><button type="button" id="sidebar-close" class="sidebar-close ghost" aria-label="Close menu" title="Close menu">×</button></div><small>A little closer, always.</small><nav class="nav">'+(profile.role==='creator'?creatorNav():nav.filter(n=>n[0]!=='creator').map(([p,i,n])=>'<a href="#'+p+'" class="'+(page===p?'active':'')+'">'+i+' &nbsp; '+n+'</a>').join(''))+'</nav><p><small>'+(profile.role==='creator'?'Creator account · Nest':'Recipient account · A private space')+'</small></p></aside><main class="main"><div class="top"><button type="button" class="menu-toggle ghost" id="menu" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false">☰</button><span class="eyebrow">A LITTLE CORNER OF YOUR WORLD</span><img class="avatar" src="'+assetRoot+'assets/nest.png" alt="Nest"></div>'+body+sectionEncouragement()+'</main><nav class="bottom">'+(profile.role==='creator'?'<a href="#creator">⌂ Overview</a><a href="#creator-inbox">✉ Inbox</a><a href="#creator-gallery">▧ Photos</a><a href="#settings">⚙ Settings</a>':'<a href="#home">⌂ Home</a><a href="#check">♡ Check-in</a><a href="#letters">✉ Letters</a><a href="#nela">✦ Nela</a>')+'</nav></div>';const sidebar=$('#sidebar'),menu=$('#menu'),backdrop=$('#sidebar-backdrop'),close=$('#sidebar-close');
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
 '<div class="field"><label for="story">Tell me a little story <span class="required-mark">*</span></label><textarea id="story" required maxlength="4000" placeholder="Today, I…"></textarea></div><p class="muted">A photo and a little story are required to unlock your special letter. You can still visit Nela or the comfort letters whenever you need them.</p><p class="login-error" id="check-error" role="alert" hidden></p><div class="row"><button id="check-share" type="submit">Send my little moment ♡</button><button id="check-submit" type="submit" class="secondary">Save privately instead</button></div><small>Sending your moment makes the photo, mood and story visible to Nest in Creator Studio. You can also save privately and still unlock your letter.</small></form>');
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
 shell(heading('Our little memories','Your personal photo tracking gallery. Review sharing from Shared Notes.')+'<div class="gallery-bar card"><div><strong>'+own.length+'</strong> snapshots <span class="muted"> · '+new Set(own.map(e=>ymd(e.created_at))).size+' days captured</span></div><label>Browse by month <select id="gallery-month"><option value="">All months</option>'+months.map(m=>'<option value="'+m+'" '+(m===galleryMonth?'selected':'')+'>'+esc(new Date(m+'-01T12:00:00').toLocaleDateString('en',{month:'long',year:'numeric'}))+'</option>').join('')+'</select></label></div>'+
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
  modal(item.mood||'A little moment','<img class="gallery-full" src="'+esc(url)+'" alt="Your saved memory"><p><small>'+esc(new Date(item.created_at).toLocaleString('en'))+'</small></p><p>'+esc(item.text)+'</p><div class="row"><button class="ghost" data-delete="'+esc(item.id)+'">Delete entry</button></div>');bindDelete();
 });
}
function dailyPage(kind,now=new Date()){
 const index=dailyIndex(now), items=collections[kind], open=kind==='open';
 shell(heading(open?'Open when…':'Little joys',open?'A new little letter for every kind of day.':'A fresh little joy, at your own pace.')+'<div class="daily-banner"><span>✦ Today’s collection</span><small>'+esc(now.toLocaleDateString('en',{weekday:'long',month:'long',day:'numeric'}))+' · '+(index+1)+' / 365</small></div><div class="grid daily-grid">'+items.map((item,i)=>{const content=managedDaily(item,index);return '<article class="card letter daily-card"><div class="icon">'+item.icon+'</div><span class="daily-category">'+esc(item.name)+'</span><h3>'+esc(content.title)+'</h3><p>'+esc(content.body.split('. ')[0].replace(/\.$/,''))+'.</p><button class="secondary" data-daily="'+i+'">'+(open?'Open gently ♡':'Take a moment ♡')+'</button></article>'}).join('')+'</div><p class="muted"><small>A new title and message for each category every local calendar day. No check-in required for these comfort notes.</small></p>');
 document.querySelectorAll('[data-daily]').forEach(b=>b.onclick=()=>{const item=items[Number(b.dataset.daily)];showEncouragement(item)});
}
function joys(){dailyPage('joys')}
async function loadSharedNotes(){try{const notes=await api('/rest/v1/shared_notes?select=*&order=created_at.desc');const el=$('#shared-note-list');if(!el)return;el.innerHTML=notes.map(n=>'<div class="entry"><small>'+esc(n.kind)+' · '+esc(new Date(n.created_at).toLocaleString())+'</small><p>'+esc(n.body)+'</p><button class="ghost" data-revoke-note="'+esc(n.id)+'">Stop sharing note</button></div>').join('')||'<p class="muted">No notes shared yet.</p>';document.querySelectorAll('[data-revoke-note]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this note from the Creator Studio? Previously viewed copies cannot be recalled.'))return;try{await api('/rest/v1/shared_notes?id=eq.'+b.dataset.revokeNote,'DELETE');loadSharedNotes()}catch{toast('Could not remove your note.')}})}catch{const el=$('#shared-note-list');if(el)el.textContent='Sharing update is not installed yet.'}}
function sharedNotesPage(){
 shell(heading('Shared notes','A little space to send something directly to Nest.')+'<div class="card"><p>Write something you would like to share. Only the notes you send and moments you choose to share appear in Creator Studio.</p><form id="send-general-note"><div class="field"><label for="general-note">A note for Nest</label><textarea id="general-note" maxlength="4000" required placeholder="Something I would like Nest to know…"></textarea></div><button type="submit">Send this note to Nest ♡</button></form></div><section class="card section"><h2>Sent notes</h2><div id="shared-note-list">Loading…</div></section><section class="card section"><h2>Shared moments</h2><p class="muted">Review which existing moments Nest can see. You can change this at any time.</p>'+entries.filter(e=>e.kind==='check'&&e.user_id===session.user.id).map(e=>'<div class="entry"><small>'+esc(new Date(e.created_at).toLocaleString())+' · '+(e.shared?'Shared':'Private')+'</small><p>'+esc(e.text)+'</p>'+shareControl(e)+'</div>').join('')+'</section>');
 loadSharedNotes();bindSharing();$('#send-general-note').onsubmit=async e=>{e.preventDefault();const field=$('#general-note');if(await sendNote('note',field.value)){field.value='';loadSharedNotes()}};
}
function settings(){shell(heading('Make it yours','Your space, your boundaries.')+'<div class="card"><p>'+(!live?'You are exploring a preview. Your entries disappear when you reload.':'You are signed in to your own private account.')+'</p><div class="row account-actions"><button id="export" class="secondary">Download my own entries</button><button id="signout" class="ghost">See you again soon</button></div><p><small>Delete individual entries from your diary or memories. Personal data is never public.</small></p><p><small>Even When · Build 24</small></p>'+(profile.role==='recipient'?'<p><small>Nela generates AI replies using Groq. Your messages are sent to that service. Please avoid sharing sensitive identifying information.</small></p>':'')+'</div>');$('#export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(entries.filter(e=>!live||e.user_id===session.user.id).map(({preview,...e})=>e),null,2)],{type:'application/json'}));a.download='my-little-moments.json';a.click();URL.revokeObjectURL(a.href)};$('#signout').onclick=async()=>{const token=session?.access_token;clearSession();go(adminArea?'creator-login':'welcome');if(live&&token)try{await api('/auth/v1/logout','POST',undefined,{Authorization:'Bearer '+token})}catch{}}}
const creatorGroups=[
 ['WORKSPACE',[['creator','⌂','Overview']]],
 ['USER CONTENT',[['creator-inbox','✉','Shared inbox'],['creator-moments','♡','Daily stories'],['creator-gallery','▧','Photo gallery'],['creator-moods','☀','Mood tracking']]],
 ['SHARED NOTES',[['creator-diary','✎','Diary pages'],['creator-chat','✦','Nela messages'],['creator-notes','💌','Other notes']]],
 ['CONTENT MANAGEMENT',[['creator-letters','✉','Personal letters'],['creator-bank','❀','Encouragement library'],['creator-knowledge','✦','Nela knowledge'],['creator-games','🎮','Games']]],
 ['ACCOUNT',[['settings','⚙','Settings']]]
];
const creatorRoutes=new Set(creatorGroups.flatMap(g=>g[1].map(x=>x[0])));
function creatorNav(){return creatorGroups.map(([label,links])=>'<div class="creator-nav-group"><span>'+esc(label)+'</span>'+links.map(([route,icon,label])=>'<a href="#'+route+'" class="'+(page===route?'active':'')+'">'+icon+' &nbsp; '+esc(label)+'</a>').join('')+'</div>').join('')}
const creatorTitles={'creator':'Overview','creator-inbox':'Shared inbox','creator-moments':'Daily stories','creator-gallery':'Photo gallery','creator-moods':'Mood tracking','creator-diary':'Shared diary pages','creator-chat':'Shared Nela messages','creator-notes':'Other shared notes','creator-letters':'Personal letters','creator-bank':'Encouragement library','creator-knowledge':'Nela knowledge'};
const creatorDescriptions={'creator':'A little look at the moments The Painite has chosen to share.','creator-inbox':'Browse all content explicitly sent to Nest.','creator-moments':'Read daily stories, moods and shared snapshots.','creator-gallery':'Browse photos consciously shared with you, grouped by date.','creator-moods':'Observe recorded feelings from shared check-ins, not a psychological assessment.','creator-diary':'Only the diary pages The Painite explicitly chose to send.','creator-chat':'Only individual user messages explicitly sent to you, not private conversations.','creator-notes':'Other notes The Painite chose to send.','creator-letters':'Create and review personal letters for The Painite.','creator-bank':'Browse the 365-message collections by category.','creator-knowledge':'Review the original-source notes available to Nela.'};
let creatorViewState={search:'',mood:'',from:'',to:'',sort:'newest',read:'all'}, creatorLastPage='';
function creatorDate(value){const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function creatorReadKey(item){return 'even-when:creator-read:'+session?.user?.id+':'+item.kind+':'+item.id}
function wasRead(item){try{return localStorage.getItem(creatorReadKey(item))==='1'}catch{return false}}
function markRead(item,read=true){try{localStorage.setItem(creatorReadKey(item),read?'1':'0')}catch{}}
function creatorKindLabel(kind){return ({check:'Daily moment',diary:'Diary page',chat:'Nela message',note:'Other note'})[kind]||'Shared content'}
function creatorContentCard(e,photoOnly=false){
 return '<article class="creator-content-card"><div class="creator-content-meta"><span class="chip">'+esc(creatorKindLabel(e.kind))+'</span><span class="creator-read-label">'+(wasRead(e)?'Read':'New to you')+'</span></div>'+(e.photo_path?'<button type="button" class="creator-photo-wrap" data-detail="'+esc(e.id)+'" data-kind="'+esc(e.kind)+'"><img loading="lazy" class="creator-photo" data-photo="'+esc(e.photo_path)+'" alt="Shared snapshot"><span>View full memory ♡</span></button>':'')+'<div class="creator-card-body"><small>'+esc(new Date(e.created_at).toLocaleString('en'))+'</small><h3>'+esc(e.mood||creatorKindLabel(e.kind))+'</h3>'+(!photoOnly?'<p class="creator-excerpt">'+esc(e.text||'')+'</p>':'')+'<div class="row"><button type="button" class="secondary" data-detail="'+esc(e.id)+'" data-kind="'+esc(e.kind)+'">View details</button><button type="button" class="ghost" data-read="'+esc(e.id)+'" data-kind="'+esc(e.kind)+'">'+(wasRead(e)?'Mark unread':'Mark read')+'</button></div></div></article>'
}
function creatorFilters(showMood=true){const f=creatorViewState;return '<div class="creator-filters card"><div class="eyebrow">FILTER SHARED CONTENT</div><div class="creator-filter-grid"><label>Search<input type="search" id="creator-search" placeholder="Search shared content" value="'+esc(f.search)+'"></label>'+(showMood?'<label>Mood<select id="creator-mood"><option value="">All moods</option>'+moodChoices.map(([m,emoji])=>'<option value="'+esc(m)+'" '+(f.mood===m?'selected':'')+'>'+emoji+' '+esc(m)+'</option>').join('')+'</select></label>':'')+'<label>From<input id="creator-from" type="date" value="'+esc(f.from)+'"></label><label>To<input id="creator-to" type="date" value="'+esc(f.to)+'"></label><label>Sort<select id="creator-sort"><option value="newest" '+(f.sort==='newest'?'selected':'')+'>Newest first</option><option value="oldest" '+(f.sort==='oldest'?'selected':'')+'>Oldest first</option></select></label><label>Read status<select id="creator-read"><option value="all" '+(f.read==='all'?'selected':'')+'>All items</option><option value="unread" '+(f.read==='unread'?'selected':'')+'>Unread</option><option value="read" '+(f.read==='read'?'selected':'')+'>Read</option></select></label></div><div class="row"><button type="button" id="creator-apply" class="secondary">Apply filters</button><button type="button" id="creator-reset" class="ghost">Clear filters</button><small>Read labels are kept on this browser only.</small></div></div>'}
function creatorFilterItems(items){const f=creatorViewState,q=f.search.toLowerCase();return items.filter(e=>{const day=creatorDate(e.created_at);return (!q||[e.text,e.mood,creatorKindLabel(e.kind)].some(t=>String(t||'').toLowerCase().includes(q)))&&(!f.mood||e.mood===f.mood)&&(!f.from||day>=f.from)&&(!f.to||day<=f.to)&&(f.read==='all'||wasRead(e)===(f.read==='read'))}).sort((a,b)=>f.sort==='oldest'?new Date(a.created_at)-new Date(b.created_at):new Date(b.created_at)-new Date(a.created_at))}
function bindCreatorFilters(view){const apply=$('#creator-apply');if(!apply)return;apply.onclick=()=>{creatorViewState={search:$('#creator-search').value.trim(),mood:$('#creator-mood')?.value||'',from:$('#creator-from').value,to:$('#creator-to').value,sort:$('#creator-sort').value,read:$('#creator-read').value};if(creatorViewState.from&&creatorViewState.to&&creatorViewState.from>creatorViewState.to){toast('Please choose a valid date range.');return}view()};$('#creator-reset').onclick=()=>{creatorViewState={search:'',mood:'',from:'',to:'',sort:'newest',read:'all'};view()};$('#creator-search').onkeydown=e=>{if(e.key==='Enter')apply.click()}}
async function creator(){
 if(!authenticated()||profile.role!=='creator'||!adminArea){go('creator-login');return}
 const active=page,currentSession=session;
 if(creatorLastPage!==active){creatorLastPage=active;creatorViewState={search:'',mood:'',from:'',to:'',sort:'newest',read:'all'}}
 const head=()=>'<div class="creator-page-head"><div>'+heading(creatorTitles[active]||'Creator studio',creatorDescriptions[active]||'')+'</div><button type="button" class="ghost" id="refresh-creator">↻ Refresh</button></div>';
 shell(head()+'<div class="card">Loading your little studio…</div>');
 let error='',notesError=false,knowledge=[];
 try{
  if(active==='creator-bank'){await loadManagedMessages()}
  else if(active==='creator-knowledge'){knowledge=await api('/rest/v1/knowledge?select=id,source,topics,note&order=source.asc')||[]}
  else if(active==='creator-letters'){letters=await api('/rest/v1/letters?select=*&order=created_at.desc')||[]}
  else{
   const loaded=await Promise.all([api('/rest/v1/entries?shared=eq.true&select=*&order=created_at.desc'),api('/rest/v1/letters?select=*&order=created_at.desc')]);entries=loaded[0]||[];letters=loaded[1]||[];
   try{sharedNotes=await api('/rest/v1/shared_notes?select=*&order=created_at.desc')||[]}catch{sharedNotes=[];notesError=true}
  }
 }catch{error='Could not refresh this section. Please try again.';entries=[];letters=[];sharedNotes=[]}
 if(session!==currentSession||page!==active)return;
 const moments=entries.filter(e=>e.shared&&e.kind==='check'&&e.user_id!==session.user.id);
 const notes=sharedNotes.filter(n=>n.user_id!==session.user.id);
 const all=[...moments,...notes.map(n=>({...n,text:n.body}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const rowFor=(id,kind)=>all.find(e=>e.id===id&&e.kind===kind);
 function bindDetails(){
  document.querySelectorAll('[data-photo]').forEach(img=>api('/storage/v1/object/sign/moments/'+img.dataset.photo,'POST',{expiresIn:60}).then(r=>{if(img.isConnected&&session===currentSession)img.src=cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1'+r.signedURL}).catch(()=>{img.alt='Photo unavailable'}));
  document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=async()=>{
   const e=rowFor(b.dataset.detail,b.dataset.kind);if(!e)return;let img='';
   if(e.photo_path){try{const r=await api('/storage/v1/object/sign/moments/'+e.photo_path,'POST',{expiresIn:60});img='<img class="gallery-full" src="'+esc(cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1'+r.signedURL)+'" alt="Shared snapshot">'}catch{img='<p class="muted">Photo unavailable.</p>'}}
   if(session!==currentSession||page!==active||!b.isConnected)return;markRead(e);view();
   modal(e.mood||creatorKindLabel(e.kind),img+'<p><small>'+esc(creatorKindLabel(e.kind))+' · '+esc(new Date(e.created_at).toLocaleString('en'))+'</small></p><p class="creator-full-text">'+esc(e.text||'')+'</p><p><small>Shared voluntarily by The Painite.</small></p>');
  });
  document.querySelectorAll('[data-read]').forEach(b=>b.onclick=()=>{const e=rowFor(b.dataset.read,b.dataset.kind);if(e){markRead(e,!wasRead(e));view()}});
 }
 function stats(){return '<div class="grid creator-stats">'+[['Shared moments',moments.length,'creator-moments'],['Shared photos',moments.filter(e=>e.photo_path).length,'creator-gallery'],['Shared notes',notes.length,'creator-inbox'],['Personal letters',letters.length,'creator-letters']].map(([label,count,route])=>'<button type="button" class="card creator-stat" data-go="'+route+'"><small>'+label+'</small><h2>'+count+'</h2><span>View details →</span></button>').join('')+'</div>'}
 function view(){
  if(session!==currentSession||page!==active)return;
  let body='',notice=error?'<div class="notice">'+error+'</div>':notesError?'<div class="notice">The shared notes migration is not installed yet, or notes could not be loaded.</div>':'';
  if(active==='creator'){
   body=stats()+'<div class="creator-overview-links grid">'+[['Shared inbox','Read all sent content','creator-inbox'],['Mood tracking','Review shared mood entries','creator-moods'],['Encouragement library','Browse the prepared message categories','creator-bank'],['Nela knowledge','Review source notes','creator-knowledge']].map(x=>card(x[0],x[1],x[2])).join('')+'</div><h2>Recently shared</h2><div class="creator-content-grid">'+(all.length?all.slice(0,6).map(e=>creatorContentCard(e)).join(''):'<div class="card">No shared content yet.</div>')+'</div>';
  }else if(active==='creator-letters'){
   body='<section class="card"><h2>Write a personal letter</h2><form id="letter-form"><div class="field"><label for="title">Letter title</label><input id="title" required maxlength="120"></div><div class="field"><label for="body">Your own words</label><textarea id="body" required maxlength="5000"></textarea></div><button>Publish letter ♡</button></form></section><section class="section"><h2>Published letters ('+letters.length+')</h2><div class="grid">'+(letters.length?letters.map((l,i)=>'<article class="card"><small>'+esc(new Date(l.created_at).toLocaleDateString('en'))+'</small><h3>'+esc(l.title)+'</h3><p class="creator-excerpt">'+esc(l.body)+'</p><div class="row"><button type="button" class="secondary" data-letter-detail="'+i+'">Read</button><button type="button" class="ghost" data-letter-edit="'+i+'">Edit</button><button type="button" class="ghost" data-letter-delete="'+i+'">Delete</button></div></article>').join(''):'<div class="card">No letters yet.</div>')+'</div></section>';
  }else if(active==='creator-bank'){
   body='<div class="card"><h2>All encouragement messages</h2><div class="bank-count"><strong id="bank-total">13,505</strong> messages across 37 categories</div><p>All prepared messages are visible immediately. Search across the complete library, filter by category, or open any message for editing.</p>'+(!managedAvailable?'<div class="notice">Run seed_message_catalog.sql to enable database editing. All original messages remain visible.</div>':'')+'<div class="creator-filter-grid"><label>Collection<select id="bank-group"><option value="all">All collections</option>'+Object.keys(collections).map(k=>'<option value="'+k+'">'+esc(({open:'Open When',joys:'Little Joys',moods:'Daily moods',letters:'Encouragement letters',sections:'Other sections and Nela modes'})[k])+'</option>').join('')+'</select></label><label>Category<select id="bank-category"></select></label><label>Search variant or text<input id="bank-search" type="search" placeholder="Search all messages"></label><label>Status<select id="bank-status"><option value="all">All statuses</option><option value="published">Published</option><option value="hidden">Hidden</option><option value="custom">Custom</option><option value="edited">Edited</option></select></label><label>Rows per page<select id="bank-size"><option value="25">25</option><option value="50" selected>50</option><option value="100">100</option></select></label></div><div class="row"><button type="button" id="bank-create">Create message</button><strong id="bank-summary"></strong></div><div class="grid" id="bank-categories"></div><div class="row"><button type="button" id="bank-prev" class="ghost">Previous</button><small id="bank-page"></small><button type="button" id="bank-next-page" class="ghost">Next</button><label>Page <input type="number" id="bank-jump" min="1" value="1" style="width:85px"></label><button type="button" id="bank-jump-go" class="ghost">Go</button></div></div>';
  }else if(active==='creator-knowledge'){
   body='<div class="card"><h2>Reference notes ('+knowledge.length+')</h2><p>Notes used for knowledge retrieval. These are summaries from the original sources, not automatically generated citations.</p><div class="field"><label for="knowledge-search">Search source or topic</label><input type="search" id="knowledge-search" placeholder="Search books and journals"></div><div id="knowledge-list"></div></div>';
  }else{
   const groups={'creator-inbox':all,'creator-moments':moments,'creator-gallery':moments.filter(e=>e.photo_path),'creator-moods':moments,'creator-diary':notes.filter(n=>n.kind==='diary').map(n=>({...n,text:n.body})),'creator-chat':notes.filter(n=>n.kind==='chat').map(n=>({...n,text:n.body})),'creator-notes':notes.filter(n=>n.kind==='note').map(n=>({...n,text:n.body}))};
   const hasMoods=['creator-inbox','creator-moments','creator-gallery','creator-moods'].includes(active);
   const filtered=creatorFilterItems(groups[active]||[]);
   body=creatorFilters(hasMoods)+'<div class="creator-result-row"><strong>'+filtered.length+' shared items</strong><small>Only content explicitly shared by The Painite.</small></div>';
   if(active==='creator-moods'){
    const total=filtered.filter(e=>e.mood).length;
    body+='<div class="card"><h2>Mood distribution</h2><p class="muted">Based only on '+total+' shared, mood-tagged check-ins.</p>'+moodChoices.map(([m,emoji])=>{const n=filtered.filter(e=>e.mood===m).length;return '<div class="mood-stat"><span>'+emoji+' '+esc(m)+'</span><div class="mood-bar"><div style="width:'+(total?n/total*100:0)+'%"></div></div><strong>'+n+'</strong></div>'}).join('')+'</div>';
   }
   if(active==='creator-gallery'){
    const days=[...new Set(filtered.map(e=>creatorDate(e.created_at)))];
    body+=days.length?days.map(day=>'<section class="section"><h2>'+esc(new Date(day+'T12:00:00').toLocaleDateString('en',{weekday:'long',month:'long',day:'numeric',year:'numeric'}))+'</h2><div class="creator-content-grid">'+filtered.filter(e=>creatorDate(e.created_at)===day).map(e=>creatorContentCard(e,true)).join('')+'</div></section>').join(''):'<div class="card">No shared photos match these filters.</div>';
   }else body+='<div class="creator-content-grid">'+(filtered.length?filtered.map(e=>creatorContentCard(e)).join(''):'<div class="card">No shared content matches these filters.</div>')+'</div>';
  }
  shell(head()+notice+body);
  $('#refresh-creator').onclick=creator;bindCreatorFilters(view);bindDetails();
  if(active==='creator-letters'){
   $('#letter-form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector('button'),l={title:$('#title').value.trim(),body:$('#body').value.trim()};if(!l.title||!l.body)return;b.disabled=true;try{await api('/rest/v1/letters','POST',l,{Prefer:'return=minimal'});toast('Your little letter is published.');creator()}catch(err){toast(err.message);b.disabled=false}};
   document.querySelectorAll('[data-letter-detail]').forEach(b=>b.onclick=()=>{const l=letters[Number(b.dataset.letterDetail)];modal(l.title,'<p class="creator-full-text">'+esc(l.body)+'</p>')});document.querySelectorAll('[data-letter-edit]').forEach(b=>b.onclick=()=>{const l=letters[Number(b.dataset.letterEdit)];modal('Edit personal letter','<form id="edit-letter-form"><div class="field"><label for="edit-letter-title">Title</label><input id="edit-letter-title" required maxlength="120" value="'+esc(l.title)+'"></div><div class="field"><label for="edit-letter-body">Message</label><textarea id="edit-letter-body" required maxlength="5000">'+esc(l.body)+'</textarea></div><button>Save changes</button></form>');$('#edit-letter-form').onsubmit=async e=>{e.preventDefault();try{const changed=await api('/rest/v1/letters?id=eq.'+encodeURIComponent(l.id),'PATCH',{title:$('#edit-letter-title').value.trim(),body:$('#edit-letter-body').value.trim()},{Prefer:'return=representation'});if(!changed?.length)throw Error('No change');document.querySelectorAll('.dialog').forEach(d=>d.remove());creator();toast('Letter updated.')}catch{toast('Could not update letter. Run content_management.sql first.')}}});
   document.querySelectorAll('[data-letter-delete]').forEach(b=>b.onclick=async()=>{const l=letters[Number(b.dataset.letterDelete)];if(!confirm('Permanently delete this published letter?'))return;try{const removed=await api('/rest/v1/letters?id=eq.'+encodeURIComponent(l.id),'DELETE',undefined,{Prefer:'return=representation'});if(!removed?.length)throw Error('Not deleted');creator();toast('Letter deleted.')}catch{toast('Could not delete letter. Run content_management.sql first.')}});

  }
  if(active==='creator-bank')mountBankEditor();
  if(active==='creator-knowledge'){
   function sources(){const q=$('#knowledge-search').value.toLowerCase();$('#knowledge-list').innerHTML=knowledge.filter(k=>[k.source,k.topics,k.note].some(x=>String(x||'').toLowerCase().includes(q))).map(k=>'<article class="creator-entry"><h3>'+esc(k.source)+'</h3><small>'+esc(k.topics)+'</small><p>'+esc(k.note)+'</p></article>').join('')||'<p>No matching reference notes.</p>'}
   $('#knowledge-search').oninput=sources;sources();
  }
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
function gameHttpsUrl(value) {
 try {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
 } catch { return ''; }
}

const gameCoverTypes = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const maxGameCoverSize = 5 * 1024 * 1024;

function gameCoverMime(file) {
 const type = file.type.toLowerCase();
 if (Object.hasOwn(gameCoverTypes, type)) return type;
 if (type && type !== 'application/octet-stream') return '';
 const extension = file.name.split('.').pop().toLowerCase();
 return ({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'})[extension] || '';
}

function gameCoverError(file) {
 if (!gameCoverMime(file)) return 'Choose a JPG, PNG or WebP image. If you selected HEIC, export it as JPG first.';
 if (!file.size || file.size > maxGameCoverSize) return 'Choose a non-empty image no larger than 5 MB.';
 return '';
}

function gameRequestError(error, stage) {
 const status = Number(error.status);
 const code = typeof error.code === 'string' && /^[A-Za-z0-9_]+$/.test(error.code) ? error.code : '';
 const details = status ? ' (HTTP '+status+(code ? ', '+code : '')+')' : '';
 if (status === 401) return 'Your session has expired. Sign in to Creator Studio again.'+details;
 if (status === 403 || code === '42501' || code === 'AccessDenied') return 'Creator access was denied during '+stage+'. Check the Creator role and the policies in games_cover_upload.sql.'+details;
 if (status === 404 || code === 'NoSuchBucket' || code === '42P01' || code === '42703' || code === 'PGRST204' || code === 'PGRST205') return 'Games setup is incomplete. Run games_cover_upload.sql in Supabase SQL Editor, then reload.'+details;
 if (status === 413 || code === 'EntityTooLarge') return 'The cover exceeds the upload limit. Choose an image under 5 MB.'+details;
 if (status === 415 || code === 'InvalidMimeType') return 'Storage rejected the image format. Choose JPG, PNG or WebP.'+details;
 if (status) return 'Could not finish '+stage+'. Try again.'+details;
 if (error instanceof TypeError) return 'Could not reach Supabase during '+stage+'. Check your connection and try again.';
 return error.message || 'Could not finish '+stage+'. Try again.';
}

async function uploadGameCover(file, mime, token, path) {
 const request = new FormData();
 request.append('cacheControl','3600');
 request.append('file',file.type === mime ? file : new Blob([file],{type:mime}),path);
 const response = await fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1/object/game-covers/'+encodeURIComponent(path),{
  method:'POST',
  headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+token,'x-upsert':'false'},
  body:request
 });
 if (response.ok) return;
 const result = await response.json().catch(()=>null);
 const error = Error('Cover upload failed.');
 error.status = Number(result?.statusCode) || response.status;
 error.code = result?.code || result?.error;
 throw error;
}

async function removeGameCover(path, token) {
 if (!path) return;
 try {
  await api('/storage/v1/object/game-covers','DELETE',{prefixes:[path]},{Authorization:'Bearer '+token});
 } catch {
  console.warn('An unused game cover could not be removed.');
 }
}

function gameCard(game, editable) {
 const cover = gameHttpsUrl(game.cover_url);
 const link = gameHttpsUrl(game.game_url);
 const coverImage = game.cover_path
  ? '<img data-game-cover="'+esc(game.cover_path)+'" alt="" hidden loading="lazy" decoding="async" referrerpolicy="no-referrer">'
  : cover ? '<img src="'+esc(cover)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '';
 const gameButton = link ? '<a class="game-play" href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">Play game ↗</a>' : '<span class="muted">Game link unavailable</span>';
 const actions = editable ? '<button type="button" class="secondary" data-game-edit="'+esc(game.id)+'">Edit</button><button type="button" class="ghost" data-game-delete="'+esc(game.id)+'">Delete</button>' : '';
 return '<article class="card game-card"><div class="game-cover"><span aria-hidden="true">🎮</span>'+coverImage+'</div><div class="game-info"><h2>'+esc(game.title)+'</h2><div class="row">'+gameButton+actions+'</div></div></article>';
}

function gameForm(game) {
 return '<form id="game-form" class="card game-form"><h2>'+(game ? 'Edit game' : 'Add a game')+'</h2><div class="field"><label for="game-title">Game title</label><input id="game-title" required maxlength="120" value="'+esc(game?.title || '')+'"></div><div class="field"><label for="game-cover">Upload cover</label><input id="game-cover" type="file" accept="image/jpeg,image/png,image/webp" '+(game ? '' : 'required')+'><small>JPG, PNG or WebP, up to 5 MB.'+(game ? ' Leave empty to keep the current cover.' : '')+'</small><img id="game-cover-preview" class="game-cover-preview" alt="Selected cover preview" hidden></div><div class="field"><label for="game-url">Game access URL</label><input id="game-url" type="url" required maxlength="2048" placeholder="https://…" value="'+esc(game?.game_url || '')+'"></div><div class="row"><button type="submit">'+(game ? 'Save changes' : 'Add game')+'</button>'+(game ? '<button type="button" id="cancel-game-edit" class="ghost">Cancel</button>' : '')+'</div><p class="login-error" id="game-error" role="alert" hidden></p></form>';
}

async function gamesPage(editable = false) {
 const currentSession = session;
 const activePage = page;
 const isCurrent = () => session === currentSession && page === activePage && authenticated();
 const title = editable ? 'Manage games' : 'Games';
 const description = editable ? 'Add a cover, title and access link for each game.' : 'Pick a game and take a little break.';
 shell(heading(title, description)+'<div class="card" role="status">Loading games…</div>');
 let games;
 try {
  games = await api('/rest/v1/games?select=id,title,cover_url,cover_path,game_url&order=created_at.asc,id.asc') || [];
 } catch (failure) {
  if (!isCurrent()) return;
  const message = editable ? gameRequestError(failure,'loading the catalog') : 'Games are unavailable right now. Please try again.';
  shell(heading(title, description)+'<div class="card"><p>'+esc(message)+'</p><button type="button" class="secondary" id="retry-games">Try again</button></div>');
  $('#retry-games').onclick = () => gamesPage(editable);
  return;
 }
 if (!isCurrent()) return;

 function show(game = null) {
  const cards = games.length ? '<div class="game-grid">'+games.map(item=>gameCard(item,editable)).join('')+'</div>' : '<div class="card game-empty"><p>No games have been added yet.</p></div>';
  shell(heading(title,description)+(editable ? gameForm(game) : '')+cards);
  document.querySelectorAll('.game-cover img').forEach(img=>{
   const hideBrokenCover = () => { img.hidden = true; };
   img.addEventListener('error',hideBrokenCover,{once:true});
   const coverPath = img.dataset.gameCover;
   if (coverPath) {
    api('/storage/v1/object/sign/game-covers/'+encodeURIComponent(coverPath),'POST',{expiresIn:3600})
     .then(result=>{
      if (!isCurrent() || !img.isConnected || !result?.signedURL) return;
      img.src=cfg.supabaseUrl.replace(/\/$/,'')+'/storage/v1'+result.signedURL;
      img.hidden=false;
     }).catch(hideBrokenCover);
   } else if (img.complete && !img.naturalWidth) hideBrokenCover();
  });
  if (!editable) return;
  const form = $('#game-form');
  const coverInput = $('#game-cover');
  const preview = $('#game-cover-preview');
  coverInput.onchange = () => {
   const file = coverInput.files[0];
   const error = $('#game-error');
   preview.hidden = true;
   preview.removeAttribute('src');
   const message = file ? gameCoverError(file) : '';
   error.textContent = message;
   error.hidden = !message;
   if (!file || message) return;
   const previewUrl = URL.createObjectURL(file);
   const release = () => URL.revokeObjectURL(previewUrl);
   preview.onload = release;
   preview.onerror = () => { preview.hidden = true; release(); };
   preview.src = previewUrl;
   preview.hidden = false;
  };
  $('#cancel-game-edit')?.addEventListener('click',()=>show());
  document.querySelectorAll('[data-game-edit]').forEach(button=>{
   button.onclick = () => {
    const item = games.find(row=>row.id===button.dataset.gameEdit);
    if (!item) return;
    show(item);
    $('#game-title').focus();
   };
  });
  document.querySelectorAll('[data-game-delete]').forEach(button=>{
   button.onclick = async () => {
    if (!confirm('Remove this game from the catalog?')) return;
    button.disabled = true;
    try {
     const removed = await api('/rest/v1/games?id=eq.'+encodeURIComponent(button.dataset.gameDelete),'DELETE',undefined,{Prefer:'return=representation'});
     if (!removed?.length) throw Error('Game could not be removed.');
     await removeGameCover(removed[0].cover_path, currentSession.access_token);
     if (isCurrent()) { toast('Game removed.'); gamesPage(true); }
    } catch {
     if (isCurrent()) { toast('Could not remove the game. Please try again.'); button.disabled = false; }
    }
   };
  });
  form.onsubmit = async event => {
   event.preventDefault();
   const error = $('#game-error');
   const button = form.querySelector('button[type="submit"]');
   const titleValue = $('#game-title').value.trim();
   const file = coverInput.files[0];
   const link = gameHttpsUrl($('#game-url').value);
   const coverError = file ? gameCoverError(file) : !game ? 'Choose a cover image.' : '';
   if (!titleValue || !link || link.length > 2048 || coverError) {
    error.textContent = coverError || 'Enter a title and valid HTTPS game link.';
    error.hidden = false;
    return;
   }
   error.hidden = true;
   button.disabled = true;
   const token = currentSession.access_token;
   let uploadedPath = '';
   let submitted = false;
   let stage = 'saving the game';
   const originalLabel = button.textContent;
   try {
    const fields = {title:titleValue, game_url:link};
    if (file) {
     stage = 'uploading the cover';
     button.textContent = 'Uploading cover…';
     const mime = gameCoverMime(file);
     uploadedPath = entryId()+'.'+gameCoverTypes[mime];
     await uploadGameCover(file, mime, token, uploadedPath);
     fields.cover_path = uploadedPath;
     fields.cover_url = null;
    }
    if (!isCurrent()) return;
    let path = '/rest/v1/games';
    if (game) {
     path += '?id=eq.'+encodeURIComponent(game.id);
     if (file) path += game.cover_path ? '&cover_path=eq.'+encodeURIComponent(game.cover_path) : '&cover_path=is.null';
    }
    stage = 'saving the game';
    button.textContent = 'Saving game…';
    submitted = true;
    const saved = await api(path,game ? 'PATCH' : 'POST',fields,{Prefer:'return=representation'});
    if (!saved?.length) {
     submitted = false;
     throw Error('This game changed. Refresh the catalog and try again.');
    }
    if (file && game?.cover_path) await removeGameCover(game.cover_path, token);
    if (isCurrent()) { toast(game ? 'Game updated.' : 'Game added.'); gamesPage(true); }
   } catch (failure) {
    // Keep an uploaded cover if the database response was interrupted and the save might have committed.
    if (uploadedPath && submitted && failure.status >= 400 && failure.status < 500) submitted = false;
    if (isCurrent() && form.isConnected) {
     error.textContent = gameRequestError(failure,stage);
     button.textContent = originalLabel;
     error.hidden = false;
     button.disabled = false;
    }
   } finally {
    if (uploadedPath && !submitted) await removeGameCover(uploadedPath, token);
   }
  };
 }
 show();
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
  if(page==='creator-games')return gamesPage(true);
  if(!creatorRoutes.has(page))return go('creator');
  return creator();
 }
 if(page==='welcome')return welcome();
 if(page==='creator'||page==='creator-login'||page.startsWith('creator-'))return go(authenticated()&&profile.role==='recipient'?'home':'login');
 if(page==='login'){
  if(authenticated()&&profile.role==='recipient')return go(firstNoteSeen()?'home':'first-letter');
  if(session)clearSession();
  return login('recipient');
 }
 if(!authenticated()||profile.role!=='recipient'){clearSession();return go('login')}
 return ({home,'first-letter':firstLetter,check,letters:()=>letterPage(),open:()=>letterPage(true),nela,journal,'shared-notes':sharedNotesPage,memories:()=>memories(),journey:()=>memories(true),joys,games:()=>gamesPage(),settings}[page]||home)()
}
window.addEventListener('hashchange',render);render();let lastDay=localDay();function updateClock(){if(page==='home')refreshGreeting();const day=localDay();if(day!==lastDay){lastDay=day;if(authenticated()&&['open','joys'].includes(page))dailyPage(page==='open'?'open':'joys')}}setInterval(updateClock,1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClock()});if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register(assetRoot+'sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
