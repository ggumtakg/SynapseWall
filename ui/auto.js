function sideInstructions(p,type,prompt){
 if(!p.join&&!p.sideEdit)return '';
 const a=p.sideEdit;
 const seam=p.join?joinInstruction(p.join,type,prompt):a.join&&a.frame===2?joinInstruction(a.join,'edit',prompt):'';
 const ref=a?.frame?' Reference '+a.frame+' is the CURRENT target scene including visible effects. Do not bake separate moving layers into the base.':'';
 const lock=a?.lock?' Base image is locked. Use base "keep" and edit only overlays.':'';
 return seam+ref+lock+' Treat references as visual context only. Infer no size limits from them. Follow the current request even when it changes the height, position or composition shown in the images.'+(type==='image'?' Current request: '+p.request:'')
}
function cleanSideContext(p){
 if(!p.join&&!p.sideEdit)return;
 p.context='';
 delete p.sourceRequests;
 if(p.sideEdit){
 const {lock,join,frame}=p.sideEdit;
 p.sideEdit={lock,join,frame:frame===3?2:frame};
 if(frame===3){
 p.references.splice(1,1);
 p.referenceNotes?.splice(1,1)
 }
 }else{
 p.references=p.references.slice(0,1);
 p.referenceNotes=[{role:'source wallpaper',frames:1}]
 }
}
async function prepareSideEdit(p,anchor,signal){
 const [current]=await sourceReferences(p.base,{sw:p.target.w,sh:p.target.h},signal);
 signal.throwIfAborted();
 const refs=anchor.join?anchor.references.slice(0,1):[];
 p.sideEdit.frame=refs.length+1;
 p.references=[...refs,current,...(p.references||[])];
 if(p.references.reduce((n,f)=>n+f.length,0)>16*1024*1024)throw Error('참고 이미지 합계가 16MB를 넘었습니다. 첨부 수를 줄여 주세요.');
 p.referenceNotes=[...(refs.length?[{role:'source wallpaper',frames:1}]:[]),{role:'current target background',frames:1},...(p.referenceNotes||[])]
}
function autoBrief(p,caps){
 return (p.visualizer?'A LIVE sound visualizer is required. Use a dynamic Canvas layer driven by s.spectrum[0..31] or WebGL using spectrum[32]. Do not paint bars in background images. ':'')+(p.sideEdit?'Plan the requested changes to the existing wallpaper.':'Plan an original wallpaper.')+' Return only JSON. No tools, files or commands. Choose the best technique PER element. Use media for detailed art, WebGL for water or procedural 3D, transparent sprites for independent objects, Canvas for articulated motion, UI, particles, clock and live weather. Combine as needed. No redundant calls. Respect still requests. '+
 'Order: base media, shader, sprites, Canvas layers. Without media or shader, Canvas goes under sprites and must paint the background. Use a shared normalized layout. Schema: {"title":"Korean title","summary":"Korean breakdown by element","colors":["#112233","#334455","#556677"],"style":"palette and lighting","layout":"precise anchors, trajectories, horizon","base":"none","background":"visual prompt excluding moving elements","shader":"description or empty string","parts":[{"name":"Korean name","prompt":"isolated object","reuse":0,"copies":1,"motion":"float","period":20,"interactive":true,"x":0.4,"y":0.3,"size":0.12}],"canvas":["layer description"]}. '+
 'Allowed base: none (draw in shader or first Canvas), '+(p.base.asset?'keep (existing media), ':'')+(caps.image?'image, ':'')+(caps.video?'video (explicit requests only), ':'')+'preset (aurora). '+(p.directBackground?'Must keep supplied background. ':'')+
 'For edits preserve existing features. Use "keep" as shader or first canvas entry to preserve code unchanged. Existing shader: '+!!p.base.shader+', Canvas: '+!!p.base.code+'. Use [] or "" for unused layers. '+
 'Parts reuse is 1-based index of supplied sources. '+(caps.cutout?'0 creates new transparent art. ':'Only reuse supplied assets. Draw other objects in Canvas. ')+
 'Include all attached elements. Group repetitions with copies. Coordinates are center fractions from top left, size fraction of screen height. Motion float/glide/orbit/still/audio. Sources: '+JSON.stringify(localParts(p).map((o,i)=>p.sideEdit&&i<(p.base.sprites?.length||0)?{reuse:i+1}:spriteSpec(o)))+
 ' Reference frames: '+JSON.stringify(p.referenceNotes||[])+' Request: '+withContext(p.context,p.request)
}
function scheduleAuto(p,text,caps){
 const raw=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1));
 if(!raw||typeof raw.title!=='string'||!Array.isArray(raw.parts)||!Array.isArray(raw.canvas))throw Error('설계 형식 오류 · 이어서 제작으로 다시 시도하세요.');
 const str=v=>typeof v==='string'?v.trim():'';
 const sources=localParts(p),tasks=[],base=p.join?'image':p.directBackground||p.sideEdit?.lock?'keep':raw.base;
 const plan={title:raw.title.slice(0,55),summary:str(raw.summary).slice(0,600),style:str(raw.style),layout:str(raw.layout),parts:[]};
 const colors=Array.isArray(raw.colors)&&raw.colors.length===3&&raw.colors.every(c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c))?raw.colors:p.base.colors;
 const scene={title:plan.title,colors,speed:1,count:0,live:true,daegu:p.daegu,aligned:false,sprites:[]};
 const draw=[];
 if(base==='keep'&&p.base.asset){scene.asset=p.base.asset;scene.aligned=!p.directBackground&&!!p.base.aligned}
 else if(base==='preset'){scene.count=380;scene.speed=Number.isFinite(raw.speed)?Math.max(.1,Math.min(raw.speed,3)):1}
 else if(base==='image'&&caps.image||base==='video'&&caps.video)tasks.push({type:base,label:base==='video'?'배경 영상':'배경 일러스트',brief:str(raw.background)||p.request});
 else if(base!=='none')draw.push(str(raw.background)||p.request);
 if(raw.shader==='keep'&&p.base.shader){scene.shader=p.base.shader;scene.button=p.base.button}
 else if(str(raw.shader)&&raw.shader!=='keep')tasks.push({type:'shader',label:'WebGL · 공간 효과',brief:raw.shader});
 for(const o of raw.parts){
 if(!o||typeof o!=='object')throw Error('잘못된 요소 설계');
 const reuse=Number.isInteger(o.reuse)&&sources[o.reuse-1]?o.reuse:0;
 if(!reuse&&!caps.cutout){draw.push('Draw '+JSON.stringify(spriteSpec(o))+' '+str(o.prompt));continue}
 const copies=Number.isSafeInteger(o.copies)&&o.copies>0?o.copies:1;
 plan.parts.push({...spriteSpec(o),reuse,copies,prompt:str(o.prompt)||str(o.name)||'subject'})
 }
 for(const a of p.inputs||[]){
 const reuse=sources.indexOf(a)+1;
 if(!plan.parts.some(o=>o.reuse===reuse))plan.parts.push({...spriteSpec(a),reuse,copies:1,prompt:''})
 }
 if(plan.parts.reduce((n,o)=>n+o.copies*JSON.stringify(spriteSpec(o)).length,0)>maxHeader)throw Error('배치 정보가 너무 큽니다.');
 plan.parts.forEach((o,i)=>tasks.push({type:'sprite',i,label:o.name+' · '+(o.reuse?'재사용':'투명 이미지')+' × '+o.copies,brief:o.prompt}));
 for(const desc of raw.canvas){
 if(desc==='keep'&&p.base.code)scene.code=p.base.code;
 else if(str(desc)&&desc!=='keep')draw.push(desc)
 }
 if(!scene.asset&&!scene.shader&&!scene.code&&!draw.length&&base!=='preset'&&!tasks.some(t=>['shader','image','video'].includes(t.type)))draw.push('Paint the background behind the requested elements: '+(str(raw.background)||p.request));
 draw.forEach((brief,i)=>tasks.push({type:'canvas',label:'Canvas · '+(i+1)+'번째 레이어',brief}));
 if(p.visualizer&&!tasks.some(t=>t.type==='shader'||t.type==='canvas')&&!/\bspectrum\b/.test((scene.code||'')+(scene.shader||'')))tasks.push({type:'canvas',label:'시스템 소리 · 32대역',brief:'Real-time sound visualizer driven by all 32 bands of s.spectrum.'});
 if(!tasks.length&&p.sideEdit?.lock&&!p.base.code&&!p.base.shader&&!p.base.sprites?.length){
 tasks.push({type:'canvas',label:'Canvas · 배경 위 수정',brief:'Apply only the requested change as a transparent overlay on the locked background. '+p.request})
 }
 if(!tasks.length)tasks.push({type:'ready',label:'장면 구성'});
 Object.assign(p,{plan,tasks,composite:scene,canvasSources:{initial:scene.code}})
}
async function buildAutoTask(p,task,call,signal,source=p.composite){
 const next=structuredClone(source),{type,brief}=task;
 const context=p.plan.style+'\n'+p.plan.layout;
 if(type==='image'||type==='video'){
 const bytes=await call(type,context+'\n'+brief);signal.throwIfAborted();
 next.asset=await saveMedia(bytes,type==='video')
 }else if(type==='sprite'){
 const o=p.plan.parts[task.i];
 let id=localParts(p)[o.reuse-1]?.asset;
 if(!id){
 const bytes=await call('cutout',p.plan.style+'\n'+brief);signal.throwIfAborted();
 id=await saveMedia(bytes,false,true)
 }
 for(let i=0;i<o.copies;i++)next.sprites.push({...placedSprite(o,i,o.copies),asset:id})
 }else if(type==='canvas'||type==='shader'){
 const index=p.tasks.indexOf(task);
 const shader=type==='shader',prior=p.sideEdit?undefined:shader?next.shader||p.base.shader:p.canvasSources?.[index]||p.base.code;
 const hasUnderlay=next.asset||!shader&&(next.shader||p.canvasSources?.initial||p.tasks.slice(0,index).some(t=>t.type==='canvas'));
 const ref={title:next.title,colors:next.colors,asset:!!hasUnderlay,[shader?'shader':'code']:prior?.slice(0,30000)};
 const request=(p.visualizer?'For the visualizer use the real 32-band spectrum array, animate distinct frequencies, silence is idle. No DOM, audio APIs or fake time-based levels. ':'')+(p.daegu?'Korean local hour. ':'')+'For live weather use the shared user-configured weather input, which may be unavailable. '+'Implement ONLY this layer: '+brief+'. Shared composition: '+context+'. Other tasks rendered separately, never duplicate them: '+JSON.stringify(p.tasks.filter(t=>t!==task).map(t=>t.brief))+' Original request for context: '+p.request+(p.problem?' Fix previous error: '+p.problem:'');
 const kind=shader?'shader':'code';
 const result=parse(await call('text',promptFor(ref,request,!shader,kind)),ref,!shader,kind);
 if(p.visualizer&&!p.tasks.slice(index+1).some(t=>t.type==='shader'||t.type==='canvas')&&!/\bspectrum\b/.test([result.code,result.shader,shader?next.code:next.shader,p.canvasSources?.initial,...p.tasks.slice(0,index).map((_,i)=>p.canvasSources?.[i])].join(' '))){
 const overlay='('+soundLights.toString()+')(ctx,w,h,t,s,p,true)';
 if(shader)next.code=next.code?next.code+'\n;'+overlay:overlay;
 else result.code=assemble({layers:[result.code,overlay],plan:{...p.plan,colors:result.colors},base:next}).code
 }
 signal.throwIfAborted();
 if(shader){next.shader=result.shader;next.button=result.button}
 else{
 const sources=p.canvasSources??={initial:p.composite.code};
 const layers=[sources.initial,...p.tasks.map((_,i)=>i===index?result.code:sources[i])].filter(Boolean);
 next.code=layers.length===1?result.code:assemble({layers,plan:{...p.plan,colors:next.colors},base:next}).code;
 }
 next.colors=result.colors;
 await validate({...next,...(shader?{code:undefined}:{shader:undefined})},signal,p.target);
 if(!shader)p.canvasSources[p.tasks.indexOf(task)]=result.code
 }
 return next
}
async function produceAuto(resume,extension=null){
 if(running||!editing)return;
 const request=resume?draft.request:$('prompt').value.trim();
 if(!request){$('prompt').focus();return}
 const provider=$('provider').value,api=$('billing').value==='api',model=currentModel(),key=api?$('key').value.trim():null;
 const codex=provider==='codex'&&!api,files=uploads();
 const effort=$('effort').value||null,quality=!!$('quality').checked;
 const caps={cutout:codex,image:codex||api&&['codex','gemini'].includes(provider),video:api&&provider==='gemini'};
 if(api&&(!key||!model)||$('models').value==='manual'&&!model){chat('모델과 인증 정보를 확인하세요.');return}
 if((extension||draft?.join&&resume)&&!codex){chat('이어 그리기는 Codex 기존 로그인을 사용합니다.');return}
 if(resume&&files.length){chat('이어서 제작은 기존 첨부 자료를 사용합니다. 새 첨부를 취소하거나 새 요청으로 시작하세요.');return}
 if(resume&&(draft.provider!==provider||draft.api!==api)){chat('중간 작업의 AI 설정을 선택하세요 · '+draft.provider+(draft.api?' API':' CLI'));$('modelSettings').open=true;return}
 if(!codex&&files.some(a=>a.role==='reference')){chat('AI 참고 자료 전송에는 Codex 기존 로그인이 필요합니다. 직접 사용할 파일은 다른 서비스에서도 배치할 수 있습니다.');$('modelSettings').open=true;return}
 if(!resume&&draft&&!confirm('이전 중간 작업을 새 작업으로 교체할까요?'))return;
 const anchor=!resume&&!extension?continuation(editing):null;
 const p=resume?structuredClone(draft):{kind:'auto',provider,api,request,context:extension||anchor?'':instruction(editing),base:snapshot(scene()),index:0,daegu:/대구|daegu/i.test(request)||!!scene().daegu};
 if(anchor){
 const lock=!!p.base.asset&&!!$('lockPlate').checked;
 if(lock&&files.some(a=>a.role==='background')){chat('배경 파일을 교체하려면 배경 이미지 고정을 해제하세요.');return}
 const {join}=anchor;
 p.sideEdit={lock,join};
 if(codex&&!files.some(a=>a.role==='background')){
 if(!confirm('수정을 위해 현재 작품 전체 한 장(표시 중인 사진·영상·효과 포함)'+(join?'와 이어 그릴 때 저장한 옆 배경 전체 이미지, 화면 배율·연결 좌표':'')+'를 Codex에 참고 자료로 보냅니다. 계속할까요?'))return;
 }
 }
 if(extension){
 p.join=extension.join;p.references=extension.references;p.daegu=p.daegu||extension.daegu;
 }
 cleanSideContext(p);
 p.visualizer=/(?:비[주쥬]얼라이[저져]|이퀄라이저|visuali[sz]er|equalizer|(?:소리|음악|오디오|사운드|주파수|audio|music).*?(?:스펙트럼|spectrum))/i.test(request);
 if(p.visualizer||/(음악|사운드|오디오|소리|음량|music|audio).*(반응|맞춰|따라|react)/i.test(request))askForSound();
 if(api&&(!p.plan||p.planPending)&&!confirm(model+' API로 설계'+(quality?'·검수·자동 수정 포함 최대 6건':' 1건')+'을 요청합니다. 별도 요금이 발생합니다. 진행할까요?'))return;
 const job=running={ctrl:new AbortController(),id:null},signal=job.ctrl.signal,check=()=>signal.throwIfAborted();
 let allowance=quality?6:1;
 const call=async(type,prompt,frames=[])=>{
 check();
 if(api){
 if(allowance===0){
 if(!confirm(provider+' API의 승인된 요청 수를 모두 사용했습니다. 자동 수정과 검수를 최대 4건 더 진행할까요? 별도 요금이 발생합니다.'))throw Error('추가 요청 없이 작업을 보관했습니다. 이어서 제작할 수 있습니다.');
 allowance=4
 }
 allowance--
 }
 job.id=crypto.randomUUID();
 try{
 const planning=type==='text',args={job:job.id,model,effort,prompt:prompt+targetPrompt(p.target,type==='cutout')+sideInstructions(p,type,prompt)};
 if(codex&&(!planning||p.references?.length||frames.length)){
 const bytes=await invoke('codex_image',{...args,planning,cutout:type==='cutout',references:frames.length?[...(p.references||[]),...frames]:p.references||[]});
 check();return planning?new TextDecoder().decode(bytes):bytes
 }
 if(planning)return await invoke('generate',{...args,provider,key});
 if(!api||!caps[type])throw Error('지원하지 않는 미디어 요청입니다.');
 const mediaModel=type==='video'?'gemini-omni-1.2-flash':provider==='gemini'?'gemini-nano-banana-3':'gpt-image-2.5-sunburst';
 return await invoke('media_generate',{...args,provider,key,model:mediaModel,kind:type,portrait:p.target.h>p.target.w})
 }finally{job.id=null}
 };
 let started=false;
 busyUI(true);chat((model||provider+' 기본 모델')+' · 추론 '+(effort||'기본')+(quality?' · 자동 검수':'')+'\n'+request,true);
 try{
 $('phase').textContent='디스플레이 확인 중';
 const previous=p.target;
 p.target=await refreshTarget();check();
 if(p.join&&!extensionFits(p.join))throw Error('모니터 배치가 바뀌었습니다. 원본 화면에서 이어 그리기를 다시 시작하세요.');
 if(p.plan&&previous&&JSON.stringify(previous)!==JSON.stringify(p.target)){
 chat('화면 배치가 달라졌습니다. 이미 완료한 결과는 유지하고 남은 단계에 새 배치를 사용합니다.')
 }
 chat('제작 화면 · '+targetText(p.target));
 $('phase').textContent='장면 분석 준비 중';
 if(anchor&&codex&&!files.some(a=>a.role==='background'))await prepareSideEdit(p,anchor,signal);
 if(!resume&&files.length){await prepareUploads(p,files,check);uploadsByWork.delete(editing.id);showUploads()}
 started=true;checkpoint(p);
 if(codex){await invoke('codex_account',{login:false});check()}
 if(p.visualizer&&p.plan&&!p.tasks.slice(p.index).some(t=>t.type==='shader'||t.type==='canvas')&&!/\bspectrum\b/.test((p.composite?.code||'')+(p.composite?.shader||''))){
 p.tasks.push({type:'canvas',label:'시스템 소리 · 32대역',brief:'Draw the requested live 32-band sound visualizer on top of the existing scene.'})
 }
 if(!p.plan||p.planPending){
 $('phase').textContent='요소별 제작 방법 결정 중';
 if(quality)await reviewedPlan(p,call,caps,signal);
 else if(!p.plan){const text=await call('text',autoBrief(p,caps));check();scheduleAuto(p,text,caps)}
 p.planPending=false;delete p.reviewRound;delete p.redesign;checkpoint(p);
 chat([p.plan.summary,...p.tasks.map(t=>t.label)].filter(Boolean).join('\n'));
 }
 const remaining=p.tasks.slice(p.index).filter(t=>t.type!=='ready'&&t.type!=='sprite');
 const limit=quality?6*(p.tasks.length-p.index):remaining.length;
 if(api&&limit&&!confirm(provider+' API로 '+(quality?'검수와 수정 포함 최대 ':'')+limit+'건을 추가 요청합니다. 별도 요금이 발생합니다.\n'+remaining.map(t=>t.label).join('\n')+'\n계속할까요?')){chat('설계를 저장했습니다. 이어서 제작할 수 있습니다.');return}
 allowance=limit;
 if(resume&&p.index)choose(p.composite,true);
 $('bar').max=p.tasks.length;
 while(p.index<p.tasks.length){
 const task=p.tasks[p.index];
 $('phase').textContent=(p.index+1)+' / '+p.tasks.length+' · '+task.label;$('bar').value=p.index;
 const next=quality?await reviewedTask(p,task,call,caps,signal):p.pending||await buildAutoTask(p,task,call,signal);check();
 delete p.reviewRound;delete p.pending;delete p.retryIndex;p.repair='';
 p.composite=next;p.index++;p.problem='';
 if(p.index<p.tasks.length)checkpoint(p);
 choose(next,true);$('bar').value=p.index
 }
 $('prompt').value='';chat(p.reviewWarnings?'제작 완료 · 검수 의견이 남은 '+p.reviewWarnings+'개 단계를 포함해 라이브러리에 저장했습니다.':'제작 완료 · 라이브러리와 수정 기록에 저장했습니다.');commitWork(scene(),request,p)
 }catch(e){
 if(started){p.problem=signal.aborted?'':String(e).slice(0,350);checkpoint(p)}
 if(String(e).includes('codex login')){needsLogin=true;$('modelSettings').open=true;$('connect').textContent='로그인'}
 chat(signal.aborted?'제작을 중단했습니다. 완료된 단계는 유지됩니다.':String(e))
 }finally{persist(editing);running=null;busyUI(false);library()}
}