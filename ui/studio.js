const uploadsByWork=new Map();
function uploads(){return uploadsByWork.get(editing?.id)||[]}
$('attach').onclick=()=>$('upload').click();
$('upload').onchange=()=>{
 const files=[...$('upload').files];$('upload').value='';
 if(running||!editing||!files.length)return;
 if(files.some(f=>!allowed.includes(f.type))){chat('PNG, JPEG, WebP, GIF, MP4, WebM 파일을 선택하세요.');return}
 uploadsByWork.set(editing.id,[...uploads(),...files.map(file=>({file,role:'reference'}))]);
 showUploads()
};
function showUploads(){
 const box=$('uploads');box.replaceChildren();
 const list=uploads();
 if(!list.length)return;
 list.forEach((a,i)=>{
 const row=document.createElement('div'),name=document.createElement('span'),role=document.createElement('select'),remove=document.createElement('button');
 row.className='row';name.title=name.textContent=(i+1)+'. '+a.file.name;
 for(const [v,label] of [['reference','AI 참고'],['background','배경으로 사용'],['element','요소로 사용']])role.add(new Option(label,v));
 role.value=a.role;role.onchange=()=>{a.role=role.value};
 remove.textContent='×';remove.title='첨부 취소';remove.onclick=()=>{list.splice(i,1);showUploads()};
 row.append(name,role,remove);box.append(row)
 });
 const note=document.createElement('small');
 note.textContent='참고용 사진과 영상 대표 장면 3장은 설계 및 이미지 생성 시 Codex에 전송됩니다. 직접 사용하는 파일은 로컬에서 재생합니다.';
 box.append(note)
}
function mediaEvent(el,event){
 return new Promise((ok,fail)=>{
 const timer=setTimeout(()=>done(false),20000);
 function done(valid){clearTimeout(timer);el['on'+event]=el.onerror=null;valid?ok():fail(Error('첨부 파일을 읽지 못했습니다. 영상 형식과 재생 시간을 확인하세요.'))}
 el['on'+event]=()=>done(true);el.onerror=()=>done(false)
 })
}
async function referenceFrames(file){
 const video=file.type.startsWith('video'),el=document.createElement(video?'video':'img');
 const url=URL.createObjectURL(file);
 try{
 el.muted=true;
 const ready=mediaEvent(el,video?'loadeddata':'load');el.src=url;await ready;
 const w=video?el.videoWidth:el.naturalWidth,h=video?el.videoHeight:el.naturalHeight;
 if(!w||!h||video&&(!Number.isFinite(el.duration)||el.duration<=0))throw Error('참고 파일을 읽지 못했습니다.');
 const scale=Math.min(1,1024/Math.max(w,h)),c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
 const ctx=c.getContext('2d'),frames=[];
 for(const t of video?[.1,.5,.9]:[0]){
 if(video){const seek=mediaEvent(el,'seeked');el.currentTime=t*el.duration;await seek}
 ctx.fillStyle='#eee';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(el,0,0,c.width,c.height);
 frames.push(c.toDataURL('image/jpeg',.85))
 }
 return frames
 }finally{el.removeAttribute('src');if(video)el.load();URL.revokeObjectURL(url)}
}
async function prepareUploads(p,list,check){
 p.references??=[];p.inputs=[];p.referenceNotes??=[];
 if(list.filter(a=>a.role==='background').length>1)throw Error('배경은 한 개만 지정하세요.');
 const written=[];
 try{
 for(const [i,{file,role}] of list.entries()){
 check();
 if(role==='reference'){
 const frames=await referenceFrames(file);check();
 p.references.push(...frames);p.referenceNotes.push({attachment:i+1,frames:frames.length});
 if(p.references.reduce((n,f)=>n+f.length,0)>16*1024*1024)throw Error('참고 이미지 합계가 16MB를 넘었습니다. 첨부 수를 줄여 주세요.')
 }else{
 const id=crypto.randomUUID();await asset(id,file);written.push(id);
 if(role==='background'){p.directBackground=true;p.base.asset=id;p.base.aligned=true}
 else p.inputs.push({asset:id,name:'첨부 '+(i+1),type:file.type})
 }
 }
 check()
 }catch(e){await forgetFiles(written).catch(report);throw e}
}
function localParts(p){return [...(p.base.sprites||[]),...(p.inputs||[])]}
function planStats(p){
 let images=p.base.asset?0:1,total=0;
 const sources=localParts(p);
 for(const part of p.plan.parts){
 if(!sources[part.reuse-1])images++;
 total+=part.copies
 }
 return {images,total}
}
function reviewPlan(p){
 const dialog=$('review'),box=$('parts'),sources=localParts(p);
 $('targetCount').value=p.parts||'';
 $('targetCount').oninput=()=>{p.parts=$('targetCount').value===''?null:Number($('targetCount').value);update()};
 function update(){
 const {images,total}=planStats(p);
 const valid=p.plan.parts.every(o=>Number.isSafeInteger(o.copies)&&o.copies>0&&(sources[o.reuse-1]||o.prompt.trim()))&&Number.isSafeInteger(total)&&(p.parts===null||p.parts===total&&total>0)&&(p.base.asset||p.plan.background.trim());
 $('estimate').textContent='새 이미지 '+images+'장 · 배치 '+total+'개'+(p.parts?' / 요청 '+p.parts+'개':'')+' · 같은 행의 이미지는 재사용합니다.'+(total>200?'\n배치 수가 많아 재생 성능이 낮아질 수 있습니다.':'');
 const tooLarge=p.plan.parts.reduce((bytes,o)=>bytes+o.copies*JSON.stringify(spriteSpec(o)).length,0)>maxHeader;
 if(tooLarge)$('estimate').textContent+='\n배치 정보가 공유 파일 형식의 16MB 한도를 초과합니다.';
 else if(!valid)$('estimate').textContent+='\n요청한 배치 수와 합계, 빈 설명을 확인하세요.';
 $('approve').disabled=!valid||tooLarge
 }
 function render(){
 box.replaceChildren();
 function field(label,value,set,parent){
 const input=document.createElement('textarea');input.value=value;input.setAttribute('aria-label',label);
 input.oninput=()=>{set(input.value);update()};parent.append(input)
 }
 if(p.references?.length)box.append('참고 이미지 및 영상 장면 '+p.references.length+'장 · ');
 if(!p.base.asset){box.append('배경');field('배경',p.plan.background,v=>p.plan.background=v,box)}
 else box.append('배경 · 기존 미디어 사용');
 p.plan.parts.forEach((o,i)=>{
 const card=document.createElement('article'),row=document.createElement('div'),name=document.createElement('strong'),count=document.createElement('input'),motion=document.createElement('select'),remove=document.createElement('button');
 row.className='row';name.textContent=o.name||'요소 '+(i+1);
 count.type='number';count.min='1';count.value=o.copies;count.title='배치 수';count.oninput=()=>{o.copies=Number(count.value);update()};
 for(const [id,text] of Object.entries({float:'떠다니기',glide:'가로 이동',orbit:'공전',audio:'음량 반응',still:'고정'}))motion.add(new Option(text,id));
 motion.value=spriteSpec(o).motion;motion.onchange=()=>o.motion=motion.value;
 remove.textContent='삭제';remove.onclick=()=>{p.plan.parts.splice(i,1);render()};
 row.append(name,motion,count,'개',remove);card.append(row);
 if(sources.length){
 const source=document.createElement('select');source.add(new Option('AI로 새 이미지 제작','0'));
 sources.forEach((s,j)=>source.add(new Option('재사용 · '+s.name,String(j+1))));
 source.value=String(o.reuse||0);source.onchange=()=>{o.reuse=Number(source.value);render()};card.append(source)
 }
 if(!sources[o.reuse-1])field('이미지 설명',o.prompt,v=>o.prompt=v,card);
 box.append(card)
 });
 update()
 }
 $('addPart').onclick=()=>{p.plan.parts.push({name:'새 요소',prompt:'',copies:1,reuse:0});render();box.scrollTop=box.scrollHeight};
 render();
 return new Promise(resolve=>{
 dialog.oncancel=e=>{e.preventDefault();dialog.close('later')};
 dialog.onclose=()=>resolve(dialog.returnValue==='approve');
 $('later').onclick=()=>dialog.close('later');
 $('approve').onclick=()=>dialog.close('approve');
 dialog.showModal()
 })
}