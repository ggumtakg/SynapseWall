// Named local snapshots share the media store, never the mutable project objects.
let setsDB=null,setBusy=false;
const setModes={individual:'개별',span:'늘리기',clone:'복제'};
async function loadSets(){
 try{
 const db=await new Promise((resolve,reject)=>{
 const req=indexedDB.open('synapse-wallpaper-sets',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('sets',{keyPath:'id'});
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 });
 const rows=await new Promise((resolve,reject)=>{
 const req=db.transaction('sets').objectStore('sets').getAll();
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 });
 for(const set of rows)wallpaperSets.set(set.id,set);
 setsDB=db
 }catch(e){report(e)}
}
function writeSet(record,remove=false){
 return new Promise((resolve,reject)=>{
 if(!setsDB)throw Error('세트 저장소를 열 수 없습니다.');
 const tx=setsDB.transaction('sets','readwrite'),store=tx.objectStore('sets');
 tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('세트를 저장하지 못했습니다.'));
 if(remove)store.delete(record.id);else store.put(record)
 })
}
function captureSet(name,mode,screens,scenes,id=crypto.randomUUID()){
 name=name.trim();
 if(!name)throw Error('세트 이름을 입력하세요.');
 const used=mode==='individual'?scenes:scenes.slice(0,1);
 if(!screens.length||used.length!==(mode==='individual'?screens.length:1)||used.some(s=>!s||s.empty))throw Error('빈 화면에 배경을 먼저 지정하세요.');
 return {id,name,mode,updated:Date.now(),screens:structuredClone(screens),scenes:used.map(snapshot),workIds:used.map(s=>s.workId)}
}
function resolveSet(set,list){
 const assigned=new Set();
 const positions=set.mode==='individual'?list.map(d=>{
 const i=set.screens.findIndex((m,i)=>m.id===d.id&&!assigned.has(i));
 if(i>=0)assigned.add(i);
 return i
 }):[0];
 if(positions.includes(-1)){
 // Windows may renumber outputs after reconnecting. Only reuse an unambiguous saved position.
 for(const [i,d] of list.entries()){
 if(positions[i]!==-1)continue;
 const slot=set.screens.findIndex((m,n)=>!assigned.has(n)&&m.x===d.x&&m.y===d.y&&m.w===d.w&&m.h===d.h);
 if(slot<0)throw Error('새 모니터에 맞는 배경을 찾지 못했습니다. 화면별로 지정한 뒤 세트를 다시 저장하세요.');
 assigned.add(slot);positions[i]=slot
 }
 }
 const restored=positions.map(i=>{
 const s=structuredClone(set.scenes[i]),work=projects.get(set.workIds?.[i]);
 if(work&&!work.draft&&JSON.stringify(work.scene)===JSON.stringify(s))s.workId=work.id;
 return s
 });
 return {screens:list,mode:set.mode,scenes:restored,setId:set.id,setVersion:set.updated}
}
async function releaseSetMedia(set){
 const active=JSON.parse(localStorage.active||'null');
 const owner={versions:set.scenes.map(scene=>({scene}))};
 const ids=orphaned(owner,projects.values(),[...scenes,previousScene,...(active?.scenes||[])]);
 await forgetFiles(ids)
}
async function setAction(action){
 if(running||setBusy)return;
 setBusy=true;document.body.inert=true;
 try{await action()}
 catch(e){status(e.message||String(e))}
 finally{document.body.inert=false;setBusy=false}
}
async function saveCurrentSet(){
 const name=$('setName').value.trim();
 const old=[...wallpaperSets.values()].find(s=>s.name===name);
 if(old&&!confirm('“'+name+'” 세트를 현재 구성으로 덮어쓸까요?'))return;
 await refreshTarget();
 const set=captureSet(name,mode,screens,scenes,old?.id);
 await writeSet(set);wallpaperSets.set(set.id,set);
 $('setName').value='';renderSets();status('“'+name+'” 세트를 저장했습니다.');
 if(old)await releaseSetMedia(old)
}
async function activateSet(set){
 status('“'+set.name+'” 적용 중…');
 const list=await invoke('monitors');
 displayTarget(list,'span',0);
 const next=resolveSet(set,list);
 const files=new Set(next.scenes.flatMap(scene=>[...workFiles({scene})]));
 for(const id of files)if(!id.startsWith('builtin:')&&!await asset(id))throw Error('세트에 필요한 미디어를 찾지 못했습니다. 기존 배경을 유지합니다.');
 const focus=screens[mode==='clone'?clonePreview:current]?.id;
 const index=Math.max(0,list.findIndex(d=>d.id===focus));
 await applyScenes(next);
 screens=list;mode=next.mode;$('mode').value=mode;
 current=mode==='individual'?index:0;clonePreview=mode==='clone'?index:0;
 scenes=mode==='individual'?next.scenes:list.map(()=>structuredClone(next.scenes[0]));
 choose(scene());renderSets();
 status('“'+set.name+'” · '+list.length+'대에 적용했습니다.')
}
async function removeSet(set){
 if(!confirm('“'+set.name+'” 세트를 삭제할까요? 라이브러리와 현재 바탕화면은 유지됩니다.'))return;
 await writeSet(set,true);wallpaperSets.delete(set.id);
 renderSets();status('세트를 삭제했습니다.');await releaseSetMedia(set)
}
function renderSets(){
 const root=$('setList'),active=JSON.parse(localStorage.active||'null');
 releaseThumbnails(root);root.replaceChildren();
 $('setCount').textContent=wallpaperSets.size+'개';
 $('saveSet').inert=!setsDB;
 $('setHint').textContent=!setsDB?'세트 저장소를 열 수 없습니다.':wallpaperSets.size?'세트를 누르면 즉시 적용됩니다. 같은 이름으로 저장하면 구성을 변경할 수 있습니다.':'화면마다 배경을 지정한 뒤 이름을 입력하고 저장하세요.';
 for(const set of [...wallpaperSets.values()].sort((a,b)=>b.updated-a.updated)){
 const row=document.createElement('article'),button=document.createElement('button'),del=document.createElement('button');
 const art=document.createElement('div'),title=document.createElement('b'),info=document.createElement('small');
 const applied=active?.setId===set.id&&active.setVersion===set.updated;
 art.className='setArt';
 const span=set.mode==='span'?displayTarget(set.screens,'span',0):null;
 for(const [i,s] of set.scenes.entries()){
 const tile=document.createElement('div');tile.className='thumbnail';
 observeThumbnail(tile,s,span||set.screens[i]);art.append(tile)
 }
 title.textContent=set.name;
 info.textContent=(applied?'적용 중 · ':'')+setModes[set.mode]+' · '+set.screens.length+'대';
 button.className=applied?'setCard selected':'setCard';
 button.title=set.name+' 적용\n'+set.scenes.map((s,i)=>(i+1)+'번 · '+s.title).join('\n');
 button.append(art,title,info);button.onclick=()=>setAction(()=>activateSet(set));
 del.textContent='삭제';del.title=set.name+' 세트 삭제';
 del.onclick=()=>setAction(()=>removeSet(set));
 row.append(button,del);root.append(row)
 }
}
$('saveSet').onsubmit=e=>{e.preventDefault();return setAction(saveCurrentSet)};