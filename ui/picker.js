let lookupVersion=0,loadedFor='',retrieved=null;
const preferred=JSON.parse(localStorage.modelPreferences||'{}');
const group=()=>'chat';
const account=()=>$('billing').value+'/'+$('provider').value;
const prefKey=()=>account()+'/'+group();
function supports(provider,id,mode){
 const name=id.toLowerCase();
 if(mode==='video')return provider==='gemini'&&name.includes('omni');
 if(mode==='image')return provider==='codex'?name.startsWith('gpt-image'):/(nano-banana|gemini-.*image)/.test(name);
 if(provider==='claude')return name.startsWith('claude');
 if(provider==='gemini')return /^(gemini-|gemma-)/.test(name)&&!/(tts|embedding|live-|audio|omni|image|banana|robotics)/.test(name);
 return /^(gpt-|o[1-9]|chatgpt-)/.test(name)&&!/(image|audio|transcribe|realtime|tts|search-preview)/.test(name)
}
function currentModel(){
 return $('models').value==='manual'?$('model').value.trim():$('models').value
}
const effortPrefs=JSON.parse(localStorage.effortPreferences||'{}');
const effortKey=()=>account()+'/'+(currentModel()||'default');
const effortNames={none:'사용 안 함',minimal:'최소',low:'낮음',medium:'보통',high:'높음',xhigh:'매우 높음',max:'최대'};
function effortChoices(provider,api,id,levels){
 if(levels?.length)return [...new Set(levels.filter(e=>Object.hasOwn(effortNames,e)))];
 const basic=['low','medium','high'];
 if(!api){
 if(provider==='claude')return [...basic,'xhigh','max'];
 if(provider==='gemini')return ['none',...basic,'xhigh','max'];
 return [...basic,'xhigh']
 }
 if(provider==='codex'&&/^(gpt-[56]|o[134])/.test(id))return /gpt-(5\.[2-9]|6)/.test(id)?[...basic,'xhigh']:basic;
 if(provider==='claude'&&/^claude-(opus-(4-[5-9]|5)|sonnet-4-6)/.test(id))return basic;
 if(provider==='gemini'&&/^gemini-3/.test(id))return id.includes('flash')?['minimal',...basic]:['low','high'];
 return []
}
function fillEfforts(){
 const el=$('effort'),id=currentModel(),levels=retrieved?.find(o=>o.id===id)?.efforts;
 const opts=effortChoices($('provider').value,$('billing').value==='api',id,levels);
 el.replaceChildren();el.add(new Option('모델 기본값',''));
 for(const e of opts)el.add(new Option(effortNames[e]+' · '+e,e));
 const saved=effortPrefs[effortKey()];
 el.value=opts.includes(saved)?saved:'';el.disabled=!opts.length||$('models').disabled===true;
 $('effortHint').textContent=!opts.length?'지원 정보가 없어 기본값을 사용합니다.':levels?.length?'모델이 제공한 추론 수준입니다.':'지원 여부는 모델에 따라 다릅니다. 오류가 나면 기본값을 선택하세요.'
}
$('effort').onchange=()=>{effortPrefs[effortKey()]=$('effort').value;localStorage.effortPreferences=JSON.stringify(effortPrefs)};
$('model').oninput=fillEfforts;
$('quality').checked=localStorage.qualityReview!=='off';
$('quality').onchange=()=>localStorage.qualityReview=$('quality').checked?'on':'off';
function fillModels(items,info){
 const menu=$('models'),cli=$('billing').value==='cli';
 const preferredId=preferred[prefKey()];
 const old=menu.dataset.scope===prefKey()?menu.value:null;
 menu.dataset.scope=prefKey();menu.replaceChildren();
 if(cli)menu.add(new Option('CLI 기본 모델',''));
 else menu.add(new Option('모델 선택',''));
 const distinct=new Set();
 for(const {id,name} of items){
 if(distinct.has(id)||!id||id==='manual')continue;
 if(!cli&&!supports($('provider').value,id,group()))continue;
 distinct.add(id);
 const opt=new Option(name===id?id:name+'  ·  '+id,id);
 opt.title=id;menu.add(opt)
 }
 menu.add(new Option('모델 ID 직접 입력…','manual'));
 const picked=old||preferredId;
 if(picked==='manual'||distinct.has(picked))menu.value=picked;
 else if(!cli&&distinct.size===1)menu.value=[...distinct][0];
 else if(!cli&&!distinct.size)menu.value=items.length?'manual':'';
 $('model').hidden=menu.value!=='manual';
 fillEfforts();
 $('modelInfo').textContent=info||(distinct.size?distinct.size+'개 모델'+(cli?' · CLI에서 조회':' · API 목록에서 용도별로 분류'):'호환 모델을 찾지 못했습니다. ID를 직접 입력할 수 있습니다.')
}
function initialChoices(){return []}
async function loadModels(){
 const version=++lookupVersion;
 const provider=$('provider').value,api=$('billing').value==='api',key=api?$('key').value.trim():null;
 if(api&&!key){$('modelInfo').textContent='먼저 API 키를 입력하세요.';$('key').focus();return}
 $('reloadModels').disabled=true;$('modelInfo').textContent='모델 목록을 확인하고 있습니다…';
 try{
 const result=await invoke('list_models',{provider,key});
 if(version!==lookupVersion)return;
 loadedFor=account();retrieved=result;
 fillModels(result)
 }catch(e){
 if(version===lookupVersion)$('modelInfo').textContent=String(e)
 }finally{if(version===lookupVersion)$('reloadModels').disabled=false}
}
function resetModels(force=false){
 ++lookupVersion;$('reloadModels').disabled=false;
 if(force||loadedFor!==account()){retrieved=null;loadedFor='';$('model').value=''}
 if(retrieved){fillModels(retrieved);return}
 const cli=$('billing').value==='cli';
 fillModels(initialChoices(),cli?'스튜디오에서 모델 목록을 조회합니다.':group()==='chat'?'키 입력 후 목록 조회를 누르세요.':'추천 ID입니다. 접근 권한은 목록 조회로 확인하세요.');
 if(cli&&!$('studio').hidden)loadModels()
}
$('models').onchange=()=>{
 fillEfforts();
 const choice=$('models').value;
 $('model').hidden=choice!=='manual';
 if(choice==='manual')$('model').focus();
 else{preferred[prefKey()]=choice;localStorage.modelPreferences=JSON.stringify(preferred)}
};
$('reloadModels').onclick=loadModels;
$('key').oninput=()=>resetModels(true);

function panel(id){
 if(id==='collection'&&thumbSize!==view?.fullW+'x'+view?.fullH)library();
 for(const pane of document.querySelectorAll('.panel'))pane.hidden=pane.id!==id;
 for(const tab of document.querySelectorAll('[data-panel]'))tab.setAttribute('aria-pressed',String(tab.dataset.panel===id));
 document.body.classList.toggle('open',!!id);
 if(id==='studio'&&!retrieved&&$('billing').value==='cli'&&!$('reloadModels').disabled)loadModels()
}
for(const tab of document.querySelectorAll('[data-panel]'))tab.onclick=()=>panel($(tab.dataset.panel).hidden?tab.dataset.panel:'');
for(const close of document.querySelectorAll('[data-close]'))close.onclick=()=>panel('');
function focusView(on){
 panel('');document.body.classList.toggle('immersive',on);$('return').hidden=!on
}
$('focus').onclick=()=>focusView(true);
$('return').onclick=()=>focusView(false);
window.addEventListener('keydown',e=>{
 if($('overview').open||$('settings').open||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='Escape')focusView(false);
 else if(e.key.toLowerCase()==='f'&&!e.target.matches('input,textarea,select'))focusView(!document.body.classList.contains('immersive'))
});