function library(url){
 return new Promise((resolve,reject)=>{
 const el=document.createElement('script')
 el.src=url;el.onload=resolve;el.onerror=reject;document.head.append(el)
 })
}
$('showMap').onclick=async()=>{
 const items=mine().filter(x=>x.pin)
 if(!items.length)return notice('Add a location pin to a meal first.')
 try{
 if(!window.L){
 const css=document.createElement('link');css.rel='stylesheet';css.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';document.head.append(css)
 await library('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js')
 }
 if(map)map.remove()
 $('map').hidden=false
 map=L.map('map').fitBounds(items.map(x=>x.pin),{maxZoom:15,padding:[25,25]})
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map)
 for(const x of items){
 const popup=document.createElement('div');popup.textContent=[x.place,x.name,x.date].filter(Boolean).join(' · ')
 L.circleMarker(x.pin,{radius:9,color:'#201d19',fillColor:'#ff623f',fillOpacity:1}).addTo(map).bindPopup(popup)
 }
 }catch{notice('Map unavailable. Use the individual map links instead.')}
}
function pruneImages(){
 try{
 const open=indexedDB.open('eatout-images',1)
 open.onupgradeneeded=()=>open.result.createObjectStore('images')
 open.onsuccess=()=>{
 const connection=open.result
 const store=connection.transaction('images','readwrite').objectStore('images')
 const keep=new Set([photo,...db.entries.map(x=>x.photo),...db.stars.map(x=>x.photo)])
 const keys=store.getAllKeys()
 keys.onsuccess=()=>{for(const id of keys.result)if(!keep.has(id))store.delete(id)}
 connection.close()
 }
 }catch{}
}
function photos(id,blob){
 return new Promise((resolve,reject)=>{
 const open=indexedDB.open('eatout-images',1)
 open.onupgradeneeded=()=>open.result.createObjectStore('images')
 open.onerror=reject
 open.onsuccess=()=>{
 const db=open.result,tx=db.transaction('images',blob?'readwrite':'readonly'),store=tx.objectStore('images')
 const req=blob?store.put(blob,id):store.get(id)
 tx.oncomplete=()=>{db.close();resolve(req.result)}
 tx.onabort=reject
 }
 })
}
async function showPhoto(row,id){
 try{
 const blob=await photos(id)
 if(!blob){if(row.parentElement?.id==="gallery")row.remove();return}
 const img=node(row,'img');img.width=68;img.height=68;img.alt='Meal';img.src=URL.createObjectURL(blob);img.onload=()=>URL.revokeObjectURL(img.src)
 }catch{}
}
let mode,run=0,classifier
function clearPhoto(){
 run++;photo=null;$('media').hidden=true;$('preview').removeAttribute('src');$('choices').replaceChildren();$('progress').textContent=''
}
$('clearPhoto').onclick=clearPhoto
$('photoBtn').onclick=()=>{mode='meal';$('upload').click()}
$('scanBtn').onclick=()=>{mode='receipt';$('upload').click()}
function receiptRows(text){
 return text.split(/\r?\n/).map(s=>s.trim().match(/^(.+?)\s+\$?([0-9]+[.,][0-9]{2})\s*[A-Za-z]?$/)).filter(Boolean)
 .filter(m=>!/(tax|sub.?total|change|balance|visa|mastercard|cash|debit|credit|paid|tender)/i.test(m[1]))
 .map(m=>({name:m[1].trim(),cost:Math.round(Number(m[2].replace(',','.'))*100)}))
}
async function scan(canvas,token){
 $('progress').textContent='Reading receipt on this device. First use downloads the English reader…'
 if(!window.Tesseract)await library('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js')
 const worker=await Tesseract.createWorker('eng')
 let result
 try{result=await worker.recognize(canvas)}finally{await worker.terminate()}
 if(token!==run)return
 const rows=receiptRows(result.data.text)
 $('progress').textContent=rows.length?'Choose a line and check its price. Totals may include tax.':'No prices found. Try a clearer photo or enter manually.'
 for(const x of rows)btn($('choices'),x.name+' '+money(x.cost),()=>{
 $('food').value=x.name;$('price').value=x.cost/100;$('food').focus()
 })
}
function estimate(label){
 const name=label.replaceAll('_',' ')
 const known=mine().find(x=>x.name.toLowerCase()===name&&x.calories)
 if(known)return [name,known.calories/100,...(known.m||[]),'your previous entry']
 // Broad serving templates, not a measurement or a nutrient database.
 const templates=[
 [/miso|soup|broth/,[150,7,16,6,900],'one bowl of soup'],
 [/salad|edamame|seaweed/,[200,7,16,12,350],'one side salad'],
 [/cake|pie|cream|chocolate|donut|waffle|pancake|pudding|tiramisu|cannoli|baklava|churro|macaron$|macarons|brulee|panna cotta|beignet|yogurt|toast/,[330,5,46,14,240],'one dessert serving'],
 [/pizza/,[285,12,36,10,640],'one pizza slice'],
 [/hamburger|sandwich|burrito|hot dog|croque/,[500,24,46,24,1050],'one sandwich-sized meal'],
 [/steak|prime rib|filet|chop|duck|ribs|salmon|chicken wings/,[390,36,5,25,550],'one meat entrée'],
 [/sushi|sashimi|oyster|tartare|ceviche|scallop|carpaccio/,[210,18,20,6,450],'one small seafood plate'],
 [/fries|guacamole|hummus|onion rings|garlic bread|samosa|bruschetta|falafel|dumpling|gyoza|rolls/,[300,7,34,15,500],'one side portion'],
 [/./,[550,22,66,22,1000],'one mixed entrée']]
 const [,numbers,portion]=templates.find(([pattern])=>pattern.test(name))
 return [name,...numbers,portion]
}
async function classify(canvas,token){
 $('progress').textContent='Downloading the food model on first use (tens of MB). The photo stays on this device…'
 if(!classifier){
 const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2')
 env.allowLocalModels=false
 env.backends.onnx.wasm.numThreads=1
 classifier=await pipeline('image-classification','onnx-community/swin-finetuned-food101-ONNX',{dtype:'q8',device:'wasm'})
 }
 const predictions=await classifier(canvas.toDataURL('image/jpeg'),{top_k:3})
 if(token!==run)return
 $('progress').textContent='Choose a guess only if it matches. Scores show model confidence. Portion size and ingredients cannot be measured from the photo.'
 for(const p of predictions){
 const [name,k,...values]=estimate(p.label),source=values.pop()
 btn($('choices'),name+' ('+Math.round(p.score*100)+'%) · '+k+' kcal',()=>{
 $('food').value=name;$('cal').value=k
 for(let i=0;i<4;i++)$('m'+i).value=values[i]??''
 $('more').open=true;$('progress').textContent='Rough estimate using '+source+'. Check all amounts before saving.'
 })
 }
}
$('upload').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 clearPhoto();const token=run
 $('media').hidden=false
 try{
 const img=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),scale=Math.min(1,(mode==='meal'?850:1900)/Math.max(img.width,img.height))
 canvas.width=img.width*scale;canvas.height=img.height*scale;canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close()
 if(token!==run)return
 $('preview').src=canvas.toDataURL('image/jpeg',.83)
 if(mode==='receipt')return await scan(canvas,token)
 const id=crypto.randomUUID()
 await photos(id,await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.83)))
 if(token!==run)return
 photo=id
 $('progress').textContent='Photo attached locally. Optional recognition downloads a food model.'
 btn($('choices'),'Estimate nutrition',async()=>{
 $('choices').replaceChildren()
 try{await classify(canvas,token)}catch{if(token===run)$('progress').textContent='Recognition unavailable. Enter the meal manually. Your photo is attached.'}
 })
 }catch{if(token===run)$('progress').textContent='Could not process this image. Check the connection or try another file.'}
}
function download(file,type,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('csv').onclick=()=>{
 const rows=[['Date','Diner','Meal','Restaurant','Type','Cost USD','Calories','Protein g','Carbs g','Fat g','Sodium mg','Taste','Price','Value']]
 for(const x of db.entries)rows.push([x.date,db.people[x.p],x.name,x.place,x.kind,x.priced===false?'':x.cost/100,x.counted===false?'':x.calories/100,...(x.m||Array(4).fill('')),...(x.r||Array(3).fill(''))])
 const quote=v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 download('eatout.csv','text/csv','\ufeff'+rows.map(row=>row.map(quote).join(',')).join('\r\n'))
}
$('backup').onclick=()=>download('eatout.json','application/json',JSON.stringify(db))
$('restore').onclick=()=>$('importFile').click()
function replaceDiary(v){
 const valid=n=>Number.isFinite(n)&&n>=0&&n<1e10
 if(!Array.isArray(v.people)||!v.people.length||!v.people.every(n=>typeof n==='string'&&n.length<=24)||
 !v.goals||!Object.values(v.goals).every(a=>Array.isArray(a)&&a.every(valid))||
 ![v.entries,v.stars].every(a=>Array.isArray(a)&&a.every(x=>typeof x.name==='string'&&Number.isInteger(x.p)&&v.people[x.p]&&valid(x.cost)&&valid(x.calories)&&
 /^\d{4}-\d\d-\d\d$/.test(x.date)&&(!x.pin||(Array.isArray(x.pin)&&x.pin.length===2&&x.pin.every(Number.isFinite)))&&
 (!x.m||Array.isArray(x.m)&&x.m.every(n=>n===null||valid(n)))&&(!x.r||Array.isArray(x.r)&&x.r.every(valid)))))throw Error('Invalid diary')
 if(!confirm('Replace all local diners and entries with this diary? Export a backup first if needed.'))return false
 localStorage.setItem(key,JSON.stringify(v));db=v;changePerson(0);pruneImages();notice('Diary restored.');return true
}
$('importFile').onchange=async e=>{
 try{replaceDiary(JSON.parse(await e.target.files[0].text()))}catch{notice('Cannot restore this file. Check the backup and available storage.')}
 e.target.value=''
}
let installPrompt
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e})
$('install').onclick=async()=>{
 if(!installPrompt)return notice('Use your browser menu or Share → Add to Home Screen if supported.')
 await installPrompt.prompt();installPrompt=null
}
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('offline').textContent='Diary available offline').catch(()=>notice('Offline setup unavailable.'))
}

// Set only a public project URL and publishable key after applying setup.sql.
const cloud={url:'',key:''}
let session=null,version=null
$('cloudState').textContent=cloud.url?'Manual sync includes every diner and location pin. Photos stay local. Sign out clears the session only.':'Cloud accounts are not connected. Use JSON backup and restore to move a diary between devices.'
$('auth').hidden=!cloud.url
async function api(path,method='GET',body){
 const headers={apikey:cloud.key,'Content-Type':'application/json',Prefer:'return=representation'}
 if(session)headers.Authorization='Bearer '+session.access_token
 const res=await fetch(cloud.url+path,{method,headers,body:JSON.stringify(body)})
 if(!res.ok)throw Error('Request failed. Check credentials, network or sync version.')
 return res.status===204?null:res.json()
}
function action(id,f){
 $(id).onclick=async()=>{
 $(id).disabled=true
 try{await f()}catch(e){notice(e.message)}finally{$(id).disabled=false}
 }
}
for(const id of ['login','signup'])action(id,async()=>{
 session=null;version=null
 const password=$('password').value;$('password').value=''
 const result=await api('/auth/v1/'+(id==='login'?'token?grant_type=password':'signup'),'POST',{email:$('email').value,password})
 session=result.access_token?result:null
 $('cloudState').textContent=session?'Signed in. Download an existing diary before uploading changes.':'Check your email to confirm your account.'
})
const table='/rest/v1/diaries'
action('pull',async()=>{
 if(!session)throw Error('Sign in first.')
 const [row]=await api(table+'?select=payload,revision')
 if(!row)return notice('No online diary yet.')
 if(replaceDiary(row.payload))version=row.revision
})
action('push',async()=>{
 if(!session)throw Error('Sign in first.')
 if(!confirm('Send all diners, meals, targets and pins to this account?'))return
 const row={owner:session.user.id,payload:db,revision:(version||0)+1}
 const result=version?await api(table+'?revision=eq.'+version,'PATCH',row):await api(table,'POST',row)
 if(!result.length)throw Error('Online diary changed. Back up locally and download before uploading.')
 version=result[0].revision;notice('Diary uploaded.')
})
$('logout').onclick=()=>{session=null;version=null;$('email').value='';$('cloudState').textContent='Signed out on this page. Local data remains.'}
tab(0)

$('lookup').onclick=()=>locate(async pos=>{
 const box=$('nearby')
 box.textContent='Finding restaurants…'
 const coords=pos.map(n=>n.toFixed(3)).join(',')
 const query='[out:json][timeout:12];nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["name"](around:1500,'+coords+');out center 100;'
 try{
 const res=await fetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(query),{signal:AbortSignal.timeout(18000)})
 if(!res.ok)throw Error()
 const result=await res.json()
 near=pos
 const list=result.elements.map(x=>({name:x.tags.name,pin:[(x.center||x).lat,(x.center||x).lon]})).sort((a,b)=>distance(a)-distance(b))
 discover();box.replaceChildren()
 for(const x of list.slice(0,20)){
 const row=node(box,'div','','row')
 node(row,'div',x.name+' · '+round(distance(x))+' km')
 const link=node(row,'a','Map');link.href='https://www.openstreetmap.org/?mlat='+x.pin[0]+'&mlon='+x.pin[1];link.target='_blank';link.rel='noreferrer'
 btn(row,'Menu',()=>{$('query').value=x.name;search();$('query').focus()})
 btn(row,'Add meal',()=>{reset();$('place').value=x.name;setPin(x.pin);$('more').open=true;tab(0);$('food').focus()})
 }
 node(box,'p',list.length?'© OpenStreetMap contributors':'No places found in this area.')
 }catch{box.textContent='Nearby search is unavailable. Your saved meals are still searchable.'}
})
