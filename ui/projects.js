const projects=new Map(),removedLegacy=new Set(),wallpaperSets=new Map();
let projectDB=null,editing=null,previousScene=null;
function blankScene(){
 return {empty:true,title:'새 배경화면',colors:['#0e192b','#3c877d','#475682'],speed:1,count:0}
}
function snapshot(s){
 const {workId,...data}=s;
 return structuredClone(data)
}
function makeWork(s,action='edit',id=crypto.randomUUID()){
 const base=snapshot(s);
 const work={id,action,scene:base,messages:[],versions:[],draft:null,updated:Date.now(),input:''};
 if(!base.empty)addVersion(work,base,action==='variant'?'변형 전 원본':'원본');
 return work
}
function addVersion(work,s,label,context=[]){
 work.scene=snapshot(s);
 work.versions.push({scene:snapshot(s),time:Date.now(),label,context:[...context]});
 work.updated=Date.now()
}
function rewind(work,index){
 const selected=work.versions[index];
 addVersion(work,selected.scene,'버전 '+(index+1)+' 복원',selected.context);
 work.messages.push({text:'버전 '+(index+1)+'을 복원했습니다.',mine:false});
 work.action='edit';work.input=''
}
function continuation(work){
 if(!work||work.action!=='edit')return null;
 if(work.continuation){
 const {join,references}=work.continuation;
 return {join,references:(references||[]).slice(0,1)}
 }
 // Older releases retained the request but discarded the original seam data.
 const first=work.versions[0]?.context?.[0]||work.versions.at(-1)?.context?.[0];
 return /^현재 배경의 (왼쪽|오른쪽) 화면에 풍경이 자연스럽게 이어지도록/.test(first)?{}:null
}
function instruction(work){
 if(!work||work.action==='new')return '';
 const current=work.versions.at(-1);
 return (work.action==='variant'?'Create a distinct variation. Preserve the original atmosphere, style and palette.':'Modify this wallpaper. Keep existing features except changes the user requests.')+
 ' Reference title and colors: '+JSON.stringify([work.scene.title,work.scene.colors])+
 ' Previous successful requests for this version, for context only: '+JSON.stringify(current?.context||[]).slice(-6000)
}
function withContext(context,text){
 return context?context+'\nNew request: '+text:text
}
function persist(work){
 work.updated=Date.now();projects.set(work.id,work);
 if(!projectDB){status('현재 세션에서만 보관 중 · 로컬 저장소를 확인하세요');return}
 try{
 const tx=projectDB.transaction('works','readwrite');
 tx.objectStore('works').put(work);
 tx.onabort=()=>status('작업 기록 저장 실패 · 저장 공간을 확인하세요')
 }catch(e){report(e)}
}
function listed(work){
 return {...structuredClone(work.scene),workId:work.id}
}
function works(){
 return [...projects.values()].sort((a,b)=>b.updated-a.updated)
}
async function loadWorks(){
 try{
 projectDB=await new Promise((ok,fail)=>{
 const req=indexedDB.open('synapse-projects',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('works',{keyPath:'id'});
 req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)
 });
 const items=await new Promise((ok,fail)=>{
 const req=projectDB.transaction('works').objectStore('works').getAll();
 req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)
 });
 for(const w of items)if(w.deleted)removedLegacy.add(w.id);else projects.set(w.id,w)
 }catch{projectDB=null;status('기록 저장소를 열지 못했습니다. 이번 세션에서만 편집됩니다.')}
 for(let i=saved.length-1;i>=0;i--){
 const id='legacy-'+i;
 if(saved[i]&&!removedLegacy.has(id)&&!projects.has(id))persist(makeWork(saved[i],'edit',id))
 }
 const old=JSON.parse(localStorage.getItem('productionDraft')||'null');
 if(old&&!removedLegacy.has('legacy-draft')&&!projects.has('legacy-draft')){
 const work=makeWork(old.base,'edit','legacy-draft');
 work.draft=old;work.input=old.request;
 if(old.plan&&old.index>=2)work.scene=assemble(old);
 work.messages.push({mine:true,text:old.request});persist(work)
 }
}
function displayMessage(text,mine=false){
 const p=document.createElement('p');p.className=mine?'mine':'reply';p.textContent=text;
 $('chat').append(p);$('chat').scrollTop=$('chat').scrollHeight
}
function updateWorkUI(){
 const empty=!!scene()?.empty;
 $('stage').classList.toggle('blank',empty);
 $('save').disabled=empty;$('export').disabled=empty;$('variant').disabled=empty;
 $('apply').disabled=mode==='individual'?scenes.some(x=>x.empty):!!scenes[0]?.empty;
 $('edit').disabled=empty;
 $('lockRow').hidden=!continuation(editing)||!scene()?.asset||!!running;
 $('extendScene').disabled=empty||!!running;
 if(running&&draft?.join)$('apply').disabled=true;
 $('history').disabled=!editing?.versions.length;
 if(running)for(const id of ['save','history','variant','edit','backWork'])$(id).disabled=true;
 $('history').textContent='기록 '+(editing?.versions.length||0);
 $('backWork').hidden=!previousScene;
 $('workLabel').textContent=({new:'새 배경화면',variant:'변형 만들기',edit:'현재 배경 수정'})[editing?.action]||'현재 배경 수정';
 $('send').textContent=editing?.action==='variant'?'변형 만들기':editing?.action==='new'?'새로 만들기':'수정하기';
 $('continueWork').textContent='작업 이어하기 · '+works().filter(w=>w.draft).length;
 $('resumeBox').hidden=!!running||!draft;
 if(draft?.kind)$('resume').textContent='이어서 제작 · '+(draft.tasks?.[draft.index]?.label||'장면 구성');
 else if(draft)$('resume').textContent='이어서 제작 · '+(steps[stagesFor(draft.goal)[draft.index]]?.[0]||'다시 시도')
}

function selectWork(s){
 editing=projects.get(s.workId)||makeWork(s);
 $('lockPlate').checked=false;
 previousScene=null;
 draft=editing.draft;
 $('prompt').value=editing.input||'';
 $('chat').replaceChildren();
 if(editing.messages.length)for(const message of editing.messages)displayMessage(message.text,message.mine);
 else displayMessage(editing.action==='new'?'새로운 장면을 설명하세요. 이전 배경과 대화는 사용하지 않습니다.':editing.action==='variant'?'원본은 보관됩니다. 어떤 분위기나 요소를 바꿔 볼까요?':'현재 배경에서 바꾸고 싶은 부분을 설명하세요.');
 if(typeof showUploads==='function')showUploads();
 imageOptions();updateWorkUI()
}
function setCheckpoint(p){
 editing.draft=p?structuredClone(p):null;
 if(p?.kind==='layers'||p?.kind==='auto')editing.scene=snapshot(p.composite||p.base);
 else if(p&&p.plan&&p.index>=2)editing.scene=assemble(p);
 if(p&&p.index===0)editing.scene=snapshot(p.base);
 if(!p){
 editing.scene=structuredClone(editing.versions.at(-1)?.scene||blankScene());
 editing.input='';choose(listed(editing))
 }
 persist(editing);library();updateWorkUI()
}
function commitWork(next,request,job){
 if(job?.join){
 editing.continuation={join:job.join,references:job.references.slice(0,1)}
 }
 $('lockPlate').checked=false;
 const context=[...(editing.versions.at(-1)?.context||[]),request].slice(-6);
 addVersion(editing,next,request.slice(0,100),context);
 previousScene=null;editing.input='';editing.action='edit';editing.draft=null;draft=null;
 scenes[current].workId=editing.id;

 persist(editing);library();updateWorkUI()
}
function launch(action){
 if(running||!scene())return;
 const old=scene();
 const ref=previousScene||structuredClone(old);
 const s=action==='new'?blankScene():snapshot(old);
 if(action==='variant')s.title=(s.title.slice(0,46)+' · 변형');
 choose(s);
 editing=makeWork(s,action);scenes[current].workId=editing.id;
 if(typeof showUploads==='function')showUploads();
 $('prompt').value='';
 if(action==='variant')editing.versions[0].context=[...(projects.get(old.workId)?.versions.at(-1)?.context||[])];
 previousScene=ref;
 $('chat').replaceChildren();displayMessage(action==='new'?'빈 화면에서 시작합니다. 원하는 장면을 설명하세요.':'원본의 분위기를 살린 별도 배경을 만듭니다.');
 if(action==='new')$('chat').append(...examples);
 updateWorkUI();panel('studio');$('prompt').focus()
}
function saveCopy(){
 const copy=makeWork(scene());
 const anchor=continuation(editing);
 if(anchor)copy.continuation=structuredClone(anchor);
 copy.messages=structuredClone(editing?.messages||[]);
 copy.versions[0].context=[...(editing?.versions.at(-1)?.context||[])];
 persist(copy);library();choose(listed(copy));status('새 사본을 저장했습니다')
}
function historyPanel(unfinished){
 if(running)return;
 const box=$('entries');box.replaceChildren();
 $('historyTitle').textContent=unfinished?'작업 이어하기':'수정 기록';
 const list=unfinished?works().filter(w=>w.draft):editing.versions.slice().reverse();
 if(!list.length)box.textContent='이어갈 작업이 없습니다.';
 list.forEach((item,i)=>{
 const card=document.createElement('article'),head=document.createElement('strong'),detail=document.createElement('p');
 head.textContent=unfinished?item.scene.title:'버전 '+(list.length-i)+' · '+item.scene.title;
 detail.textContent=new Date(unfinished?item.updated:item.time).toLocaleString('ko-KR')+' · '+(unfinished?item.draft.request:item.label);
 const go=document.createElement('button');go.textContent=unfinished?'작업 열기':i?'이 버전 복원':'현재 버전';
 go.disabled=!unfinished&&!i;
 go.onclick=()=>{
 if(unfinished){
 if(item.draft.join)openExtensionDraft(item);else choose(listed(item));panel('studio')
 }else{
 if(editing.draft){status('중간 작업을 완료하거나 지운 뒤 복원하세요');$('records').close();return}
 rewind(editing,list.length-i-1);persist(editing);library();choose(listed(editing));status('복원한 버전을 미리보기에 표시합니다')
 }
 $('records').close()
 };
 card.append(head,detail,go);box.append(card)
 });
 $('records').showModal()
}
function lockWork(on){
 for(const id of ['allDisplays','lockPlate','newWork','newLibrary','continueWork','variant','extendScene','edit','history','backWork','mode','import','title'])$(id).disabled=on;
 $('sets').inert=on;$('library').inert=on;$('screens').inert=on;
 if(on)$('save').disabled=true;
 else updateWorkUI()
}
$('newWork').onclick=$('newLibrary').onclick=()=>launch('new');
$('variant').onclick=()=>launch('variant');
$('edit').onclick=()=>{
 if(running||scene().empty)return;
 editing.action='edit';
 updateWorkUI();$('prompt').focus()
};
$('backWork').onclick=()=>{if(previousScene)choose(previousScene)};
$('history').onclick=()=>historyPanel(false);
$('continueWork').onclick=()=>historyPanel(true);
$('closeRecords').onclick=()=>$('records').close();
$('prompt').addEventListener('input',()=>{if(editing&&!running)editing.input=$('prompt').value});
function workFiles(work){
 const refs=new Set();
 const inspect=s=>{
 if(s?.asset)refs.add(s.asset);
 for(const part of s?.sprites||[])if(part.asset)refs.add(part.asset)
 };
 for(const a of work.draft?.inputs||[])refs.add(a.asset);
 inspect(work.scene);inspect(work.draft?.base);inspect(work.draft?.composite);inspect(work.draft?.pending);
 for(const v of work.versions||[])inspect(v.scene);
 return refs
}
function orphaned(work,others,kept){
 if(typeof setsDB!=='undefined'&&!setsDB)return [];
 const ids=workFiles(work);
 for(const other of others)for(const id of workFiles(other))ids.delete(id);
 for(const set of wallpaperSets.values())for(const scene of set.scenes)for(const id of workFiles({scene}))ids.delete(id);
 for(const scene of kept)for(const id of workFiles({scene}))ids.delete(id);
 return [...ids].filter(id=>typeof id==='string'&&!id.startsWith('builtin:'))
}
async function forgetFiles(ids){
 if(!ids.length)return;
 const db=await dbOpen();
 try{await new Promise((resolve,reject)=>{
 const tx=db.transaction('assets','readwrite');
 tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
 for(const id of ids)tx.objectStore('assets').delete(id)
 })}finally{db.close()}
}
async function deleteWork(id){
 const work=projects.get(id);
 if(!work||running)return;
 if(!projectDB)return status('저장소 연결을 확인한 뒤 다시 삭제하세요.');
 if(!confirm('“'+work.scene.title+'” 작업과 채팅, 수정 기록, 미완성 작업을 영구 삭제할까요? 적용된 바탕화면과 별도로 내보낸 파일은 유지됩니다.'))return;
 const active=JSON.parse(localStorage.active||'null');
 const legacy=id.startsWith('legacy-');
 const container=$('collection');container.inert=true;
 try{
 await new Promise((resolve,reject)=>{
 const tx=projectDB.transaction('works','readwrite'),store=tx.objectStore('works');
 tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
 if(legacy)store.put({id,deleted:true});else store.delete(id)
 });
 projects.delete(id);
 if(typeof uploadsByWork!=='undefined')uploadsByWork.delete(id);
 if(legacy){
 removedLegacy.add(id);
 if(id==='legacy-draft')localStorage.removeItem('productionDraft');
 else{saved[Number(id.slice(7))]=null;localStorage.library=JSON.stringify(saved)}
 }
 if(previousScene?.workId===id)previousScene=null;
 for(let i=0;i<scenes.length;i++)if(scenes[i].workId===id)scenes[i]=structuredClone(builtins[0]);
 if(editing?.id===id)choose(scenes[current]);
 if(active?.scenes.some(s=>s.workId===id)){
 for(const s of active.scenes)if(s.workId===id)delete s.workId;
 localStorage.active=JSON.stringify(active)
 }
 library();updateWorkUI();
 const files=orphaned(work,projects.values(),[...scenes,previousScene,...(active?.scenes||[])]);
 await forgetFiles(files);
 status('라이브러리에서 삭제했습니다')
 }catch(e){report(projects.has(id)?'삭제 실패 · 저장소를 확인하세요':'작업은 삭제됐지만 일부 파일을 정리하지 못했습니다')}
 finally{container.inert=false}
}