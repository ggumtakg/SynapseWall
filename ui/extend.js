// Only geometry and explicit reference images cross the provider boundary.
function neighbor(list,origin,side){
 const a=list[origin];
 if(!a||!['left','right'].includes(side))return null;
 const left=side==='left';
 const choices=[];
 for(const [i,b] of list.entries()){
 if(i===origin)continue;
 const gap=left?a.x-b.x-b.w:b.x-a.x-a.w;
 const top=Math.max(a.y,b.y),overlap=Math.min(a.y+a.h,b.y+b.h)-top;
 if(gap<0||overlap<=0)continue;
 choices.push({side,origin,destination:i,gap,overlap,sourceY:top-a.y,targetY:top-b.y,sw:a.w,sh:a.h,tw:b.w,th:b.h})
 }
 return choices.sort((x,y)=>x.gap-y.gap||y.overlap-x.overlap)[0]||null
}
function sameJoin(j){
 const other=neighbor(screens,j.origin,j.side);
 return !!other&&Object.keys(other).every(k=>other[k]===j[k])
}
function extensionFits(j){
 return mode==='individual'&&current===j.destination&&sameJoin(j)
}
function seamRange(j){
 return j.equalHeight?{sy:0,ty:0,source:j.sh,target:j.th}:
 {sy:j.sourceY,ty:j.targetY,source:j.overlap,target:j.overlap}
}
function joinInstruction(j,type,prompt){
 const left=j.side==='left',from=left?'LEFT':'RIGHT',to=left?'RIGHT':'LEFT';
 const r=seamRange(j);
 const scale=j.equalHeight?' Both panels have equal real-world height with aligned tops and bottoms. Ignore desktop Y offsets and pixel overlap. Map the joining edge by fractional screen height. Multiply source pixel lengths in BOTH axes by '+(j.th/j.sh).toFixed(6)+' for equal apparent object size. Continue slopes without distortion.':'';
 const hint='\nAdjacent wallpaper continuation. Reference 1 is the existing '+j.sw+'x'+j.sh+' wallpaper. The new '+j.tw+'x'+j.th+' display is on the '+from+' of that image. Source '+from+' edge from y='+r.sy+' to '+(r.sy+r.source)+' maps to target '+to+' edge from y='+r.ty+' to '+(r.ty+r.target)+' (top-down physical pixels, horizontal gap '+j.gap+'px).'+scale+' Align the shared edge only. The mapping does not constrain object height or composition elsewhere. Do not mirror, duplicate the original composition, draw frames or include the reference panel.';
 if(type==='edit')return hint;
 if(type==='cutout')return hint+' Use the references only for lighting and style. Return the requested isolated subject.';
 if(type==='image')return hint+' Paint ONLY the new neighboring area up to the shared boundary, full bleed.';
 if(prompt.startsWith('QUALITY REVIEW'))return hint+' Check continuity against reference 1 at the shared edge.';
 return hint+' Plan a new image base and only necessary motion layers. '
}
async function sourceReferences(scene,j,signal){
 const s=snapshot(scene);
 s.sprites??=[];
 if(!s.asset&&!s.shader&&!s.code)s.code='('+aurora.toString()+')(ctx,w,h,t,s,p)';
 const elements=new Map();
 if(s.asset&&media)elements.set(s.asset,media);
 const actors=$('stage').querySelectorAll('.spriteField img,.spriteField video');
 s.sprites.forEach((o,i)=>{if(actors[i])elements.set(o.asset,actors[i])});
 const now=new Date(),local=s.daegu?new Date(now.getTime()+32400000):now;
 const hour=s.daegu?local.getUTCHours():local.getHours();
 const sample={hour,localHour:hour+local.getMinutes()/60,weather:s.daegu&&weather?.location!=='daegu'?null:weather};
 const canvas=await drawReferenceFrames({w:j.sw,h:j.sh},s,signal,false,{elements,time:now.getTime()/1000,sample});
 return [canvas.toDataURL('image/jpeg',.93)]
}
let joinChoice=null,preparingSide=null;
function extensionLayout(list,origin,equal){
 if(!equal)return displayTarget(list,'span',0);
 const a=list[origin],tiles=[];
 let w=0;
 for(const [i,d] of [...list.entries()].sort(([,a],[,b])=>a.x-b.x)){
 if(d.y>=a.y+a.h||d.y+d.h<=a.y)continue;
 const width=d.w*a.h/d.h;
 tiles.push({number:i+1,x:w,y:0,w:width,h:a.h});
 w+=width
 }
 return {tiles,w,h:a.h}
}
function drawExtensionMap(side){
 const origin=Number($('originDisplay').value);
 const left=neighbor(screens,origin,'left'),right=neighbor(screens,origin,'right');
 joinChoice=side==='left'?left:side==='right'?right:left||right;
 const j=joinChoice;
 const equal=$('equalHeight').checked;
 if(j)j.equalHeight=equal;
 $('extendLeft').disabled=!left;$('extendRight').disabled=!right;
 $('extendLeft').setAttribute('aria-pressed',String(!!left&&j===left));
 $('extendRight').setAttribute('aria-pressed',String(!!right&&j===right));
 $('createExtension').disabled=!j;
 const layout=extensionLayout(screens,origin,equal),c=$('extensionMap'),ctx=c.getContext('2d');
 const k=Math.min((c.width-32)/layout.w,(c.height-28)/layout.h);
 ctx.clearRect(0,0,c.width,c.height);
 ctx.font='bold 24px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 layout.tiles.forEach(d=>{
 const i=d.number-1;
 const x=(c.width-layout.w*k)/2+d.x*k,y=(c.height-layout.h*k)/2+d.y*k;
 ctx.fillStyle=i===origin?'#455995':i===j?.destination?'#23776e':'#1b2d46';
 ctx.fillRect(x+2,y+2,d.w*k-4,d.h*k-4);
 ctx.fillStyle='#eefaff';
 const title=i===origin?' 원본':i===j?.destination?' 새 배경':'';
 ctx.fillText(d.number+title,x+d.w*k/2,y+d.h*k/2,d.w*k-8)
 });
 $('extensionInfo').textContent=j?(j.origin+1)+'번 원본 → '+(j.destination+1)+'번 새 배경 · '+j.tw+' × '+j.th+' · '+(equal?'전체 높이 '+j.sh+' → '+j.th+'px ('+Number((100*j.th/j.sh).toFixed(1))+'%)':'맞닿는 높이 '+j.overlap+'px')+(mode==='individual'?'':' · 개별 모드로 전환'):'옆으로 이어지는 화면이 없습니다. 디스플레이에서 원본 모니터를 확인하세요.'
}
function selectExtensionTarget(j){
 if(mode!=='individual'){
 const src=structuredClone(scene());
 scenes=screens.map(()=>structuredClone(src));
 mode='individual';$('mode').value=mode
 }
 current=j.destination;renderScreens()
}
function openExtensionDraft(work){
 const j=work.draft.join;
 if(!sameJoin(j)){status('저장된 모니터 배치와 달라 이어 그리기를 열 수 없습니다.');return}
 selectExtensionTarget(j);
 choose(listed(work));panel('studio')
}
$('extendScene').onclick=async()=>{
 if(running||scene()?.empty)return;
 await refreshTarget();
 const select=$('originDisplay');select.replaceChildren();
 screens.forEach((d,i)=>select.add(new Option((i+1)+'번 · '+d.w+' × '+d.h,String(i))));
 const largest=screens.reduce((best,d,i)=>d.w*d.h>screens[best].w*screens[best].h?i:best,0);
 select.value=String(mode==='individual'?current:mode==='span'?largest:clonePreview);
 select.disabled=mode==='individual';
 $('equalHeight').checked=localStorage.equalHeight==='true';
 $('extensionPrompt').value='';
 drawExtensionMap();$('extension').showModal()
};
$('originDisplay').onchange=()=>drawExtensionMap();
$('equalHeight').onchange=()=>{
 localStorage.equalHeight=String($('equalHeight').checked);
 drawExtensionMap(joinChoice?.side)
};
$('extendLeft').onclick=()=>drawExtensionMap('left');
$('extendRight').onclick=()=>drawExtensionMap('right');
$('closeExtension').onclick=()=>$('extension').close();
$('extension').onclose=()=>preparingSide?.abort();
$('createExtension').onclick=async()=>{
 if(!joinChoice||running||preparingSide)return;
 const j=joinChoice,source=scene(),controller=preparingSide=new AbortController();
 const ui=['originDisplay','extendLeft','extendRight','equalHeight','createExtension','extensionPrompt'];
 const disabled=ui.map(id=>$(id).disabled);
 for(const id of ui)$(id).disabled=true;
 $('extensionInfo').textContent='원본 전체 이미지를 준비하고 있습니다…';
 let references;
 try{
 references=await sourceReferences(source,j,controller.signal);
 await refreshTarget();controller.signal.throwIfAborted();
 if(!sameJoin(j)||source!==scene())throw Error('화면 구성이 변경되었습니다. 닫고 다시 열어 주세요.')
 }catch(e){$('extensionInfo').textContent='이어 그리기 준비 실패 · '+String(e);return}
 finally{preparingSide=null;ui.forEach((id,i)=>$(id).disabled=disabled[i])}
 const request='현재 배경의 '+(j.side==='left'?'왼쪽':'오른쪽')+' 화면에 풍경이 자연스럽게 이어지도록 새 배경을 그려줘. 원본의 화풍과 빛, 원근감을 유지해 줘. '+$('extensionPrompt').value.trim();
 $('extension').close();
 const before={mode,current,scenes:structuredClone(scenes)};
 selectExtensionTarget(j);
 previousScene=null;
 launch('new');
 if($('provider').value!=='codex'||$('billing').value!=='cli'){
 $('provider').value='codex';$('billing').value='cli';$('key').value='';providerUI()
 }
 $('prompt').value=request;
 const id=editing.id;
 await produceAuto(false,{join:j,references,daegu:!!source.daegu});
 if(editing?.id!==id)return;
 if(editing.draft||scene().empty){
 const reason=editing.messages.at(-1)?.text;
 if(sameJoin(j)&&screens.length===before.scenes.length){
 mode=before.mode;$('mode').value=mode;current=before.current;scenes=before.scenes;renderScreens();choose(scene())
 }
 if(reason)displayMessage(reason);
 status(projects.get(id)?.draft?'원래 미리보기를 복원했습니다. 작업 이어하기에서 다시 시작하세요.':'모델 설정을 확인하고 다시 시도하세요.')
 }else status((j.destination+1)+'번 화면에 이어 그렸습니다. 확인 후 바탕화면 적용을 누르세요.')
};