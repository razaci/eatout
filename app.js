'use strict'
const $=id=>document.getElementById(id)
const money=c=>'$'+(c/100).toFixed(2)
const round=n=>Math.round(n*100)/100
const dateKey=d=>[String(d.getFullYear()).padStart(4,'0'),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const dateOf=s=>new Date(s+'T12:00:00')
const offset=(s,n)=>{let d=dateOf(s);d.setDate(d.getDate()+n);return dateKey(d)}
const key='eatout.v2'
let db={entries:[],people:['Me'],goals:{},stars:[]},person=0,selected=dateKey(new Date()),page=0,editing=null,pin=null,photo=null,near=null,map=null
try{
 const raw=localStorage.getItem(key)
 if(raw) db=JSON.parse(raw)
 else db.entries=JSON.parse(localStorage.getItem('eatout.v1')||'[]').map(x=>({...x,p:0,kind:'Dining out'}))
 person=Number(localStorage.getItem('diner'))||0
 if(!db.people[person]) person=0
 document.body.classList.toggle('dark',localStorage.getItem('theme')==='dark')
}catch{$('warning').hidden=false}
const mine=()=>db.entries.filter(x=>x.p===person)
const sum=(arr,fn)=>round(arr.reduce((s,x)=>s+(fn(x)||0),0))
const cost=a=>sum(a,x=>x.cost)
const kcal=a=>sum(a,x=>x.calories)/100
const macros=a=>['Protein','Carbs','Fat','Sodium'].map((v,i)=>v+' '+sum(a,x=>x.m?.[i])+(i===3?' mg':' g')).join(' · ')
const signature=x=>JSON.stringify([x.name,x.cost,x.calories,x.place||'',x.kind,x.m||[],x.p])
const unique=a=>{const seen=new Set();return a.filter(x=>{const k=signature(x);if(seen.has(k))return false;seen.add(k);return true})}
const targets=()=>db.goals[person]||[]
function node(parent,tag,text='',cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el
}
function btn(parent,text,fn,cls='compact'){
 const el=node(parent,'button',text,cls);el.onclick=fn;return el
}
let timer
function notice(t){
 $('notice').textContent=t;$('notice').hidden=false;clearTimeout(timer)
 timer=setTimeout(()=>$('notice').hidden=true,5200)
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(db));localStorage.removeItem('eatout.v1');pruneImages();$('warning').hidden=true}catch{$('warning').hidden=false}
 render()
}
function tab(i){
 page=i
 document.querySelectorAll('article').forEach((a,j)=>a.hidden=i!==j)
 Array.from($('tabs').children).forEach((el,j)=>el.classList.toggle('active',i===j))
 render()
}
Array.from($('tabs').children).forEach((el,j)=>el.onclick=()=>tab(j))
$('theme').onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('theme',document.body.classList.contains('dark')?'dark':'light')}
function changeDate(s){
 if(!/^\d{4}-\d\d-\d\d$/.test(s)||s.startsWith('0000'))return
 if(editing) reset()
 selected=s;render()
}
$('day').onchange=e=>{if(e.target.validity.valid&&e.target.value)changeDate(e.target.value);else render()}
$('prev').onclick=()=>changeDate(offset(selected,-1))
$('next').onclick=()=>changeDate(offset(selected,1))
$('today').onclick=()=>changeDate(dateKey(new Date()))
function changePerson(i){
 person=i;reset();near=null;$('nearby').replaceChildren();localStorage.setItem('diner',i);render()
}
$('who').onchange=e=>changePerson(e.target.selectedIndex)
function personAction(rename){
 const name=$('person').value.trim()
 if(!name||db.people.includes(name))return notice('Choose a new, unique name.')
 if(rename) db.people[person]=name
 else db.people.push(name)
 $('person').value='';changePerson(rename?person:db.people.length-1);save()
}
$('addPerson').onclick=()=>personAction(false)
$('rename').onclick=()=>personAction(true)
$('goals').onsubmit=e=>{
 e.preventDefault();db.goals[person]=Array.from({length:8},(_,i)=>Number($('g'+i).value));save();notice('Targets saved.')
}
function setPin(v){
 pin=v;$('coords').textContent=v?v.map(n=>n.toFixed(4)).join(', '):''
 $('unpin').hidden=!v
}
function locate(fn){
 if(!navigator.geolocation)return notice('Location is unavailable.')
 navigator.geolocation.getCurrentPosition(p=>fn([p.coords.latitude,p.coords.longitude]),()=>notice('Could not locate you. Check location permissions.'),{timeout:12000})
}
$('pin').onclick=()=>locate(setPin)
$('unpin').onclick=()=>setPin(null)
function reset(){
 editing=null;$('entry').reset();$('food').setCustomValidity('');$('more').open=false
 $('cancel').hidden=true;$('submit').textContent='＋ Add entry';setPin(null);clearPhoto()
}
$('cancel').onclick=reset
function fill(x,edit=false){
 reset();editing=edit?x:null
 $('food').value=x.name;$('price').value=x.cost==null?'':x.cost/100;$('cal').value=x.calories/100
 $('place').value=x.place||'';$('kind').value=x.kind||'Dining out'
 for(let i=0;i<4;i++)$('m'+i).value=x.m?.[i]??''
 for(let i=0;i<3;i++)$('r'+i).value=x.r?.[i]||''
 setPin(x.pin);$('more').open=true;$('cancel').hidden=false
 if(edit){$('submit').textContent='Save changes';photo=x.photo}
 tab(0);$('food').focus();$('entry').scrollIntoView({block:'center'})
}
$('food').oninput=()=>$('food').setCustomValidity('')
$('entry').onsubmit=async e=>{
 e.preventDefault()
 const name=$('food').value.trim()
 if(!name){$('food').setCustomValidity('Enter a food or drink.');$('food').reportValidity();return}
 const item={name,p:person,date:selected,cost:Math.round($('price').value*100),calories:Math.round($('cal').value*100),
 priced:!!$('price').value,counted:!!$('cal').value,kind:$('kind').value,place:$('place').value.trim(),pin,
 m:Array.from({length:4},(_,i)=>$('m'+i).value?Number($('m'+i).value):null),r:Array.from({length:3},(_,i)=>Number($('r'+i).value))}
 if(photo)item.photo=photo
 if(editing)db.entries[db.entries.indexOf(editing)]=item
 else db.entries.unshift(item)
 reset();save();celebrate();notice('Saved to '+selected)
}
function celebrate(){
 const el=document.querySelector('.hero')
 el.classList.add('party');setTimeout(()=>el.classList.remove('party'),600)
}
function repeat(x){
 db.entries.unshift({...x,date:selected,p:person});save();celebrate();notice(x.name+' added to '+selected)
}
const desc=x=>(x.priced===false?'Price unknown':money(x.cost))+' · '+(x.counted===false?'Calories unknown':x.calories/100+' kcal')
function render(){
 $('day').value=selected
 $('who').replaceChildren();db.people.forEach(n=>node($('who'),'option',n));$('who').selectedIndex=person
 const today=selected===dateKey(new Date())
 $('today').hidden=today
 $('dateTitle').textContent=(today?'Today, ':'')+dateOf(selected).toLocaleDateString('en-US',{month:'short',day:'numeric',weekday:today?undefined:'short'})
 if(page===1)return insights()
 if(page===2)return discover()
 if(page===3){for(let i=0;i<8;i++)$('g'+i).value=targets()[i]||'';return}
 const all=mine(),a=all.filter(x=>x.date===selected),g=targets()
 $('spent').textContent=money(cost(a));$('total').textContent=round(kcal(a)).toLocaleString('en-US')
 for(const [id,val,max] of [['cashMeter',cost(a)/100,g[0]],['calMeter',kcal(a),g[3]]]){
 const el=$(id);el.hidden=!max;el.max=max||1;el.value=val
 }
 $('remaining').textContent=balance(a)
 $('macros').textContent=a.length?macros(a)+' • recorded amounts':''
 $('list').replaceChildren();$('recent').replaceChildren();$('places').replaceChildren()
 for(const name of new Set(all.map(x=>x.place).filter(Boolean)))node($('places'),'option',name)
 if(!a.length)node($('list'),'p','No entries for this day yet.','empty')
 for(const x of a){
 const row=node($('list'),'div','','row')
 if(x.photo)showPhoto(row,x.photo)
 const info=node(row,'div')
 node(info,'b',x.name);node(info,'p',[x.place||x.kind,desc(x)].join(' · '))
 const unit=[]
 if(x.calories&&x.priced!==false)unit.push(money(x.cost*10000/x.calories)+'/100 kcal')
 if(x.m?.[0]&&x.priced!==false)unit.push(money(x.cost/x.m[0])+'/g protein')
 if(unit.length)node(info,'p',unit.join(' • '),'sub')
 const idx=db.stars.findIndex(y=>signature(y)===signature(x))
 const actions=node(row,'span','','flex')
 btn(actions,idx<0?'☆':'★',()=>{if(idx<0)db.stars.unshift(x);else db.stars.splice(idx,1);save()}).ariaLabel='Toggle favourite '+x.name
 btn(actions,'Edit',()=>fill(x,true))
 btn(actions,'×',()=>{db.entries.splice(db.entries.indexOf(x),1);if(x===editing)reset();save()}).ariaLabel='Delete '+x.name
 }
 const fav=db.stars.filter(x=>x.p===person)
 const picks=unique([...fav,...all])
 if(!picks.length)node($('recent'),'p','Your first meal will appear here.','empty')
 for(const x of picks){
 const b=btn($('recent'),(fav.includes(x)?'★ ':'')+x.name,()=>repeat(x),'repeat')
 node(b,'small',[x.place,desc(x)].filter(Boolean).join(' · '))
 if(fav.includes(x))btn($('recent'),'Remove favourite',()=>{db.stars.splice(db.stars.indexOf(x),1);save()})
 }
}
function balance(a){
 const g=targets(),cash=Math.round(g[0]*100)-cost(a),cal=round(g[3]-kcal(a))
 return [g[0]?money(Math.abs(cash))+(cash<0?' over':' left'):'',g[3]?Math.abs(cal)+' kcal '+(cal<0?'over':'left'):''].filter(Boolean).join(' · ')||'Set daily targets in Goals & sync.'
}

function insights(){
 const family=$('scope').selectedIndex,monthly=$('period').selectedIndex,metric=$('metric').selectedIndex
 const all=family?db.entries:mine(),g=family?[]:targets()
 const start=selected.slice(0,8)+'01',d=dateOf(start)
 d.setMonth(d.getMonth()+1);d.setDate(0)
 const days=d.getDate(),m=all.filter(x=>x.date.slice(0,7)===start.slice(0,7))
 const monday=offset(selected,-((dateOf(selected).getDay()+6)%7))
 const week=all.filter(x=>x.date>=monday&&x.date<=offset(monday,6)),a=monthly?m:week,today=all.filter(x=>x.date===selected)
 const rings=$('rings');rings.replaceChildren()
 const row=node(rings,'div','','trio rings')
 for(const [label,n,target,color] of [['Daily spend',cost(today)/100,g[0],'#ff623f'],['Daily kcal',kcal(today),g[3],'#48c087'],[monthly?'Month $':'Week $',cost(a)/100,g[monthly?2:1],'#6873f4']]){
 const cell=node(row,'div'),ring=node(cell,'div','','ring'),pct=Math.round(n/target*100)
 ring.style.setProperty('--pct',(target?Math.min(100,pct):0)+'%');ring.style.setProperty('--color',color)
 node(ring,'b',target?pct+'%':round(n))
 node(cell,'small',label);node(cell,'p',round(n)+(target?' / '+target:''))
 }
 node(rings,'p',macros(today)+' today','sub')
 if(!family)for(let i=0;i<4;i++)if(g[i+4]){
 const t=sum(today,x=>x.m?.[i])
 node(rings,'p',['Protein','Carbs','Fat','Sodium'][i]+' '+t+' / '+g[i+4]+(i===3?' mg':' g'))
 const meter=node(rings,'meter');meter.max=g[i+4];meter.value=t
 }
 node(rings,'hr')
 const values=Array.from({length:monthly?days:7},(_,i)=>{
 const date=offset(monthly?start:monday,i),b=a.filter(x=>x.date===date)
 return {date,n:[cost(b)/100,kcal(b),sum(b,x=>x.m?.[0])][metric]}
 })
 const max=Math.max(1,...values.map(v=>v.n))
 $('bars').replaceChildren()
 const openDay=s=>{changeDate(s);tab(0)}
 values.forEach(({date,n},i)=>{
 const el=btn($('bars'),'',()=>openDay(date))
 el.title=date+' • '+[money(n*100),round(n)+' kcal',n+' g'][metric];el.ariaLabel=el.title
 el.onfocus=el.onmouseenter=()=>$('summary').textContent=el.title
 node(el,'i').style.height=(n/max*78+2)+'%'
 node(el,'span',monthly?(i%5?'':i+1):'MTWTFSS'[i])
 })
 $('summary').textContent=values[0].date+' – '+values.at(-1).date+' • '+money(cost(a))+' · '+round(kcal(a))+' kcal'
 const box=$('analysis');box.replaceChildren()
 const home=a.filter(x=>x.kind==='Home')
 node(box,'p','Dining out '+money(cost(a)-cost(home))+' • Home '+money(cost(home)))
 const dates=new Set(a.map(x=>x.date))
 if(dates.size)node(box,'p','Annual estimate '+money(cost(a)*365/dates.size)+' at this period’s average per logged day ('+dates.size+' days).','sub')
 if(family)db.people.forEach((name,i)=>node(box,'p',name+' · '+money(cost(a.filter(x=>x.p===i)))))
 $('monthName').textContent=dateOf(start).toLocaleDateString('en-US',{month:'long',year:'numeric'})
 const heat=$('heat');heat.replaceChildren()
 for(const s of 'MTWTFSS')node(heat,'p',s)
 const high=Math.max(1,...Array.from({length:days},(_,i)=>cost(m.filter(y=>y.date===offset(start,i)))))
 for(let i=0;i<days;i++){
 const date=offset(start,i),b=m.filter(x=>x.date===date),el=btn(heat,i+1,()=>openDay(date),b.length?'hit':'')
 el.style.setProperty('--a',.18+.78*cost(b)/high);el.title=date+' '+money(cost(b))
 if(!i)el.style.gridColumnStart=(dateOf(start).getDay()+6)%7+1
 if(selected===date)el.style.outline='2px solid'
 }
 const ranks=$('ranking');ranks.replaceChildren()
 const groups=[...new Set(a.map(x=>x.place).filter(Boolean))].map(name=>{
 const items=a.filter(x=>x.place===name),rated=items.filter(x=>x.r?.[2]),known=items.filter(x=>x.priced!==false&&x.calories)
 return {name,items,rating:rated.length?round(sum(rated,x=>x.r[2])/rated.length):0,unit:known.length?cost(known)*100/kcal(known):Infinity}
 }).sort((x,y)=>y.rating-x.rating||x.unit-y.unit)
 node(ranks,'p','By value rating, then lowest cost per 100 kcal for the selected period.','sub')
 for(const x of groups)node(ranks,'p',x.name+' · '+(x.rating?x.rating+'/5':'Unrated')+(isFinite(x.unit)?' · '+money(x.unit)+'/100 kcal':'')+' · '+x.items.length+' items')
 if(!groups.length)node(ranks,'p','Add a restaurant with your next meal to compare places.')
 const w=$('wrapped');w.replaceChildren()
 const count=new Map()
 m.forEach(x=>count.set(x.name,(count.get(x.name)||0)+1))
 const top=[...count].sort((x,y)=>y[1]-x[1])[0]
 const badges=[['First bite',m.length],['Regular',new Set(m.map(x=>x.date)).size>=7],['Explorer',new Set(m.map(x=>x.place).filter(Boolean)).size>=3],['Home chef',m.filter(x=>x.kind==='Home').length>=5]]
 w.innerHTML='<svg viewBox="0 0 120 110" stroke="#201d19" stroke-width="4" stroke-linecap="round"><path fill="#ff7048" d="M55 28C-7 5-2 103 52 98C105 114 136 15 68 27Z"/><path fill="#54b580" d="M61 34Q32 21 30 6Q66 2 61 34L86 9"/><path d="M32 57l11-4m32 1v8M48 71q9 12 20-1" fill="none"/></svg>'
 node(w,'small',$('monthName').textContent);node(w,'h2','Eatout Wrapped')
 node(w,'p',m.length+' entries • '+money(cost(m))+' • '+round(kcal(m))+' kcal')
 if(top)node(w,'p','Most logged: '+top[0]+' × '+top[1])
 node(w,'h3','Monthly badges')
 const shelf=node(w,'div');shelf.id='badges'
 const shapes=[
 '<path fill="#ff996e" d="M14 55Q50 3 86 55L50 88Z"/><path fill="#ffe48a" d="M17 55H83L50 88Z"/><path d="M11 54Q50-4 89 54" fill="none" stroke="#b45d21" stroke-width="10"/>',
 '<path fill="none" d="M74 36Q106 40 74 62"/><path fill="#a4e3c4" d="M15 31H77Q77 87 46 87T15 31Z"/><path d="M34 23l-4-9m20 9 5-11"/>',
 '<path fill="#fff9eb" d="M12 69L36 22Q50 4 64 22L88 69Q91 83 75 83H25Q9 83 12 69Z"/><path fill="#427658" d="M35 65H65V83H35Z"/>',
 '<path fill="white" d="M12 52Q-1 22 39 22Q83-1 88 48T53 86Q8 96 12 52Z"/><circle fill="#ffa82a" cx="50" cy="50" r="29"/>']
 badges.forEach(([name,unlocked],i)=>{
 const badge=node(shelf,'div','',unlocked?'':'locked')
 badge.innerHTML='<svg viewBox="0 0 100 100" stroke="#201d19" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">'+shapes[i]+'<path d="M38 43v6m21-6v6M44 53q5 7 10 0" fill="none"/></svg>'
 node(badge,'span',(unlocked?'★ ':'☆ ')+name)
 })
 const gallery=$('gallery');gallery.replaceChildren()
 for(const x of a.filter(x=>x.photo)){
 const b=btn(gallery,'',()=>openDay(x.date));showPhoto(b,x.photo);node(b,'span',x.name)
 }
 node(w,'p','Log once, log on seven days, visit three places or record five home meals.')
}
for(const id of ['period','scope','metric'])$(id).onchange=insights
function distance(x){
 const rad=Math.PI/180
 const [a,b]=near,[c,d]=x.pin
 return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin((a-c)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((b-d)*rad/2)**2)))
}
$('menuBtn').onclick=()=>{tab(2);$('query').focus()}
$('query').oninput=search
function search(){
 const q=$('query').value.toLowerCase().replace(/[^a-z0-9 ]/g,'').split(/\s+/)
 const items=[...unique([...mine(),...db.stars.filter(x=>x.p===person)]),...menus].filter(x=>{
 const s=(x.name+' '+(x.place||'')).toLowerCase().replace(/[^a-z0-9 ]/g,'')
 return q.every(t=>s.includes(t))
 })
 const box=$('results');box.replaceChildren()
 let i=0
 function more(){
 for(const x of items.slice(i,i+6)){
 const row=node(box,'div','','row'),info=node(row,'div')
 node(info,'b',x.name);node(info,'p',(x.place||x.kind)+' · '+(x.cost==null?x.calories/100+' kcal':desc(x)))
 node(info,'p',x.m?.map((v,i)=>['P ','C ','F ','Na '][i]+(v??'—')+(i===3?'mg':'g')).join(' · ')||'','sub')
 btn(row,'Use',()=>fill(x))
 }
 i+=6
 if(i<items.length){const b=btn(box,'Show more',()=>{b.remove();more()})}
 }
 more();if(!items.length)node(box,'p','No results. Try a shorter name.')
}
function discover(){
 search()
 const a=mine(),today=a.filter(x=>x.date===selected),g=targets()
 $('allow').textContent=balance(today)+' Based on your recorded meals and prices.'
 const box=$('matches');box.replaceChildren()
 const choices=unique([...a,...db.stars.filter(x=>x.p===person)]).filter(x=>x.kind!=='Home'&&x.priced!==false&&x.counted!==false&&x.calories>0&&cost(today)+x.cost<=Math.round(g[0]*100)&&kcal(today)+x.calories/100<=g[3]&&(!near||x.pin&&distance(x)<=5)).sort((x,y)=>near?distance(x)-distance(y):x.cost-y.cost)
 if(!g[0]||!g[3])node(box,'p','Set daily spending and calorie goals to get matches.')
 else if(!choices.length)node(box,'p','No matching meals. Log meals with prices and calories, and add pins for nearby results.')
 else for(const x of choices.slice(0,5)){
 const row=node(box,'div','','row');node(row,'div',[x.name,x.place,desc(x),near?round(distance(x))+' km':''].filter(Boolean).join(' · '));btn(row,'Log',()=>repeat(x))
 }
 if(map){map.remove();map=null}
 $('map').hidden=true
 $('history').replaceChildren()
 for(const x of a.filter(x=>x.place||x.pin)){
 const row=node($('history'),'div','','row')
 node(row,'div',[x.place,x.name,x.date,x.r?.some(Boolean)?'Taste / price / value: '+x.r.map(n=>n||'–').join(' / '):''].filter(Boolean).join(' · '))
 if(x.pin){const link=node(row,'a','Map');link.href='https://www.openstreetmap.org/?mlat='+x.pin[0]+'&mlon='+x.pin[1];link.target='_blank';link.rel='noreferrer'}
 }
}
$('locate').onclick=()=>locate(v=>{near=v;discover()})
$('anywhere').onclick=()=>{near=null;discover()}
