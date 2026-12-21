const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const screens=[{x:-1920,y:135,w:1920,h:1080},{x:0,y:0,w:3440,h:1440},{x:3440,y:138,w:1920,h:1080}];
async function wall(i,mode,cover){
 let listen,output,buttons;
 const state={URLSearchParams,location:{search:'?i='+i},localStorage:{active:JSON.stringify({mode,scenes:[{}, {}, {}],screens}),options:'{"pause":"one","click":"buttons"}'},media:null,play:async()=>{},window:{__TAURI__:{event:{listen:(e,fn)=>listen=fn}}},frame:(v,p,pause)=>output={p,pause},invoke:(name,{rects})=>buttons=rects};
 await vm.runInNewContext(fs.readFileSync('ui/wall.js','utf8'),state);
 listen({payload:{cover,x:140,y:400,down:true,press:[140,400]}});
 state.onButtons([[2000,300,120,120]]);
 return JSON.parse(JSON.stringify({...output,view:state.view,buttons}))
}
test('span shares world coordinates and pauses only the middle display',async()=>{
 const views=await Promise.all([0,1,2].map(i=>wall(i,'span',[[0,0,3440,1440]])));
 assert.deepEqual(views.map(v=>v.pause),[false,true,false]);
 assert.deepEqual(views.map(v=>v.view.x),[0,1920,5360]);
 for(const v of views){assert.equal(v.view.fullW,7280);assert.equal(v.p.x,2060/7280)}
});
test('multiple fullscreen windows and normal partial window',async()=>{
 const views=await Promise.all([0,1,2].map(i=>wall(i,'clone',[[-1920,135,0,1215],[0,10,3440,1440],[3440,138,5360,1218]])));
 assert.deepEqual(views.map(v=>v.pause),[true,false,true]);
 for(const v of views)assert.equal(v.p.x,140/3440)
});
test('desktop button coordinates and individual drag isolation',async()=>{
 assert.deepEqual((await wall(1,'span',[])).buttons,[[80,300,120,120]]);
 assert.deepEqual((await wall(0,'span',[])).buttons,[]);
 assert.equal((await wall(0,'individual',[])).p.down,false);
 assert.equal((await wall(1,'individual',[])).p.down,true);
});
test('render worker draws preset and publishes a single interactive target',()=>{
 let result;
 const context={window:{__TAURI__:{core:{}}},self:{},postMessage:r=>result=r};
 vm.runInNewContext(fs.readFileSync('ui/scene.js','utf8')+';run(aurora)',context);
 const ctx=new Proxy({canvas:{},createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})});
 const send=data=>context.self.onmessage({data});
 send({canvas:{getContext:()=>ctx},params:{colors:['#000000','#ffffff','#abcdef'],count:10,speed:1}});
 send({w:1920,h:1080,view:{x:0,y:0,w:1920,h:1080,fullW:7280,fullH:1440},x:.5,y:.5,t:123,volume:.5});
 assert.equal(result.length,1);assert.ok(result[0].every(Number.isFinite))
})
const tools={TextEncoder,Blob};
vm.runInNewContext(fs.readFileSync('ui/pack.js','utf8'),tools);
const design={title:'달의 궤도',count:3,speed:1,colors:['#001122','#334455','#665544'],shader:'vec4 scene(vec2 p){return vec4(1.);}'};
test('portable shader with original media, no local identifiers or credentials',async()=>{
 const file=new Blob([new Uint8Array([1,3,5,7])],{type:'video/mp4'});
 const data=await tools.pack({...design,asset:'private-local-id',key:'secret',chat:'private',lat:37},file);
 const restored=await tools.unpack(data);
 assert.equal(restored.scene.shader,design.shader);assert.equal(restored.scene.title,design.title);
 assert.equal(restored.file.type,file.type);
 assert.deepEqual(await restored.file.arrayBuffer(),await file.arrayBuffer());
 assert.doesNotMatch(await data.text(),/private|secret|lat"/)
});
test('reject broken, missing or unsupported assets and invalid code types',async()=>{
 const data=await tools.pack(design);
 await assert.rejects(tools.unpack(data.slice(0,data.size-1)));
 await assert.rejects(tools.unpack(new Blob(['invalid0123456789'])));
 await assert.rejects(tools.pack({...design,asset:'absent'}));
 await assert.rejects(tools.pack(design,new Blob(['script'],{type:'text/html'})));
 await assert.rejects(tools.pack({...design,shader:5}));
 assert.equal((await tools.unpack(data)).file,null);
});
test('WebGL shader maps each monitor to bottom-left world coordinates',()=>{
 const seen={},draws=[];
 const gl=new Proxy({canvas:{},getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:(_,key)=>key,
 uniform2f:(key,x,y)=>seen[key]=[x,y],drawArrays:(...args)=>draws.push(args)},{get:(t,k)=>t[k]||(()=>{})});
 const env={builtins:[],self:{},postMessage(){}};
 vm.runInNewContext(fs.readFileSync('ui/gl.js','utf8')+';render3D()',env);
 const send=data=>env.self.onmessage({data});
 send({canvas:{getContext:()=>gl},params:env.builtins[0]});
 send({w:1920,h:1080,view:{x:5360,y:138,w:1920,h:1080,fullW:7280,fullH:1440},x:.75,y:.25,t:50});
 assert.deepEqual(seen.offset,[5360,222]);assert.deepEqual(seen.mouse,[.75,.75]);assert.equal(draws.length,1);
});
function picker(){
 const nodes={},calls=[];
 const $=name=>nodes[name]??={hidden:false,value:'',dataset:{},options:[],replaceChildren(){this.options=[];this.value=''},add(opt){this.options.push(opt)},focus(){}};
 $('kind').value='code';$('billing').value='cli';$('provider').value='codex';
 const env={$,window:{addEventListener(){}},document:{querySelectorAll:()=>[]},Option:class{constructor(text,value){this.text=text;this.value=value}},localStorage:{},invoke:(cmd,args)=>new Promise(resolve=>calls.push({cmd,args,resolve}))};
 vm.runInNewContext(fs.readFileSync('ui/picker.js','utf8'),env);
 return {env,$,calls}
}
test('model selection follows provider and discards stale lookups',async()=>{
 const {env,$,calls}=picker();
 const a=env.loadModels();$('provider').value='claude';const b=env.loadModels();
 calls[1].resolve([{id:'sonnet',name:'Sonnet'}]);await b;
 calls[0].resolve([{id:'gpt-a',name:'GPT'}]);await a;
 assert.deepEqual($('models').options.map(o=>o.value),['','sonnet','manual']);
 $('models').value='sonnet';$('models').onchange();assert.equal(env.currentModel(),'sonnet');
 assert.equal(JSON.parse(env.localStorage.modelPreferences)['cli/claude/chat'],'sonnet');
 $('models').value='manual';$('models').onchange();$('model').value='new-id';assert.equal(env.currentModel(),'new-id');
});
test('API calls are explicit, key changes clear results and only chat models are offered',async()=>{
 const {env,$,calls}=picker();$('billing').value='api';$('key').value='private';$('key').oninput();
 assert.equal(calls.length,0);
 const req=env.loadModels();calls[0].resolve(['gpt-example','gpt-image-2','gpt-audio'].map(id=>({id,name:id})));await req;
 assert.equal(env.currentModel(),'gpt-example');
 env.resetModels();assert.equal(env.currentModel(),'gpt-example');
 $('kind').value='code';$('key').value='other';$('key').oninput();assert.equal(env.currentModel(),'');
 assert.equal(calls.length,1);assert.doesNotMatch(JSON.stringify(env.localStorage),/private|other/)
});
function pipeline(){
 const els={},calls=[],results=[],messages=[],localStorage={getItem(k){return this[k]},removeItem(k){delete this[k]}};
 const $=id=>els[id]??={hidden:false,value:'',classList:{toggle(){}},focus(){},addEventListener(){},replaceChildren(){},append(){}};
 $('provider').value='codex';$('kind').value='story';$('billing').value='cli';$('goal').value='all';$('prompt').value='대구 산책로';
 const state={planStats:()=>({images:1}),uploads:()=>[],localParts:p=>[...(p.base.sprites||[]),...(p.inputs||[])],reviewPlan:async()=>true,examples:[],report(){},status(){},library(){},document:{createElement:()=>({})},imageOptions(){},panel(){},providerUI(){},mode:'individual',current:0,scenes:[structuredClone(design)],localStorage,$,AbortController,structuredClone,crypto,revision:0,scene:()=>state.scenes[0],currentModel:()=>'',choose:n=>{results.push(n);state.scenes[0]=n},chat:m=>messages.push(m),confirm:()=>true,
 invoke:async(name,args)=>{calls.push(args);return args.prompt.includes('precise normalized')?JSON.stringify({layout:'x',title:'테스트',colors:design.colors}):'ctx.fillRect(0,0,w,h);'}};
 vm.createContext(state);
 vm.runInContext(fs.readFileSync('ui/projects.js','utf8')+'\n'+fs.readFileSync('ui/production.js','utf8')+'\n editing=makeWork(scene());globalThis.getWork=()=>editing;globalThis.getDraft=()=>draft;globalThis.historyList=()=>works();',state);
 Object.defineProperty(localStorage,'productionDraft',{get:()=>state.getDraft()?JSON.stringify(state.getDraft()):undefined});
 state.validate=async()=>{};
 const produceLegacy=state.produceLegacy;
 state.produce=resume=>produceLegacy(resume,{kind:$('kind').value,goal:$('goal').value,art:$('art').checked,parts:Number($('partCount').value)});
 return {state,$,calls,results,messages,localStorage}
}
test('combined stages resume from last tested layer without repeating the plan',async()=>{
 const {state,calls,results,localStorage}=pipeline();
 let n=0;
 state.validate=async()=>{if(++n===2)throw Error('bad frame')};
 await state.produce(false);
 assert.equal(calls.length,3);assert.equal(results.length,1);
 assert.equal(JSON.parse(localStorage.productionDraft).index,2);
 await state.produce(true);
 assert.equal(calls.length,6);assert.equal(results.length,5);assert.equal(results[1].code,results[0].code);assert.equal(localStorage.productionDraft,undefined);
 const s=results.at(-1);
 assert.equal(s.daegu,true);
 let painted=0;
 vm.runInNewContext('(function(ctx,w,h,t,s,p){'+s.code+'})(ctx,10,5,0,{},{})',{ctx:{fillRect(){painted++},save(){},restore(){}}});
 assert.equal(painted,4)
});
test('declined API generation sends nothing and CLI errors never switch to API',async()=>{
 const {state,$,calls}=pipeline();
 $('billing').value='api';$('key').value='fake';state.currentModel=()=> 'some-model';state.confirm=()=>false;
 await state.produce(false);assert.equal(calls.length,0);
 $('billing').value='cli';state.invoke=async(name,args)=>{calls.push(args);throw Error('offline')};
 await state.produce(false);assert.equal(calls.length,1);assert.equal(calls[0].key,null)
});
test('cancelling an in-flight request ignores late results and keeps a resumable draft',async()=>{
 const {state,$,results,localStorage}=pipeline();let finished,cancelled,started;
 state.invoke=(name,args)=>{if(name==='cancel_generation'){cancelled=args.job;return Promise.resolve(true)}
 started=args.job;return new Promise(ok=>finished=ok)};
 const work=state.produce(false);await $('abort').onclick();
 finished('{}');await work;
 assert.ok(started);assert.equal(started,cancelled);assert.equal(results.length,0);assert.equal(JSON.parse(localStorage.productionDraft).index,0)
});
test('Daegu illustration draws across changing light, rain and snow with finite coordinates',async()=>{
 const env={builtins:[]};vm.runInNewContext(fs.readFileSync('ui/river.js','utf8'),env);
 const data=await tools.pack(env.builtins[0]),scene=(await tools.unpack(data)).scene;
 assert.equal(scene.daegu,true);
 let count=0;
 const ctx=new Proxy({}, {get:()=> (...args)=>{for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n));count++;return {addColorStop(){}}}});
 const draw=vm.runInNewContext('(function(ctx,w,h,t,s,p){'+scene.code+'})');
 for(const [hour,weather_code] of [[1,0],[12,61],[17,71]])draw(ctx,3440,1440,1700000000,{localHour:hour,weather:{weather_code}},{});assert.ok(count>10000)
});
test('Codex image-only path consumes no API key and stores the returned file',async()=>{
 const {state,$,calls,results}=pipeline();$('kind').value='image';
 state.builtins=[{title:'art'}];state.saveMedia=async()=> 'asset-1';
 state.invoke=async(name,args)=>{calls.push({name,args});return new ArrayBuffer(12)};
 await state.produce(false);
 assert.equal(calls.length,1);assert.equal(calls[0].name,'codex_image');
 assert.equal('key' in calls[0].args,false);assert.equal(results[0].asset,'asset-1');
});
test('resume reuses a previously generated background without calling Codex image twice',async()=>{
 const {state,$,calls,results,localStorage}=pipeline();
 $('art').checked=true;const normal=state.invoke;
 state.saveMedia=async()=> 'saved-bg';
 let images=0,fail=true;
 state.invoke=async(name,args)=>{
 if(name==='codex_account')return;
 if(name==='codex_image'){images++;return new ArrayBuffer(12)}
 if(images&&fail){fail=false;throw Error('offline')}
 return normal(name,args)
 };
 await state.produce(false);
 const draft=JSON.parse(localStorage.productionDraft);
 assert.equal(draft.index,2);assert.equal(draft.base.asset,'saved-bg');
 await state.produce(true);assert.equal(images,1);assert.equal(results.at(-1).asset,'saved-bg');assert.equal(localStorage.productionDraft,undefined);
});
test('missing ChatGPT login never invokes a paid endpoint or generates a plan',async()=>{
 const {state,$,calls,results}=pipeline();$('art').checked=true;
 state.invoke=async name=>{calls.push(name);throw Error('login required')};
 await state.produce(false);assert.deepEqual(calls,['codex_account']);assert.equal(results.length,0);
});
test('bundled spring wallpaper package includes exact artwork and functional animated layers',async()=>{
 const data=await tools.unpack(new Blob([fs.readFileSync('Daegu-spring.synwall')]));
 assert.deepEqual(Buffer.from(await data.file.arrayBuffer()),fs.readFileSync('ui/Daegu-spring.png'));
 assert.ok(data.scene.aligned&&data.scene.daegu);
 const draw=vm.runInNewContext('(function(ctx,w,h,t,s,p){'+data.scene.code+'})');
 const ctx=new Proxy({},{get:()=> (...args)=>{for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n))}});
 for(const weather_code of [0,65,75])draw(ctx,7280,1440,1710012324,{weather:{weather_code},localHour:19,x:.3,y:.63},{})
})
test('a new wallpaper resets all prompt references; variation keeps style, separate history and original',async()=>{
 const {state,$,calls}=pipeline();
 const original=state.getWork();original.messages.push({mine:true,text:'private-dialogue'});
 original.versions[0].context=['previous-composition'];
 state.scenes[0]={...original.scene,workId:original.id,asset:'previous-file',daegu:true};
 state.persist(original);
 state.launch('variant');
 const copy=state.getWork();
 assert.notEqual(copy.id,original.id);
 assert.equal(copy.action,'variant');
 assert.match(state.instruction(copy),/previous-composition/);
 assert.equal(copy.messages.length,0);
 copy.scene.colors[0]='#bbccff';assert.notEqual(copy.scene.colors[0],original.scene.colors[0]);
 state.launch('new');
 const fresh=state.getWork();
 assert.equal(state.instruction(fresh),'');
 assert.equal(fresh.scene.asset,undefined);assert.equal(fresh.scene.daegu,undefined);
 assert.equal(fresh.versions.length,0);assert.deepEqual([...fresh.messages],[]);
 $('prompt').value='ocean';$('art').checked=false;
 await state.produce(false);
 assert.doesNotMatch(JSON.stringify(calls),/previous-composition|previous-file|private-dialogue|vec4 scene/);
 assert.equal(state.getWork().versions.length,1);
 assert.equal(original.versions.length,1)
});
test('restore creates another revision with correct previous context and immutable snapshots',()=>{
 const {state}=pipeline();const w=state.getWork();
 state.addVersion(w,{...design,title:'Second'},'change',['green sky']);
 state.addVersion(w,{...design,title:'Third'},'change',['green sky','birds']);
 state.rewind(w,1);
 assert.equal(w.versions.length,4);
 assert.equal(w.scene.title,'Second');assert.equal(w.versions[2].scene.title,'Third');
 assert.doesNotMatch(state.instruction(w),/birds/);
 assert.match(state.instruction(w),/green sky/);
 w.scene.colors[0]='#fff000';assert.notEqual(w.versions[1].scene.colors[0],w.scene.colors[0])
});
test('unfinished projects stay independent when a new project starts',async()=>{
 const {state,$}=pipeline();state.invoke=async()=>{throw Error('offline')};
 await state.produce(false);
 const first=state.getWork();
 state.launch('new');$('prompt').value='forest';$('art').checked=false;
 await state.produce(false);
 assert.equal(state.historyList().filter(w=>w.draft).length,2);
 assert.equal(first.draft.request,'대구 산책로');assert.equal(state.getDraft().request,'forest');
 state.selectWork(state.listed(first));assert.equal(state.getDraft().request,'대구 산책로')
});
test('editor reopens saved chats and legacy drafts from the project database',async()=>{
 const db=new Map(),setDB=new Map();
 const legacy={...design,title:'legacy'};
 const localStorage={library:JSON.stringify([legacy]),productionDraft:JSON.stringify({goal:'art',index:1,base:legacy,request:'legacy draft'}),getItem(k){return this[k]||null}};
 async function boot(){
 const ui={},callbacks={},events=[];
 const makeEl=()=>({disabled:false,hidden:false,value:'',dataset:{},children:[],classList:{toggle(){},remove(){}},addEventListener(){},focus(){},scrollIntoView(){},
 append(...args){this.children.push(...args)},replaceChildren(){this.children=[]},querySelector(){return makeEl()},style:{},showModal(){},close(){}});
 const $=k=>ui[k]??=makeEl();
 const html=fs.readFileSync('ui/index.html','utf8');
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 for(const id of ids)$(id);
 for(const [key,val] of Object.entries({provider:'codex',billing:'cli',kind:'story',goal:'all'}))$(key).value=val;
 $('provider').options=[{value:'codex',textContent:'Codex'}];$('provider').selectedOptions=$('provider').options;
 const response=result=>{const req={result};queueMicrotask(()=>req.onsuccess());return req};
 const projectStore=db;
 const indexedDB={open:name=>response({transaction:()=>{const db=name==='synapse-wallpaper-sets'?setDB:projectStore;const tx={objectStore:()=>({delete:id=>db.delete(id),put:w=>db.set(w.id,structuredClone(w)),getAll:()=>response(structuredClone([...db.values()]))})};queueMicrotask(()=>tx.oncomplete?.());return tx}})};
 const context={console,crypto,structuredClone,localStorage,indexedDB,$,view:null,IntersectionObserver:class{observe(){}disconnect(){}},window:{addEventListener:(e,f)=>callbacks[e]=f,__TAURI__:{event:{listen:()=>{}}}},
 document:{createElement:makeEl,querySelectorAll:()=>[],querySelector:makeEl},setInterval(){},sceneUnused:null,report:e=>{throw e},play:async()=>{},invoke:async cmd=>{
 if(cmd==='monitors')return screens;
 if(cmd==='generate')return JSON.stringify({...legacy,title:'Edited',base:'none',parts:[],canvas:[]});
 },imageOptions(){},builtins:[legacy],panel(){},resetModels(){},currentModel:()=>'',AbortController,confirm:()=>true};
 vm.createContext(context);
 for(const f of ['layers','pack','geometry','thumbnails','ambient','app','projects','production','studio','auto','sets'])vm.runInContext(fs.readFileSync('ui/'+f+'.js','utf8'),context);
 vm.runInContext('validate=async()=>{};globalThis.activeWork=()=>editing;globalThis.getAll=()=>works();',context);
 await callbacks.DOMContentLoaded();
 return {$,context}
 }
 let {$,context}=await boot();
 assert.equal(db.size,2);assert.equal(db.get('legacy-draft').draft.index,1);
 $('newWork').onclick();assert.equal(context.activeWork().action,'new');
 $('prompt').value='test creation';await $('send').onclick();
 const id=context.activeWork().id;
 assert.equal(db.get(id).versions.length,1,JSON.stringify(db.get(id).messages));
 $('prompt').value='another edit';await $('send').onclick();
 assert.equal(db.get(id).versions.length,2);
 const restarted=await boot();assert.equal(db.size,3);
 restarted.context.choose(restarted.context.listed(db.get(id)));
 assert.match(restarted.$('chat').children.map(c=>c.textContent).join(' '),/another edit/);
 restarted.$('history').onclick();restarted.$('entries').children[1].children[2].onclick();
 assert.equal(db.get(id).versions.length,3);
 assert.equal(db.get(id).versions[2].label,'버전 1 복원');
 assert.equal(db.get('legacy-0').messages.length,0);
 assert.equal(db.get('legacy-draft').draft.request,'legacy draft');
 restarted.context.confirm=()=>false;
 await restarted.context.deleteWork(id);assert.ok(db.has(id));
 restarted.context.confirm=()=>true;
 await restarted.context.deleteWork(id);assert.equal(db.has(id),false);
 await restarted.context.deleteWork('legacy-0');
 const again=await boot();assert.deepEqual([...again.context.getAll()].map(w=>w.id),['legacy-draft'])
})
test('deletion keeps shared version, desktop and built-in images',()=>{
 const {state}=pipeline();
 const work={scene:{asset:'desktop',sprites:[{asset:'shared'},{asset:'unused'}]},draft:{base:{asset:'builtin:spring'},composite:{asset:'unfinished'}}};
 assert.deepEqual([...state.orphaned(work,[{versions:[{scene:{asset:'shared'}}]}],[{asset:'desktop'}])],['unused','unfinished'])
})
test('layers resume only missing cutouts and reuse existing art',async()=>{
 const {state,$,messages}=pipeline();
 state.builtins=[];vm.runInContext(fs.readFileSync('ui/layers.js','utf8'),state);
 $('kind').value='layers';$('partCount').value='2';
 let n=0;const calls=[];
 state.saveMedia=async()=>String(++n);
 state.invoke=async(cmd,args)=>{
 if(cmd==='codex_account')return;
 if(cmd==='generate')return JSON.stringify({title:'sky',background:'sky',parts:[{prompt:'a',reuse:1},{prompt:'b',reuse:2}]});
 calls.push(!!args.cutout);
 if(calls.length===3)throw Error('offline');
 return new ArrayBuffer(12)
 };
 await state.produce(false);
 assert.equal(state.getDraft()?.composite?.sprites.length,1,messages.join(' '));
 await state.produce(true);
 assert.equal(state.getDraft(),null,messages.join(' '));
 assert.deepEqual([...state.scene().sprites].map(o=>o.asset),['2','3']);
 $('prompt').value='slow down';await state.produce(false);
 assert.deepEqual(calls,[false,true,true,true]);assert.equal(state.getWork().versions.at(-1).scene.sprites.length,2)
})
test('layer archive is portable, rejects truncation and strips local identifiers',async()=>{
 const ctx={builtins:[],Blob,TextEncoder,asset:async()=>new Blob(['part'],{type:'image/png'})};
 vm.runInNewContext(['layers','pack'].map(n=>fs.readFileSync('ui/'+n+'.js','utf8')).join('\n'),ctx);
 const data=await ctx.pack(ctx.builtins[0],new Blob(['base'],{type:'image/png'}));
 assert.ok(!(await data.text()).includes('builtin:'));
 const r=await ctx.unpack(data);
 assert.equal(await r.parts[0].text(),'part');assert.equal(await r.file.text(),'base');
 await assert.rejects(ctx.unpack(data.slice(0,-1)))
})
test('layer hit areas follow the image across span tiles, ignore transparent edges and allow drag',async()=>{
 const ctx={builtins:[],Blob,URL,asset:async()=>new Blob(['x']),document:{createElement:()=>({style:{},classList:{toggle(){}},append(){},naturalWidth:100,naturalHeight:100,decode:async()=>{}})}};
 vm.runInNewContext(fs.readFileSync('ui/layers.js','utf8'),ctx);
 ctx.spriteMask=()=>({rows:[[.25,.25,.5,.5]]});
 const host={clientWidth:500,clientHeight:500,append(){},style:{}};
 const f=await ctx.mountSprites({sprites:[{x:.75,y:.5,motion:'still',interactive:true,size:.2}]},host);
 const tick=(x,down)=>f.tick({},{x,y:.5,down},{x:500,y:0,w:500,h:500,fullW:1000,fullH:500},1);
 assert.deepEqual([...tick(.75,false)[0]],[725,225,50,50]);
 assert.ok(!f.hit(.71,.5));assert.ok(f.hit(.75,.5));
 tick(.75,true);tick(.65,true);tick(.65,false);
 assert.ok(f.hit(.65,.5));assert.ok(!f.hit(.75,.5))
})
function studioPipeline(){
 const result=pipeline(),{state,$}=result;
 state.builtins=[];state.TextDecoder=TextDecoder;
 for(const name of ['layers','studio'])vm.runInContext(fs.readFileSync('ui/'+name+'.js','utf8'),state);
 $('kind').value='layers';state.reviewPlan=async()=>true;
 return result
}
test('automatic plan pauses before generation, resumes with one image for 95 placements',async()=>{
 const {state,calls,messages}=studioPipeline();
 state.reviewPlan=async()=>false;
 state.invoke=async(name,args)=>{
 calls.push(name);
 if(name==='generate')return JSON.stringify({title:'test',background:'river',parts:[{prompt:'bird',copies:95}]})
 };
 let id=0;state.saveMedia=async()=>String(++id);
 await state.produce(false);
 assert.equal(state.getDraft().parts,null);
 assert.equal(calls.filter(n=>n==='codex_image').length,0);
 state.reviewPlan=async()=>true;
 await state.produce(true);
 assert.equal(state.scene().sprites?.length,95,messages.join(' '));
 assert.equal(new Set(state.scene().sprites.map(o=>o.asset)).size,1);
 assert.equal(calls.filter(n=>n==='generate').length,1);
 assert.equal(calls.filter(n=>n==='codex_image').length,2)
})
test('direct video and image remain local, references go to planning, manual count applies',async()=>{
 const {state,$,messages}=studioPipeline();
 $('partCount').value='12';
 const files=new Map(),ref='data:image/jpeg;base64,/9j/AA==';
 state.asset=async(id,file)=>files.set(id,file);
 vm.runInContext("uploadsByWork.set(editing.id,[{file:{type:'video/mp4'},role:'background'},{file:{type:'image/png'},role:'element'},{file:{type:'video/webm'},role:'reference'}])",state);
 state.referenceFrames=async()=>[ref,ref,ref];
 const requests=[];
 state.invoke=async(cmd,args)=>{
 if(cmd==='codex_account')return;
 requests.push(args);
 return new TextEncoder().encode(JSON.stringify({title:'river',background:'',parts:[{name:'bird',prompt:'bird',reuse:1,copies:12}]})).buffer
 };
 await state.produce(false);
 assert.equal(state.scene().sprites?.length,12,messages.join(' '));
 assert.equal(requests.length,1);assert.ok(requests[0].planning);
 assert.equal(requests[0].references.length,3);assert.match(requests[0].prompt,/must equal 12/);
 assert.equal(files.get(state.scene().asset).type,'video/mp4');
 assert.equal(files.get(state.scene().sprites[0].asset).type,'image/png')
})
test('v3 shares repeated videos, retains 95 placements and reads legacy Sky',async()=>{
 const ctx={builtins:[],Blob,TextEncoder,asset:async()=>new Blob(['clip'],{type:'video/mp4'})};
 vm.runInNewContext(['layers','pack'].map(n=>fs.readFileSync('ui/'+n+'.js','utf8')).join('\n'),ctx);
 const s=ctx.builtins[0];s.sprites=Array(95).fill(s.sprites[0]);
 const data=await ctx.pack(s,new Blob(['base'],{type:'image/png'})),r=await ctx.unpack(data);
 assert.equal(r.parts.length,1);assert.equal(r.parts[0].type,'video/mp4');assert.equal(r.scene.sprites.length,95);assert.ok(r.indices.every(i=>i===0));
 const legacy=await ctx.unpack(new Blob([fs.readFileSync('Sky.synwall')]));
 assert.equal(legacy.parts.length,1)
})
test('video references use three scaled stills and release the object URL',async()=>{
 const {state}=studioPipeline();
 const times=[];let released=false;
 state.setTimeout=setTimeout;state.clearTimeout=clearTimeout;
 state.URL={createObjectURL:()=> 'blob:test',revokeObjectURL:()=>released=true};
 const video={duration:20,videoWidth:1920,videoHeight:1080,set src(v){queueMicrotask(()=>this.onloadeddata())},set currentTime(v){times.push(v);queueMicrotask(()=>this.onseeked())},removeAttribute(){},load(){}};
 const canvas={getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,/9j/AA=='};
 state.document.createElement=n=>n==='video'?video:canvas;
 const refs=await state.referenceFrames({type:'video/mp4'});
 assert.deepEqual(times,[2,10,18]);assert.equal(refs.length,3);assert.equal(canvas.width,1024);assert.equal(canvas.height,576);assert.ok(released)
})
test('review changes totals, blocks mismatches and permits postponement',async()=>{
 const {state,$}=pipeline();
 state.maxHeader=16777216;state.builtins=[];state.Option=class {};
 for(const name of ['layers','studio'])vm.runInContext(fs.readFileSync('ui/'+name+'.js','utf8'),state);
 state.document.createElement=()=>({setAttribute(){},append(){},add(){}});
 const dialog=$('review');dialog.showModal=()=>{};dialog.close=v=>{dialog.returnValue=v;dialog.onclose()};
 const p={base:{},parts:12,plan:{background:'sky',parts:[{prompt:'plane',copies:10}]}};
 const result=state.reviewPlan(p);
 assert.equal($('approve').disabled,true);
 $('targetCount').value='10';$('targetCount').oninput();
 assert.equal($('approve').disabled,false);
 assert.match($('estimate').textContent,/2장 · 배치 10개/);
 $('later').onclick();assert.equal(await result,false);
 const next=state.reviewPlan(p);$('approve').onclick();assert.equal(await next,true)
})
function autoPipeline(){
 const r=studioPipeline(),{state}=r;
 state.screens=screens;
 vm.runInContext(fs.readFileSync('ui/geometry.js','utf8'),state);
 const app=fs.readFileSync('ui/app.js','utf8');
 vm.runInContext(fs.readFileSync('ui/pack.js','utf8')+'\n'+app.slice(app.indexOf('function promptFor'),app.indexOf('function pointer'))+'\n'+fs.readFileSync('ui/auto.js','utf8'),state);
 return r
}
test('one prompt composes image, WebGL, shared sprites and Canvas, resuming only failed task',async()=>{
 const {state,$,messages}=autoPipeline();
 const calls=[];let ids=0,fail=true;
 state.saveMedia=async()=>String(++ids);
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 calls.push(name);
 if(name==='codex_image')return new ArrayBuffer(4);
 if(a.prompt.includes('Plan an original wallpaper'))return JSON.stringify({title:'강변',base:'image',background:'river',shader:'water',parts:[{prompt:'balloon',copies:9}],canvas:['rain']});
 if(a.prompt.includes('GLSL'))return JSON.stringify(design);
 if(fail)throw Error('offline');
 return JSON.stringify({title:'rain',colors:design.colors,code:'ctx.fillRect(0,0,5,5)'})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft()?.index,3,messages.join(' '));
 fail=false;await state.produceAuto(true);
 const s=state.scene();
 assert.equal(s.asset,'1');assert.equal(s.shader,design.shader);assert.equal(s.sprites.length,9);
 assert.match(s.code,/fillRect/);assert.equal(ids,2);assert.equal(calls.length,6);
 assert.equal(state.getDraft(),null);assert.equal($('prompt').value,'')
})
test('automatic plan respects provider and consent before paid rendering',async()=>{
 const {state,$}=autoPipeline();let n=0;
 $('billing').value='api';$('provider').value='gemini';$('key').value='secret';
 state.currentModel=()=> 'chat';state.confirm=()=>++n===1;
 const calls=[];
 state.invoke=async(name,a)=>{if(name==='monitors')return screens;calls.push(name);return JSON.stringify({title:'clip',base:'video',background:'river',parts:[],canvas:[]})};
 await state.produceAuto(false);
 assert.deepEqual(calls,['generate']);assert.equal(state.getDraft().tasks[0].type,'video');
 assert.doesNotMatch(JSON.stringify(state.getDraft()),/secret/);
 state.confirm=()=>true;state.saveMedia=async()=> 'clip';
 await state.produceAuto(true);assert.deepEqual(calls,['generate','media_generate'])
})
test('hybrid archive with procedural background, shared sprites and two renderers round trips',async()=>{
 const ctx={builtins:[],Blob,TextEncoder,asset:async()=>new Blob(['sprite'],{type:'image/png'})};
 vm.runInNewContext(['layers','pack'].map(n=>fs.readFileSync('ui/'+n+'.js','utf8')).join('\n'),ctx);
 const s={...design,code:'ctx.fillRect(0,0,3,3)',sprites:ctx.builtins[0].sprites};
 const r=await ctx.unpack(await ctx.pack(s,null));
 assert.equal(r.file,null);assert.equal(r.scene.code,s.code);assert.equal(r.scene.shader,s.shader);assert.equal(r.parts.length,1)
})
test('studio has one creation entry point',()=>{
 const html=fs.readFileSync('ui/index.html','utf8');
 assert.doesNotMatch(html,/id="(kind|goal|partCount|artOption)"/);assert.match(html,/src="auto.js"/)
})
test('WebGL, sprites and Canvas render in order, merge click zones and pause together',async()=>{
 const nodes=[],workers=[],events=[];
 const host={clientWidth:800,clientHeight:450,replaceChildren(){nodes.length=0},append:n=>nodes.push(n)};
 const ctx={devicePixelRatio:1,window:{__TAURI__:{core:{}}},document:{getElementById:()=>host,createElement:kind=>({kind,remove(){},transferControlToOffscreen:()=>({})})},setTimeout,clearTimeout,render3D(){},mountSprites:async()=>{
 nodes.push({kind:'sprites'});return {tick(){return [[5,5,6,6]]},pause(){events.push('pause')},dispose(){}}
 }};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('ui/scene.js','utf8'),ctx);
 ctx.isolatedWorker=()=>{
 const i=workers.length;
 const worker={terminate(){},postMessage(d){if(!d.canvas){events.push(i);worker.onmessage({data:[[i,20,3,3]]})}}};
 workers.push(worker);return worker
 };
 await ctx.play({...design,code:'ctx.fillRect(0,0,1,1)',sprites:[{}]});
 assert.deepEqual(nodes.map(n=>n.kind),['canvas','sprites','canvas']);
 ctx.frame({ram:10},{x:.5,y:.5},false,null);
 assert.deepEqual(events,[0,1]);
 assert.equal(vm.runInContext('buttons.length+spriteAreas.length',ctx),3);
 ctx.frame({ram:10},{x:.5,y:.5},true,null);
 assert.deepEqual(events,[0,1,'pause']);
 await ctx.play({empty:true});assert.equal(nodes.length,0)
})
test('span prompts and probes use actual wallpaper coordinates without monitor identifiers',async()=>{
 const ctx={};vm.runInNewContext(fs.readFileSync('ui/geometry.js','utf8'),ctx);
 const t=ctx.displayTarget(screens.map((s,i)=>({...s,id:'serial-'+i})),'span',0);
 assert.equal(t.w,7280);assert.equal(t.h,1440);
 for(let i=0;i<3;i++)assert.deepEqual(JSON.parse(JSON.stringify(ctx.probeView(t,i))),(await wall(i,'span',[])).view);
 assert.match(ctx.targetPrompt(t),/"x":5360,"y":138/);assert.doesNotMatch(ctx.targetPrompt(t),/serial-/)
})
test('clone, individual and span previews match their target sizes',()=>{
 const els={},ctx={screens,mode:'clone',current:0,document:{createElement:()=>({style:{}})},$:id=>els[id]??={style:{},replaceChildren(){},append(){}}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('ui/geometry.js','utf8'),ctx);
 const t=ctx.showTarget();assert.equal(t.w,3440);assert.equal(ctx.view.w,1920);
 vm.runInContext('clonePreview=1;showTarget()',ctx);assert.equal(ctx.view.fullW,3440);
 ctx.mode='span';ctx.showTarget();assert.equal(ctx.view.fullW,7280);
 assert.equal(els.stage.style.mask.match(/linear-gradient/g).length,3);
 ctx.mode='individual';ctx.current=2;const single=ctx.showTarget();
 assert.equal(single.selected,3);assert.equal(single.tiles[0].x,0);assert.equal(single.tiles[0].y,0);assert.equal(els.stage.style.mask,'');
 assert.equal(els.previewArea.style.aspectRatio,'1920 / 1080')
})
test('geometry reaches planning, background, transparent elements and code',async()=>{
 const {state,messages}=autoPipeline();state.mode='span';
 const received=[];let n=0;state.saveMedia=async()=>String(++n);
 state.invoke=async(cmd,a)=>{
 if(cmd==='monitors')return screens;
 if(cmd==='codex_account')return;
 received.push(a.prompt);
 if(cmd==='codex_image')return new ArrayBuffer(12);
 if(received.length===1)return JSON.stringify({title:'river',base:'image',parts:[{prompt:'bird'}],canvas:['rain']});
 return JSON.stringify({title:'rain',colors:design.colors,code:'ctx.fillRect(0,0,1,1)'})
 };
 await state.produceAuto(false);assert.equal(received.length,4,messages.join(' '));
 for(const prompt of received)assert.match(prompt,/span target 7280x1440/);
 assert.equal(state.scene().aligned,false)
})
test('a moved display keeps the current project and adopts portrait resolution',async()=>{
 const ctx={screens:[{...screens[0],id:'a'},{...screens[1],id:'b'}],mode:'individual',current:1,scenes:['A','B'],renderScreens(){},invoke:async()=>[{id:'b',x:0,y:-500,w:1440,h:2560},{id:'a',x:1440,y:0,w:1920,h:1080}]};
 vm.runInNewContext(fs.readFileSync('ui/geometry.js','utf8'),ctx);
 const t=await ctx.refreshTarget();
 assert.equal(ctx.current,0);assert.match(ctx.targetPrompt(t),/1440x2560/);assert.equal(t.displays[1].y,500);assert.deepEqual([...ctx.scenes],['B','A'])
})
test('reasoning effort options follow advertised capabilities and persist per model',async()=>{
 const {env,$,calls}=picker();
 const req=env.loadModels();
 calls[0].resolve([{id:'a',name:'a',efforts:['low','high']},{id:'b',name:'b',efforts:['medium']}]);await req;
 $('models').value='a';$('models').onchange();
 assert.deepEqual($('effort').options.map(x=>x.value),['','low','high']);
 $('effort').value='high';$('effort').onchange();
 $('models').value='b';$('models').onchange();assert.equal($('effort').value,'');
 $('models').value='a';$('models').onchange();assert.equal($('effort').value,'high');
 assert.equal($('quality').checked,true)
})
function auditedPipeline(){
 const r=autoPipeline(),{state,$}=r;
 vm.runInContext(fs.readFileSync('ui/quality.js','utf8'),state);
 $('quality').checked=true;$('effort').value='high';
 state.reviewFrames=async()=>[];
 return r
}
test('review repairs only deficient stage, validates final output and sends effort',async()=>{
 const {state,messages}=auditedPipeline();
 let plans=0,images=0,code=0,reviews=0;
 state.saveMedia=async()=> 'base';
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 assert.equal(a.effort,'high');
 if(name==='codex_image'){images++;return new ArrayBuffer(8)}
 if(a.prompt.startsWith('QUALITY REVIEW')){
 reviews++;return JSON.stringify({pass:reviews!==3,fix:'add the missing rain'})
 }
 if(a.prompt.includes('Plan an original')){plans++;return JSON.stringify({title:'x',base:'image',parts:[],canvas:['rain']})}
 if(++code===2)assert.match(a.prompt,/add the missing rain/);
 return JSON.stringify({title:'x',colors:design.colors,code:'ctx.fillRect(0,0,1,1)'})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));
 assert.deepEqual([plans,images,code,reviews],[1,1,2,4])
})
test('interrupted verification resumes from the saved candidate without rerendering',async()=>{
 const {state,messages}=auditedPipeline();
 let images=0,checks=0;
 state.saveMedia=async()=> 'base';
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(name==='codex_image'){images++;return new ArrayBuffer(8)}
 if(a.prompt.startsWith('QUALITY REVIEW')){
 if(++checks===2)throw Error('offline');
 return '{"pass":true}'
 }
 return JSON.stringify({title:'x',base:'image',parts:[],canvas:[]})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft()?.pending?.asset,'base',messages.join(' '));
 await state.produceAuto(true);
 assert.equal(state.getDraft(),null);assert.equal(images,1);assert.equal(checks,3)
})
test('plan retries repeated rejections until accepted and proceeds to production',async()=>{
 const {state,messages}=auditedPipeline();let plans=0,reviews=0,images=0;
 state.saveMedia=async()=>String(++images);
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(name==='codex_image')return new ArrayBuffer(12);
 if(a.prompt.startsWith('QUALITY REVIEW'))return JSON.stringify({pass:++reviews>=3,fix:'more detail'});
 if(++plans>1)assert.match(a.prompt,/more detail/);
 return JSON.stringify({title:'x',base:'image',parts:[],canvas:[]})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));assert.deepEqual([plans,reviews,images],[3,4,1])
})
test('local attachments are excluded from visual verification',async()=>{
 const {state}=autoPipeline();
 vm.runInContext(fs.readFileSync('ui/quality.js','utf8'),state);
 const frames=await state.reviewFrames({base:{asset:'private'},inputs:[]},{asset:'private',sprites:[]});
 assert.equal(frames.length,0)
})

test('review corrects duplicate count and placement without generating new art',async()=>{
 const {state,messages}=auditedPipeline();
 let checks=0,images=0;
 state.saveMedia=async()=>String(++images);
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(name==='codex_image')return new ArrayBuffer(12);
 if(a.prompt.startsWith('QUALITY REVIEW')){
 if(++checks===3)return JSON.stringify({pass:false,placement:{x:.25,copies:3},fix:'move left'});
 return '{"pass":true}'
 }
 return JSON.stringify({title:'x',base:'image',parts:[{name:'bird',prompt:'bird'}],canvas:[]})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));
 assert.equal(images,2);assert.equal(state.scene().sprites.length,3);
 assert.equal(state.scene().sprites[0].x,.25);assert.equal(checks,4)
})
test('paid review requires approval of followup costs before any rendering',async()=>{
 const {state,$}=auditedPipeline();let requests=0;
 $('provider').value='gemini';$('billing').value='api';$('key').value='k';state.currentModel=()=> 'gemini-3-flash';
 const seen=[];state.confirm=msg=>{seen.push(msg);return seen.length===1};
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 requests++;
 if(a.prompt.startsWith('QUALITY REVIEW'))return '{"pass":true}';
 return JSON.stringify({title:'x',base:'video',parts:[],canvas:['rain']})
 };
 await state.produceAuto(false);assert.equal(requests,2);
 assert.match(seen[0],/6건/);assert.match(seen[1],/12건/);assert.equal(state.getDraft().index,0)
})
test('final review revisits the indicated layer and keeps later code through another rejection',async()=>{
 const {state,messages}=auditedPipeline();
 let reviews=0,images=0,layers=0;
 state.saveMedia=async()=>String(++images);
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(name==='codex_image')return new ArrayBuffer(8);
 if(a.prompt.startsWith('QUALITY REVIEW')){
 reviews++;
 if(reviews===4)return JSON.stringify({pass:false,retryStep:2,fix:'fix rain'});
 if(reviews===5)return JSON.stringify({pass:false,retryStep:3,fix:'fix light'});
 return '{"pass":true}'
 }
 if(a.prompt.includes('Plan an original'))return JSON.stringify({title:'x',base:'image',parts:[],canvas:['rain','light']});
 return JSON.stringify({title:'x',colors:design.colors,code:'ctx.fillRect('+ ++layers +',0,1,1)'})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));
 assert.deepEqual([images,layers,reviews],[1,4,6]);
 assert.match(state.scene().code,/fillRect\(3,/);assert.match(state.scene().code,/fillRect\(4,/);
 assert.doesNotMatch(state.scene().code,/fillRect\([12],/)
})
test('malformed review and successive placement rejections reuse the candidate',async()=>{
 const {state,messages}=auditedPipeline();let checks=0,images=0;
 state.saveMedia=async()=>String(++images);
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(name==='codex_image')return new ArrayBuffer(12);
 if(a.prompt.startsWith('QUALITY REVIEW')){
 if(++checks===1)return 'invalid';
 if(checks===4||checks===5)return JSON.stringify({pass:false,placement:{x:checks/10,copies:checks},fix:'move'});
 return '{"pass":true}'
 }
 return JSON.stringify({title:'x',base:'image',parts:[{name:'bird',prompt:'bird'}],canvas:[]})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));assert.equal(images,2);
 assert.equal(state.scene().sprites.length,5);assert.equal(state.scene().sprites[0].x,.5)
})
test('review retries cannot exceed the paid API allowance without consent',async()=>{
 const {state,$}=auditedPipeline();let requests=0,asked=0;
 $('provider').value='gemini';$('billing').value='api';$('key').value='k';state.currentModel=()=> 'gemini-3-flash';
 state.confirm=()=>++asked===1;
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 requests++;
 return a.prompt.startsWith('QUALITY REVIEW')?'{"pass":false,"fix":"revise"}':JSON.stringify({title:'x',base:'image',parts:[],canvas:[]})
 };
 await state.produceAuto(false);
 assert.equal(requests,6);assert.equal(asked,2);assert.equal(state.getDraft().reviewWarnings,1)
})
test('three rejected reviews per stage still commit the latest working result',async()=>{
 const {state,messages}=auditedPipeline();let checks=0,plans=0,code=0;
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(a.prompt.startsWith('QUALITY REVIEW')){checks++;return '{"pass":false,"fix":"revise"}'}
 if(a.prompt.includes('Plan an original')){plans++;return JSON.stringify({title:'x',base:'none',parts:[],canvas:['sky','rain']})}
 return JSON.stringify({title:'x',colors:design.colors,code:'ctx.fillRect('+ ++code +',0,1,1)'})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));assert.deepEqual([plans,checks,code],[3,9,6]);
 assert.match(state.scene().code,/fillRect.3,/);assert.match(state.scene().code,/fillRect.6,/);
 assert.equal(state.getWork().versions.at(-1).scene.code,state.scene().code)
})
test('resuming does not reset the stage review counter',async()=>{
 const {state}=auditedPipeline();let checks=0;
 state.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(a.prompt.startsWith('QUALITY REVIEW')){
 if(a.prompt.includes('Review the plan'))return '{"pass":true}';
 if(++checks===3)throw Error('offline');
 return 'invalid'
 }
 return JSON.stringify({title:'x',base:'preset',parts:[],canvas:[]})
 };
 await state.produceAuto(false);assert.equal(state.getDraft().reviewRound,2);
 await state.produceAuto(true);assert.equal(state.getDraft(),null);assert.equal(checks,4)
})
test('spectrum preset moves the correct frequency bars and idles on silence',()=>{
 const state={self:{},window:{__TAURI__:{core:{}}},postMessage(){}};
 vm.runInNewContext(['scene','music'].map(n=>fs.readFileSync('ui/'+n+'.js','utf8')).join('\n')+';run(soundLights)',state);
 const gradient={addColorStop(){}};
 const ctx=new Proxy({canvas:{},createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(t,k)=>t[k]||(()=>{})});
 const params={};
 state.self.onmessage({data:{canvas:{getContext:()=>ctx},params}});
 const draw=band=>state.self.onmessage({data:{volume:0,spectrum:Array.from({length:32},(_,i)=>+(i===band)),w:1920,h:1080,view:{x:0,y:0,w:1920,h:1080,fullW:1920,fullH:1080}}});
 draw(-1);assert.ok(params.heights.every(v=>v===0));
 draw(2);assert.equal(params.heights[2],1);assert.equal(params.heights[28],0);
 draw(28);assert.equal(params.heights[28],1);assert.ok(params.heights[2]<1)
})
test('WebGL receives all 32 spectrum samples',()=>{
 let sent;
 const gl=new Proxy({canvas:{},getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:(_,key)=>key,uniform1fv:(key,values)=>sent=values},{get:(t,k)=>t[k]||(()=>{})});
 const env={builtins:[],self:{},postMessage(){}};
 vm.runInNewContext(fs.readFileSync('ui/gl.js','utf8')+';render3D()',env);
 env.self.onmessage({data:{canvas:{getContext:()=>gl},params:design}});
 const spectrum=Array.from({length:32},(_,i)=>i/32);
 env.self.onmessage({data:{w:800,h:600,view:{w:800,h:600,x:0,y:0,fullW:800,fullH:600},spectrum}});
 assert.deepEqual(sent,spectrum)
})
test('a static visualizer plan is supplemented with a live spectrum renderer',async()=>{
 const {state,$,messages}=autoPipeline();
 vm.runInContext(fs.readFileSync('ui/music.js','utf8'),state);
 state.options={audio:true};
 $('prompt').value='sound visualizer';
 state.saveMedia=async()=> 'bg';
 state.invoke=async(name,args)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 if(name==='codex_image')return new ArrayBuffer(8);
 if(args.prompt.includes('Plan an original'))return JSON.stringify({title:'sound',base:'image',parts:[],canvas:[]});
 assert.match(args.prompt,/s.spectrum/);
 return JSON.stringify({title:'x',colors:design.colors,code:'ctx.fillRect(0,0,2,2)'})
 };
 await state.produceAuto(false);
 assert.equal(state.getDraft(),null,messages.join(' '));
 assert.match(state.scene().code,/s\.spectrum\[i\]/)
})
function extensionPipeline(){
 const r=autoPipeline();
 r.state.media=null;r.state.weather=null;r.$('stage').querySelectorAll=()=>[];
 vm.runInContext(fs.readFileSync('ui/extend.js','utf8'),r.state);
 return r
}
test('extension picks the nearest overlapping side and maps both vertical offsets',()=>{
 const {state:s}=extensionPipeline();
 assert.equal(s.neighbor(screens,0,'left'),null);
 assert.equal(s.neighbor(screens,2,'right'),null);
 assert.equal(s.neighbor([screens[1],{...screens[2],y:1440}],0,'right'),null);
 assert.equal(s.neighbor(screens,0,'right').targetY,135);
 const r=s.neighbor(screens,1,'right');
 assert.match(s.joinInstruction(r,'image',''),/Source RIGHT edge from y=138 to 1218 maps to target LEFT edge from y=0 to 1080/);
 s.mode='clone';s.renderScreens=()=>{};s.selectExtensionTarget(r);
 assert.equal(s.extensionFits(r),true);
 assert.notEqual(s.scenes[0],s.scenes[2]);
 s.screens=screens.map(d=>({...d,y:0}));
 assert.equal(s.extensionFits(r),false)
})
test('extension sends the artwork without any cropped edge',async()=>{
 const {state:s,$}=extensionPipeline();
 s.media=null;s.weather=null;$('stage').querySelectorAll=()=>[];
 s.drawReferenceFrames=async()=>({width:3440,height:1440,toDataURL:()=> 'full'});
 for(const side of ['left','right']){
 const j=s.neighbor(screens,1,side);
 const refs=await s.sourceReferences({...design,asset:'x'},j,new AbortController().signal);
 assert.deepEqual([...refs],['full']);
 }
})
test('extension creates new media even if planner suggests keeping the old background',async()=>{
 const {state:s,messages}=extensionPipeline(),calls=[];
 s.saveMedia=async()=> 'fresh';
 s.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 assert.equal(name,'codex_image');calls.push(a);
 return a.planning?new TextEncoder().encode(JSON.stringify({title:'left',base:'keep',parts:[],canvas:[]})).buffer:new ArrayBuffer(12)
 };
 await s.produceAuto(false,{join:s.neighbor(screens,1,'left'),references:['full','edge'],daegu:false});
 assert.equal(s.scene().asset,'fresh',messages.join(' '));
 assert.equal(calls.length,2);
 for(const a of calls){
 assert.deepEqual([...a.references],['full']);
 assert.doesNotMatch(a.prompt,/Reference 2|close-up|seam detail/);
 assert.match(a.prompt,/Source LEFT edge from y=135 to 1215 maps to target RIGHT edge/)
 }
})
test('equal panel height uses full edges in both directions and uniform object scale',async()=>{
 const {state:s,$}=extensionPipeline();
 s.media=null;s.weather=null;$('stage').querySelectorAll=()=>[];
 s.drawReferenceFrames=async()=>({width:1280,height:536,toDataURL:()=> 'full'});
 for(const side of ['left','right']){
 const j={...s.neighbor(screens,1,side),equalHeight:true};
 await s.sourceReferences({...design,asset:'x'},j,new AbortController().signal);
 assert.match(s.joinInstruction(j,'image',''),/from y=0 to 1440 maps to target .* edge from y=0 to 1080 .*0\.750000/);
 assert.ok(s.sameJoin(structuredClone(j)))
 }
 const reverse={...s.neighbor(screens,0,'right'),equalHeight:true};
 assert.match(s.joinInstruction(reverse,'text','QUALITY REVIEW'),/y=0 to 1080 maps to target LEFT edge from y=0 to 1440 .*1\.333333/)
})
test('equal height toggle keeps the selected side and updates the diagram and stored preference',()=>{
 const {state:s,$}=extensionPipeline();
 $('originDisplay').value='1';
 for(const id of ['extendLeft','extendRight'])$(id).setAttribute=()=>{};
 $('extensionMap').getContext=()=>({clearRect(){},fillRect(){},fillText(){}});
 s.drawExtensionMap('right');
 $('equalHeight').checked=true;$('equalHeight').onchange();
 assert.equal(s.localStorage.equalHeight,'true');
 assert.equal(vm.runInContext('joinChoice.destination',s),2);
 assert.match($('extensionInfo').textContent,/75%/);
 const layout=s.extensionLayout(screens,1,true);
 assert.deepEqual(Array.from(layout.tiles,d=>[d.w,d.h,d.y]),[[2560,1440,0],[3440,1440,0],[2560,1440,0]]);
 $('equalHeight').checked=false;$('equalHeight').onchange();
 assert.equal(vm.runInContext('seamRange(joinChoice).sy',s),138)
})
test('side edits send only the full neighbor, current image, geometry and new request',async()=>{
 const {state:s,$,messages}=extensionPipeline(),calls=[];
 let count=0;
 s.saveMedia=async()=> 'plate-'+(++count);
 s.asset=async id=>({type:'image/png'});
 s.drawReferenceFrames=async (t,scene,signal)=>{signal.throwIfAborted();assert.equal(t.w,1920);return {toDataURL:()=> 'preview:'+scene.asset}};
 s.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 assert.equal(name,'codex_image');calls.push(a);
 if(!a.planning)return new ArrayBuffer(12);
 if(a.prompt.includes('Implement ONLY this layer'))return new TextEncoder().encode(JSON.stringify({title:'birds',colors:design.colors,code:'ctx.fillRect(1,2,3,4)'})).buffer;
 const plan={title:'park',base:'image',style:'anime',layout:count?'new layout':'horizon at 30%',parts:[],canvas:[]};
 return new TextEncoder().encode(JSON.stringify(plan)).buffer
 };
 $('prompt').value='continue the river';
 await s.produceAuto(false,{join:{...s.neighbor(screens,1,'left'),equalHeight:true},references:['full','edge'],sourceRequests:['a peaceful city']});
 assert.equal(s.scene().asset,'plate-1',messages.join(' '));
 const work=structuredClone(s.getWork());
 assert.ok(work.continuation.join.equalHeight);
 assert.equal(work.scene.continuation,undefined);
 assert.deepEqual([...work.continuation.references],['full']);
 assert.doesNotMatch(JSON.stringify(work.continuation),/30%|peaceful city|continue the river/);
 Object.assign(work.continuation,{references:['full','edge'],sourceRequests:['a peaceful city'],layout:'horizon at 30%',request:'continue the river'});
 s.savedWork=work;
 vm.runInContext('editing=savedWork;draft=null',s);
 calls.length=0;
 $('lockPlate').checked=true;$('prompt').value='add birds';
 await s.produceAuto(false);
 assert.equal(calls.length,2,messages.join(' '));
 assert.match(s.scene().code,/fillRect/);
 assert.equal(s.scene().asset,'plate-1');
 assert.deepEqual([...calls[0].references],['full','preview:plate-1']);
 for(const a of calls)assert.doesNotMatch(a.prompt,/continue the river|30%|peaceful city|seam detail/);
 for(const part of ['add birds','0.750000','locked','Reference 2 is the CURRENT'])assert.ok(calls[0].prompt.includes(part),part);
 assert.equal($('lockPlate').checked,false);$('prompt').value='raise the tree';calls.length=0;
 await s.produceAuto(false);
 assert.equal(s.scene().asset,'plate-2',messages.join(' '));
 assert.equal(calls.length,2);
 assert.match(calls[1].prompt,/Current request: raise the tree/);
 for(const a of calls)assert.doesNotMatch(a.prompt,/add birds|30%|peaceful city|continue the river|authoritative composition|immutable/);
 assert.deepEqual([...calls[1].references],['full','preview:plate-1']);
 assert.equal($('lockPlate').checked,false)
})
test('old continuation works use the current image after consent without inventing lost seam data',async()=>{
 const {state:s,$}=extensionPipeline();
 s.getWork().versions[0].context=['현재 배경의 왼쪽 화면에 풍경이 자연스럽게 이어지도록 새 배경을 그려줘.'];
 s.scene().asset='legacy';s.scene().code='ctx.fillRect(0,0,1,1)';
 let sent=0;
 s.confirm=()=>false;
 s.drawReferenceFrames=async()=>({toDataURL:()=> 'old-preview'});
 s.invoke=async(name,a)=>{
 if(name==='monitors')return screens;
 if(name==='codex_account')return;
 sent++;assert.deepEqual([...a.references],['old-preview']);
 assert.match(a.prompt,/Reference 1 is the CURRENT/);
 assert.doesNotMatch(a.prompt,/Source LEFT edge/);
 return new TextEncoder().encode(JSON.stringify({title:'legacy',base:'keep',parts:[],canvas:[]})).buffer
 };
 await s.produceAuto(false);assert.equal(sent,0);
 s.confirm=()=>true;await s.produceAuto(false);assert.equal(sent,1);
 assert.equal(s.scene().asset,'legacy')
})
test('resuming old drafts removes the detail frame and stale instructions without losing new attachments',()=>{
 const {state:s}=extensionPipeline();
 const p={context:'30%',sourceRequests:['30%'],sideEdit:{lock:false,frame:3,join:{},layout:'30%',request:'30%'},references:['full','edge','current','new'],referenceNotes:['full','edge','current','new']};
 s.cleanSideContext(p);s.cleanSideContext(p);
 assert.deepEqual(p.references,['full','current','new']);
 assert.equal(p.sideEdit.frame,2);
 assert.doesNotMatch(JSON.stringify(p),/30%|edge/)
})
test('side review ignores earlier height constraints, including retained code',async()=>{
 const {state:s,$}=extensionPipeline();
 vm.runInContext(fs.readFileSync('ui/quality.js','utf8'),s);
 s.reviewFrames=async()=>['candidate'];
 const old='// old height limit 30%';
 const p={base:{code:old,shader:old},sideEdit:{frame:3,join:s.neighbor(screens,1,'left'),layout:old},references:['full','edge','current'],context:old,request:'raise the waves',plan:{},tasks:[{type:'ready',label:'scene'}],index:0};
 s.cleanSideContext(p);
 let prompt;
 await s.audit(p,p.tasks[0],{code:old,shader:old,sprites:[]},async(type,text,frames)=>{
 prompt=text+s.sideInstructions(p,type,text);
 assert.deepEqual([...p.references,...frames],['full','current','candidate']);
 return '{"pass":true}'
 },{cutout:true},new AbortController().signal);
 assert.match(prompt,/raise the waves/);
 assert.doesNotMatch(prompt,/30%|seam detail|close-up/)
})
function overviewFixture(mode){
 const nodes={},players=[],selected=[];
 const element=()=>({style:{},classList:{add(){}},children:[],append(...a){this.children.push(...a)},replaceChildren(){this.children=[]},showModal(){this.open=true},close(){this.open=false;this.onclose()}});
 const $=id=>nodes[id]??=element();
 $('mode').selectedOptions=[{textContent:mode}];
 const ctx={$,screens,mode,document:{createElement:element,hidden:false},localStorage:{},weather:null,current:1,
 scenes:screens.map((_,i)=>({title:'art '+i})),scene:()=>ctx.scenes[ctx.current],choose:s=>selected.push(s.title),renderScreens(){},
 createPlayer(host,view){
 const p={host,view,media:{style:{}},frames:[],async play(s){this.title=s.title},frame(...args){this.frames.push(args)},dispose(){this.done=true}};
 players.push(p);return p
 }};
 vm.createContext(ctx);
 for(const name of ['geometry','extend','overview'])vm.runInContext(fs.readFileSync('ui/'+name+'.js','utf8'),ctx);
 return {ctx,$,players,selected}
}
test('overview shows distinct live previews, corrects equal-height sizing, and disposes all players on selection',()=>{
 const {ctx:s,$,players,selected}=overviewFixture('individual');
 s.showOverview();
 assert.deepEqual(players.map(p=>p.title),['art 0','art 1','art 2']);
 assert.equal($('overviewMap').children[0].style.top,'9.375%');
 $('overviewHeight').checked=true;$('overviewHeight').onchange();
 assert.deepEqual($('overviewMap').children.map(t=>t.style.height),['100%','100%','100%']);
 assert.equal(s.localStorage.overviewHeight,'true');
 s.overviewFrame({volume:.25});
 assert.ok(players.every(p=>p.frames[0][0].volume===.25));
 assert.equal(s.current,1);assert.deepEqual(selected,[]);
 $('overviewList').children[2].onclick();
 assert.equal(s.current,2);assert.deepEqual(selected,['art 2']);
 assert.ok(players.every(p=>p.done));assert.equal($('overviewMap').children.length,0)
})
test('overview span uses shared wall offsets and clock, clone uses local dimensions',async()=>{
 for(const mode of ['span','clone']){
 const {ctx:s,$,players}=overviewFixture(mode);
 s.showOverview();await Promise.resolve();s.overviewFrame({});
 assert.deepEqual(players.map(p=>p.title),['art 0','art 0','art 0']);
 assert.equal(new Set(players.map(p=>p.frames[0][4])).size,1);
 assert.deepEqual(players.map(p=>p.view().x),mode==='span'?[0,1920,5360]:[0,0,0]);
 assert.deepEqual(players.map(p=>p.view().fullW),mode==='span'?[7280,7280,7280]:[1920,3440,1920]);
 if(mode==='span')assert.equal(players[2].media.style.top,-138/1080*100+'%');
 else{$('overviewMap').children[2].onclick();assert.equal(vm.runInContext('clonePreview',s),2)}
 assert.equal(s.mode,mode);
 assert.equal(s.sameRow([screens[0],{...screens[1],y:1440}]),false)
 }
})
test('overview players isolate render targets and dispose only their own workers',async()=>{
 const events=[],stopped=[];
 const ctx={devicePixelRatio:1,window:{__TAURI__:{core:{}}},document:{createElement:()=>({remove(){},transferControlToOffscreen:()=>({})})},setTimeout,clearTimeout};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync('ui/scene.js','utf8'),ctx);
 let count=0;
 ctx.isolatedWorker=()=>{const id=count++;return {terminate(){stopped.push(id)},postMessage(d){if(!d.canvas){events.push([id,d.view.w,d.t]);this.onmessage({data:[]})}}}};
 const players=screens.map(d=>ctx.createPlayer({clientWidth:200,clientHeight:100,append(){},replaceChildren(){}},()=>d));
 for(const p of players)await p.play({code:'ctx.fillRect(1,2,3,4)'});
 players[0].dispose();
 for(const p of players)p.frame({ram:10},{},false,null,123);
 assert.deepEqual(events,[[1,3440,123],[2,1920,123]]);
 assert.deepEqual(stopped,[0]);
 for(const p of players)p.dispose();
 assert.deepEqual(stopped,[0,1,2])
})
function thumbnailFixture(){
 const drawn=[],closed=[],reads=[];
 const ctx={view:{fullW:1920,fullH:1080},weather:null,AbortController,setTimeout,clearTimeout,
 document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(img){drawn.push(img.id)}})})},
 asset:async id=>{reads.push(id);return {id,type:'image/png'}},
 createImageBitmap:async f=>({id:f.id,width:320,height:200,close(){closed.push(f.id)}}),
 spritePosition:()=>[.5,.6],aurora(){},IntersectionObserver:class{observe(){}unobserve(){}disconnect(){}}
 };
 vm.createContext(ctx);
 for(const name of ['quality','thumbnails'])vm.runInContext(fs.readFileSync('ui/'+name+'.js','utf8'),ctx);
 ctx.reviewLayer=async(s,shader)=>ctx.createImageBitmap({id:shader?'shader':s.code.includes('aurora')?'preset':'canvas'});
 return {ctx,drawn,closed,reads}
}
test('library composes actual artwork, shader, repeated sprites and canvas locally',async()=>{
 const {ctx,drawn,closed,reads}=thumbnailFixture();
 const scene={asset:'river',shader:'water',code:'wind',sprites:[{asset:'kite',size:.3},{asset:'kite',size:.1}]};
 const c=await ctx.thumbnailFrame(scene,{w:3440,h:1440},new AbortController().signal);
 assert.deepEqual([c.width,c.height],[420,176]);
 assert.deepEqual(drawn,['river','shader','kite','kite','canvas']);
 assert.deepEqual(reads,['river','kite']);
 assert.deepEqual(closed.sort(),['canvas','kite','river','shader']);
 await ctx.thumbnailFrame({colors:design.colors},{w:1920,h:1080},new AbortController().signal);
 assert.equal(drawn.at(-1),'preset')
})
test('library seeks video for a still and cleans up the temporary media URL',async()=>{
 const {ctx}=thumbnailFixture(),events=[];
 ctx.asset=async()=>({type:'video/mp4'});
 ctx.URL={createObjectURL:()=> 'blob:test',revokeObjectURL:url=>events.push(url)};
 ctx.document.createElement=()=>({id:'frame',duration:10,set src(value){queueMicrotask(()=>this.onloadeddata())},
 set currentTime(t){events.push(t);queueMicrotask(()=>this.onseeked())},
 removeAttribute(){},load(){events.push('released')}});
 const video=await ctx.thumbnailBitmap('movie',new AbortController().signal);
 assert.equal(video.id,'frame');assert.deepEqual(events,[2,'released','blob:test'])
})
test('library reuses a scene still but refreshes after revision and never paints detached cards',async()=>{
 const {ctx,reads}=thumbnailFixture(),art={isConnected:true,prepend(c){this.canvas=c}},s={asset:'one'};
 const signal=new AbortController().signal;
 ctx.observeThumbnail(art,s);
 await ctx.paintThumbnail(art,s,signal);
 const first=art.canvas;
 await ctx.paintThumbnail(art,s,signal);assert.equal(art.canvas,first);
 await ctx.paintThumbnail(art,{asset:'two'},signal);assert.notEqual(art.canvas,first);
 const second=art.canvas;art.isConnected=false;
 await ctx.paintThumbnail(art,{asset:'three'},signal);
 assert.equal(art.canvas,second);assert.deepEqual(reads,['one','two','three'])
})
test('editor window and animated backdrop remain opaque with glass styling on controls',()=>{
 const win=JSON.parse(fs.readFileSync('tauri.conf.json','utf8')).app.windows[0];
 const css=fs.readFileSync('ui/style.css','utf8');
 assert.equal(win.transparent,false);
 assert.doesNotMatch(css,/body:has\(#ambient\)[^{]*\{background:transparent/);
 assert.match(css,/#ambient\{[^}]*linear-gradient\(125deg,var\(--base-a\),/);
 assert.match(css,/backdrop-filter:blur\(12px\)/)
})
function setsFixture(){
 const {state:s,$}=pipeline();
 const app=fs.readFileSync('ui/app.js','utf8');
 vm.runInContext(fs.readFileSync('ui/geometry.js','utf8')+'\n'+app.slice(app.indexOf('async function applyScenes'),app.indexOf("$('stop').onclick"))+'\n'+fs.readFileSync('ui/sets.js','utf8')+'\nsetsDB={};globalThis.sets=wallpaperSets;',s);
 s.screens=screens.map((d,i)=>({...d,id:'screen'+i}));
 s.scenes=s.screens.map((d,i)=>({...design,title:'scene'+i,workId:'work'+i,asset:'img'+i}));
 s.asset=async()=>({});s.renderSets=()=>{};s.scene=()=>s.scenes[s.current];
 s.choose=()=>{};
 return s
}
test('display sets freeze individual artwork, map by monitor identity and handle reconnects',()=>{
 const s=setsFixture(),set=s.captureSet('  night ','individual',s.screens,s.scenes);
 s.scenes[0].title='updated';s.scenes[1].colors[0]='#998877';
 assert.equal(set.name,'night');assert.equal(set.scenes[0].title,'scene0');
 assert.equal(set.scenes[0].workId,undefined);
 const list=[s.screens[2],s.screens[0]];
 const restored=s.resolveSet(set,list);
 assert.deepEqual(Array.from(restored.scenes,v=>v.asset),['img2','img0']);
 restored.scenes[0].title='new';assert.equal(set.scenes[2].title,'scene2');
 assert.equal(s.resolveSet(set,[{...s.screens[1],id:'new'}]).scenes[0].asset,'img1');
 assert.throws(()=>s.resolveSet(set,[{id:'other',x:9000,y:0,w:1280,h:720}]));
 assert.throws(()=>s.captureSet('blank','individual',s.screens,[...s.scenes.slice(0,2),{empty:true}]))
})
test('one click activates individual, clone and span with a single apply command each',async()=>{
 for(const mode of ['individual','span','clone']){
 const s=setsFixture(),calls=[];
 const set=s.captureSet('day',mode,s.screens,s.scenes);
 assert.equal(set.scenes.length,mode==='individual'?3:1);
 s.invoke=async(name,p)=>{if(name==='monitors')return s.screens;calls.push([name,p.mode])};
 await s.activateSet(set);
 assert.deepEqual(calls,[['apply',mode]]);
 assert.equal(s.mode,mode);assert.equal(s.scenes.length,3);
 assert.equal(s.scenes[2].asset,mode==='individual'?'img2':'img0');
 assert.equal(JSON.parse(s.localStorage.active).setId,set.id)
 }
})
test('failed apply and unavailable media preserve both current desktop and preview',async()=>{
 const s=setsFixture(),before=s.scenes,set=s.captureSet('night','span',s.screens,s.scenes);
 s.localStorage.active='{"mode":"individual"}';let attempts=0;
 s.invoke=async name=>{if(name==='monitors')return s.screens;attempts++;throw Error('offline')};
 s.asset=async()=>null;
 await assert.rejects(s.activateSet(set));assert.equal(attempts,0);
 s.asset=async()=>({});
 await assert.rejects(s.activateSet(set),/offline/);assert.equal(attempts,1);
 assert.equal(s.localStorage.active,'{"mode":"individual"}');assert.equal(s.mode,'individual');assert.equal(s.scenes,before)
})
test('set media survives deletion of original work until the last set is removed',()=>{
 const s=setsFixture();
 const work={scene:{asset:'photo',sprites:[{asset:'actor'}]}};
 s.sets.set('saved',{scenes:[work.scene]});
 assert.deepEqual([...s.orphaned(work,[],[])],[]);
 s.sets.delete('saved');
 assert.deepEqual([...s.orphaned(work,[],[])],['photo','actor'])
})
test('ambient color changes across scenes and stale media cannot override the latest selection',()=>{
 const colors={},ctx={$:()=>({style:{setProperty:(k,v)=>colors[k]=v}}),document:{createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:[250,30,10,255]})})})}};
 vm.runInNewContext(fs.readFileSync('ui/ambient.js','utf8'),ctx);
 let late;
 ctx.selectAmbient({colors:['#04091e','#2ce6cc','#8955ff']})({tagName:'VIDEO',readyState:0,addEventListener:(event,cb)=>late=cb});
 const first={...colors};
 const current=ctx.selectAmbient({colors:['#220d2d','#ff9578','#e64095']});
 const second={...colors};
 assert.equal(Object.keys(colors).length,5);
 for(const key of Object.keys(first))assert.notEqual(first[key],second[key]);
 late();assert.deepEqual(colors,second);
 current({tagName:'IMG',complete:true});
 assert.notEqual(colors['--base-a'],second['--base-a'])
})
test('ambient image sampling ignores transparent and gray pixels and preserves distinct accent hues',()=>{
 const ctx={};vm.runInNewContext(fs.readFileSync('ui/ambient.js','utf8'),ctx);
 const tones=ctx.artworkTones([0,0,0,255,255,0,0,0,0,255,0,255,0,255,0,255,0,0,255,255]);
 assert.deepEqual(Array.from(tones,t=>t.h),[120,240]);
 assert.equal(ctx.ambientPalette([]).length,5)
})
test('shared weather keeps only fresh results for the configured coordinates',async()=>{
 const app=fs.readFileSync('ui/app.js','utf8');
 const ctx={options:{meteo:true,lat:'51.5',lon:'-0.1'},localStorage:{},weather:null,report(){},
  invoke:async(name,pos)=>{assert.equal(name,'weather');assert.equal(pos.lat,51.5);return {weather_code:61}}};
 vm.runInNewContext(app.slice(app.indexOf('let weatherRequest='),app.indexOf('function setup()')),ctx);
 await ctx.refresh();
 assert.equal(ctx.weather.weather_code,61);
 assert.equal(ctx.weather.lat,undefined);
 ctx.invoke=async()=>{throw Error('offline')};
 await ctx.refresh();
 assert.equal(ctx.weather.weather_code,61);
 ctx.weather.fetched-=3600001;
 await ctx.refresh();
 assert.equal(ctx.weather,null);
 ctx.invoke=async()=>({weather_code:71});
 await ctx.refresh();
 let resolve;
 ctx.invoke=()=>new Promise(done=>{resolve=done});
 const slow=ctx.refresh();
 ctx.options.lon='1';
 ctx.invoke=async()=>{throw Error('offline')};
 await ctx.refresh();
 assert.equal(ctx.weather,null);
 resolve({weather_code:65});await slow;
 assert.equal(ctx.localStorage.weather,'null');
 ctx.invoke=async()=>({weather_code:3});
 await ctx.refresh();
 assert.equal(ctx.weather.weather_code,3);
 ctx.options.meteo=false;
 await ctx.refresh();
 assert.equal(ctx.weather,null);
 assert.equal(ctx.localStorage.weather,'null');
});

test('weather is independent of the selected wallpaper and its time zone',()=>{
 for(const f of ['app.js','index.html','pack.js','auto.js','production.js','scene.js','extend.js','thumbnails.js']){
  assert.doesNotMatch(fs.readFileSync('ui/'+f,'utf8'),/linkDaegu|isDaegu|대구 좌표 입력|weather\?\.location/);
 }
});
