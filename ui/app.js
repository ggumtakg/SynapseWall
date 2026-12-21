let screens=[],current=0,scenes=[],mode='individual',saved=JSON.parse(localStorage.library||'[]');
let options=JSON.parse(localStorage.options||'null')||{click:'buttons',pause:'one',audio:false,meteo:false,lat:'',lon:''};
options.startup??=true;
let weather=JSON.parse(localStorage.weather||'null');
const scene=()=>scenes[current];
const status=msg=>$('status').textContent=msg;
window.onunhandledrejection=e=>report(e.reason);
function choose(s,preview=false){
 if(running&&!preview)return;
 const sampleAmbient=selectAmbient(s);
 scenes[current]=structuredClone(s);
 if(!preview)selectWork(s);
 scenes[current].workId=editing.id;
 if(!preview&&screens.length)renderScreens();
 $('title').value=s.title;play(s).then(()=>{if(s.asset)sampleAmbient(media)}).catch(report);
 if(!preview)status(s.empty?'새 작업 · 미리보기 전용':editing.draft?'제작 중 · 미리보기 전용':'미리보기 전용');
 if(preview){$('stage').classList.remove('blank');$('export').disabled=false;$('apply').disabled=!!draft?.join||mode==='individual'&&scenes.some(x=>x.empty)}
}
function renderScreens(){
 showTarget();
 document.querySelector('[data-panel="display"]').textContent=mode==='individual'?'디스플레이 '+(current+1):mode==='span'?'늘리기':'복제';
 $('screens').replaceChildren();
 for(const [i,m] of screens.entries()){
 const btn=document.createElement('button');
 btn.className=(mode==='span'||i===(mode==='clone'?clonePreview:current))?'selected':'';
 btn.textContent=(i+1)+'번  ·  '+m.w+' × '+m.h;
 const label=document.createElement('span');label.textContent=scenes[mode==='individual'?i:0]?.title||'빈 화면';
 btn.append(label);
 btn.title=m.id+'  ('+m.x+', '+m.y+')';
 btn.onclick=()=>{if(mode==='clone'){clonePreview=i;renderScreens()}else if(mode==='individual'){current=i;choose(scene())}};
 $('screens').append(btn);
 }
}
const hiddenItems=new Set(JSON.parse(localStorage.hiddenItems||'[]'));
function storeHidden(){
 localStorage.hiddenItems=JSON.stringify([...hiddenItems]);library()
}
$('showBuiltins').onclick=()=>{hiddenItems.clear();storeHidden()};
function library(){
 $('showBuiltins').hidden=!hiddenItems.size;
 resetThumbnails();
 $('library').replaceChildren();
 for(const s of [...works().map(listed),...builtins.filter(b=>!hiddenItems.has(b.title))]){
 const card=document.createElement('button'),art=document.createElement('div'),name=document.createElement('span');
 name.textContent=s.title;card.title=s.title;
 const badge=document.createElement('small');
 badge.textContent=projects.get(s.workId)?.draft?'제작 중':s.sprites?.length?'HTML · '+s.sprites.length:s.shader?'WebGL 2':s.asset?'미디어':s.code?'Canvas':'';
 art.className='thumbnail';
 if(badge.textContent)art.append(badge);
 observeThumbnail(art,projects.get(s.workId)?.scene||s);
 card.append(art,name);card.onclick=()=>{const work=projects.get(s.workId);if(work?.draft?.join)return openExtensionDraft(work);if(usesOutput(s))askForSound();if(s.daegu)linkDaegu();choose(s)};
 const wrap=document.createElement('article'),del=document.createElement('button');
 del.className='removeWork';del.textContent=s.workId?'삭제':'숨기기';
 del.title=s.title+' '+del.textContent;
 del.onclick=()=>{if(s.workId)return deleteWork(s.workId);hiddenItems.add(s.title);storeHidden()};
 wrap.append(card,del);$('library').append(wrap);
 }
}
$('title').oninput=()=>scene().title=$('title').value;
$('mode').onchange=()=>{
 const picked=scene();mode=$('mode').value;current=0;clonePreview=0;
 choose(mode==='individual'?scene():picked)
};
$('save').onclick=()=>saveCopy();
$('export').onclick=()=>exportScene(structuredClone(scene()));
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const file=$('file').files[0];if(!file)return;
 $('file').value='';
 if(/\.synwall$/i.test(file.name))return importScene(file);
 if(!allowed.includes(file.type))throw Error('지원하지 않는 형식입니다');
 const id=crypto.randomUUID();await asset(id,file);
 choose({...builtins[0],title:file.name,asset:id});$('file').value='';
};
$('apply').onclick=async()=>{
 if((mode==='individual'?scenes:[scenes[0]]).some(s=>s.empty)){status('빈 화면을 먼저 완성하세요');return}
 $('apply').disabled=true;
 try{
 await refreshTarget();
 if((mode==='individual'?scenes:[scenes[0]]).some(s=>s.empty)){status('변경된 화면의 배경을 먼저 지정하세요');return}
 await applyScenes();renderSets();status('모니터 '+screens.length+'대에 적용했습니다');
 }finally{$('apply').disabled=false}
};
async function applyScenes(config={screens,scenes,mode}){
 const {mode:layout}=config;
 const before=localStorage.active;
 localStorage.active=JSON.stringify({...config,epoch:Date.now()});
 try{await invoke('apply',{mode:layout})}
 catch(e){if(before)localStorage.active=before;else localStorage.removeItem('active');throw e}
}
$('stop').onclick=async()=>{await invoke('apply',{mode:null});localStorage.removeItem('active');renderSets();status('배경을 해제했습니다')};
const daegu={lat:'35.87028',lon:'128.59111'};
function isDaegu(o){return Math.abs(+o.lat-35.87028)<.1&&Math.abs(+o.lon-128.59111)<.1}
$('daegu').onclick=e=>{e.preventDefault();$('meteo').checked=true;$('lat').value=daegu.lat;$('lon').value=daegu.lon};
function linkDaegu(){
 if(options.meteo&&isDaegu(options))return;
 if(confirm('대구 날씨를 연결할까요? 재생 설정의 공통 날씨 위치를 대구로 바꾸고 15분마다 Open-Meteo에 대구 좌표를 보냅니다. 취소하면 한국 시각만 반영합니다.')){
 options={...options,...daegu,meteo:true};setup()
 }
}
async function refresh(){
 let result=null;
 if(options.meteo){
 const config=options;
 try{
 result=await invoke('weather',{lat:+options.lat,lon:+options.lon});
 result.location=isDaegu(options)?'daegu':'custom';result.fetched=Date.now()
 }catch(e){report(e);if(weather&&Date.now()-weather.fetched<3600000&&weather.location==='daegu'&&isDaegu(options))result=weather}
 if(config!==options)return;
 }
 weather=result;localStorage.weather=JSON.stringify(result);
}
function setup(){
 localStorage.options=JSON.stringify(options);
 invoke('sound',{on:options.audio}).catch(report);refresh()
}
$('soundIndicator').onclick=$('options').onclick=()=>{
 for(const [k,v] of Object.entries(options))$(k)[typeof v==='boolean'?'checked':'value']=v;
 $('settings').showModal()
};
$('cancel').onclick=()=>$('settings').close();
$('confirm').onclick=async()=>{
 if($('meteo').checked&&(!$('lat').value||!$('lon').value||Math.abs(+$('lat').value)>90||Math.abs(+$('lon').value)>180)){alert('위도와 경도를 확인하세요');return}
 try{await invoke('startup',{enabled:$('startup').checked})}catch(e){alert(e);return}
 options=Object.fromEntries(Object.entries(options).map(([k,v])=>[k,$(k)[typeof v==='boolean'?'checked':'value']]));
 $('settings').close();setup()
};

let needsLogin=false;
$('connect').onclick=async()=>{
 if(needsLogin&&!confirm('기본 브라우저에서 Codex의 ChatGPT 로그인을 시작합니다. 로그인하면 기존 Codex 계정 설정이 바뀔 수 있습니다. 계속할까요?'))return;
 $('connect').disabled=true;$('connection').textContent=needsLogin?'브라우저에서 로그인하세요':'확인 중…';
 try{
 await invoke('codex_account',{login:needsLogin});needsLogin=false;
 $('connection').textContent='ChatGPT 로그인 확인됨';$('connect').textContent='다시 확인';
 if($('provider').value==='codex'&&$('billing').value==='cli')resetModels(true)
 }catch(e){
 needsLogin=true;$('connection').textContent='ChatGPT 로그인 확인 필요';$('connect').textContent='로그인';chat(String(e))
 }finally{$('connect').disabled=false}
};
function imageOptions(){
 const cli=$('billing').value==='cli',codex=$('provider').value==='codex';
 $('codexAccount').hidden=!(cli&&codex);
 $('modelSettings').querySelector('summary').textContent=$('provider').selectedOptions[0].textContent+' · '+(cli?'기존 CLI 로그인':'API 키 · 별도 과금')+' · 모델 설정';
 $('notice').textContent=!cli?'API 사용료가 발생합니다. 설계와 제작 전에 요청 수를 확인합니다.':codex?'ChatGPT 로그인과 Codex 한도를 사용합니다. AI가 필요에 따라 배경과 투명 이미지를 생성합니다.':'선택한 CLI로 그래픽 코드를 제작합니다. 직접 첨부한 이미지·영상도 활용합니다.'
}
function providerUI(){
 $('keys').hidden=$('billing').value==='cli';
 resetModels();imageOptions()
}
$('provider').onchange=$('billing').onchange=()=>{$('key').value='';providerUI()};
providerUI();
const examples=Array.from(document.querySelectorAll('.example'));
for(const b of examples)b.onclick=()=>{$('prompt').value=b.textContent;$('prompt').focus()};
function chat(text,mine=false){
 displayMessage(text,mine);
 if(editing&&running)editing.messages.push({text,mine})
}
function promptFor(s,request,free,kind){
 const {asset,workId,sprites,...config}=s;
 if(kind==='shader')return 'Return only JSON {"title":"Korean name","colors":["#rrggbb","#rrggbb","#rrggbb"],"shader":"GLSL ES 3.00 code","button":null} with a 3D ray marched scene. No tools or files. Define vec4 scene(vec2 pixel) with bottom-left origin. No main, #version, uniforms or output declarations. Provided uniforms: vec2 resolution (full virtual size), mouse (normalized bottom left); float spectrum[32] (live output bands 0..1 from bass to treble), time (seconds), volume, cpu, ram, hour, weather (-1 when absent), down (1 while dragging the button), vec2 press (initial normalized press point, bottom left). If a button is requested render a visible control and provide button [left,top,width,height] normalized from TOP left in JSON, otherwise null. Use bounded loops, up to 70 steps. '+(asset?'Use transparent background over local media.':'Opaque background.')+' Current: '+JSON.stringify(s.empty?{}:config)+' Request: '+request;
 return 'Return ONLY valid JSON, no markdown. Do not use tools, access files or run commands. Design an animated desktop wallpaper. Respond with {"title":"short Korean name","colors":["#rrggbb","#rrggbb","#rrggbb"],"speed":1,"count":300,"live":true'+(free?',"code":"JavaScript function body"':'')+'}. '+
 (free?'Write a self-contained Canvas2D draw function BODY only. Arguments ctx,w,h,t,s,p. w,h are full virtual scene pixels. ctx is clipped and transformed for this monitor. Do not reset transform. t is Unix seconds. Draw every frame from time with deterministic math across monitors. s.x,s.y normalized mouse, s.spectrum is a real Windows output array of 32 levels 0..1 from 25Hz to 18kHz, s.bass,s.mid,s.treble are grouped levels. Never access microphones or Web Audio. s.volume,s.cpu,s.ram 0..1, s.hour local, s.localHour fractional, s.weather nullable {temperature_2m,weather_code,precipitation,wind_speed_10m,sunrise,sunset} with Unix seconds for sun times. s.down true only on interactive button press or drag. s.clickX,s.clickY normalized initial point, s.clickAge seconds. For clickable objects DRAW a visible button and call s.button(left,top,width,height) each frame in pixels. Check initial point for drags. Persist state on p. No imports, DOM, network or timers. '+(asset?'Transparent overlay above existing local media.':'Fill background.'):'Adjust the aurora preset. speed 0.1 to 3, count 0 to 1500, live toggles weather/time/CPU response.')+
 '\nCurrent wallpaper: '+JSON.stringify(s.empty?{}:config)+'\nUser request: '+request;
}
function parse(text,base,free,kind){
 const o=JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1));
 if(!Array.isArray(o.colors)||o.colors.length!==3||!o.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c))||free&&(!o.code||typeof o.code!=='string'))throw Error('장면 형식을 확인할 수 없습니다');
 if(kind==='shader'){
 if(typeof o.shader!=='string'||!/\bscene\s*\(/.test(o.shader))throw Error('3D 셰이더 응답 오류');
 return {...cleanScene({title:String(o.title||'3D 장면').slice(0,55),colors:o.colors,shader:o.shader,button:o.button,speed:1,count:0}),asset:base.asset}
 }
 return {title:String(o.title||'새 장면').slice(0,55),colors:o.colors,speed:Math.min(3,Math.max(.1,Number(o.speed)||1)),count:Math.min(1500,Math.max(0,Number(o.count)||0)),live:!!o.live,code:free?o.code:undefined,asset:free?base.asset:undefined}
}
function pointer(e){
 const r=$('stage').getBoundingClientRect();preview.x=(e.clientX-r.left)/r.width;preview.y=(e.clientY-r.top)/r.height;
}
$('stage').onpointermove=pointer;
$('stage').onpointerdown=e=>{
 pointer(e);
 if(spriteField?.hit(preview.x,preview.y)){
 $('stage').setPointerCapture(e.pointerId);preview.down=true;spriteField.press(preview);return
 }
 const c=$('stage').querySelector('canvas');if(!c)return;
 const x=preview.x*view.fullW,y=preview.y*view.fullH;
 if(buttons.some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h)){$('stage').setPointerCapture(e.pointerId);preview.down=true}
};
$('stage').onlostpointercapture=()=>preview.down=false;
window.addEventListener('DOMContentLoaded',async()=>{
 await loadWorks();
 await loadSets();
 screens=await invoke('monitors');if(!screens.length)throw Error('연결된 모니터가 없습니다');
 scenes=screens.map(()=>structuredClone(builtins[0]));
 const active=JSON.parse(localStorage.active||'null');
 if(active){
 mode=active.mode;$('mode').value=mode;
 scenes=screens.map((d,i)=>active.scenes[active.screens.findIndex(m=>m.id===d.id)]||active.scenes[i]||active.scenes[0]);
 if(mode!=='individual')scenes[0]=active.scenes[0]
 }
 setup();setInterval(refresh,900000);library();renderSets();choose(scene());
 window.addEventListener('focus',()=>{if(!running)refreshTarget().catch(report)});
 if(options.startup)invoke('startup',{enabled:true}).catch(report);
 if(active){
 const restore={screens,scenes:active.setId&&mode!=='individual'?scenes.slice(0,1):scenes,mode,setId:active.setId,setVersion:active.setVersion};
 const prior=localStorage.active;
 try{await applyScenes(restore);status('마지막 배경을 복원했습니다')}
 catch{setTimeout(()=>{if(localStorage.active===prior)applyScenes(restore).catch(report)},4500)}
 }
 await window.__TAURI__.event.listen('frame',({payload:v})=>{if(!document.hidden)displaySound(v);frame(v,preview,document.hidden||$('overview').open,weather);if($('overview').open)overviewFrame(v)});
});