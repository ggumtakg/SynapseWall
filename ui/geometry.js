// AI, preview and render probes use the same top-left physical pixel coordinates.
function displayTarget(list,mode,index){
 if(!list.length||list.some(d=>![d.x,d.y,d.w,d.h].every(Number.isInteger)||d.w<=0||d.h<=0))throw Error('모니터 배치와 해상도를 확인하세요.');
 const left=Math.min(...list.map(d=>d.x)),top=Math.min(...list.map(d=>d.y));
 const displays=list.map(({x,y,w,h},i)=>({number:i+1,x:x-left,y:y-top,w,h}));
 const desktop={w:Math.max(...displays.map(d=>d.x+d.w)),h:Math.max(...displays.map(d=>d.y+d.h))};
 const ref=mode==='span'?desktop:mode==='clone'?displays.reduce((a,b)=>a.w*a.h>=b.w*b.h?a:b):displays[index];
 const {w,h}=ref;
 const tiles=mode==='span'?displays:(mode==='clone'?displays:[ref]).map(d=>({...d,x:0,y:0}));
 return {mode,selected:mode==='individual'?index+1:null,desktop,displays,w,h,tiles}
}
function targetText(t){
 const name=t.mode==='span'?'늘리기':t.mode==='clone'?'복제':'디스플레이 '+t.selected;
 return name+' · '+t.w+' × '+t.h+(t.mode==='clone'?' 기준':'')
}
function targetPrompt(t,cutout=false){
 const {w,h,mode}=t;
 const normalized=t.tiles.map(d=>{
 const W=mode==='clone'?d.w:w,H=mode==='clone'?d.h:h;
 return [d.x/W,d.y/H,(d.x+d.w)/W,(d.y+d.h)/H].map(n=>Number(n.toFixed(5)))
 });
 const rules=mode==='span'?
 'Compose a SINGLE continuous panorama across all visible rectangles. Areas outside their union are invisible. Do not split faces, text, controls or focal points across seams or gaps. Keep horizon and motion continuous across tiles. Use full world coordinates, never repeat the scene on each tile.':
 mode==='clone'?'One identical scene repeated on each monitor, NOT a panorama. Adapt code to each independent width and height. Keep main subjects in the center safe area shared by all center-cover crops.':
 'Design for display '+t.selected+' ONLY. Its local origin is (0,0). Other displays are context, not extra canvas.';
 return '\nDisplay geometry in physical pixels, origin top-left, x right, y down. '+mode+' target '+w+'x'+h+' ('+(w/h).toFixed(4)+':1). Desktop layout '+JSON.stringify(t.displays)+'. Visible target rectangles '+JSON.stringify(t.tiles)+'. Normalized visible [left,top,right,bottom] per target: '+JSON.stringify(normalized)+'. '+rules+
 (cutout?' This is placement context only. Return one isolated tightly cropped transparent subject, not the scene.':' Respect the target aspect ratio and use the visible area edge to edge. Media uses centered cover. If the image format cannot match the target, compose all essential content inside the centered target-aspect crop, with expendable scenery outside it. Never depict monitors, desktop UI, bezels, guides, borders or a mockup. Use normalized coordinates relative to the full target; keep the required shader origin convention.')
}
function probeView(t,n){
 if(!t){
 const w=n===2?960:640,h=360;
 return {x:0,y:0,w,h,fullW:w,fullH:h}
 }
 const {x,y,w,h}=t.tiles[n%t.tiles.length];
 return {x,y,w,h,fullW:t.mode==='clone'?w:t.w,fullH:t.mode==='clone'?h:t.h}
}
let clonePreview=0;
function showTarget(){
 const t=displayTarget(screens,mode,current);
 const size=mode==='clone'?t.tiles[clonePreview]||t.tiles[0]:t;
 const {w,h}=size;
 view={x:0,y:0,w,h,fullW:w,fullH:h};
 $('previewArea').style.aspectRatio=w+' / '+h;
 $('previewArea').style.width='min(100cqw, '+100*w/h+'cqh)';
 $('targetInfo').textContent=targetText(t)+(mode==='span'?' · '+screens.length+'대':mode==='clone'?' · 미리보기 '+size.number+'번':'');
 const guides=$('guides');guides.replaceChildren();
 const masks=[];
 if(mode==='span'&&t.tiles.length>1)for(const tile of t.tiles){
 const box=document.createElement('div');
 Object.assign(box.style,{left:tile.x/w*100+'%',top:tile.y/h*100+'%',width:tile.w/w*100+'%',height:tile.h/h*100+'%'});
 box.textContent=String(tile.number);guides.append(box);
 const x=tile.x/(w-tile.w||1)*100,y=tile.y/(h-tile.h||1)*100;
 masks.push('linear-gradient(black,black) '+x+'% '+y+'% / '+tile.w/w*100+'% '+tile.h/h*100+'% no-repeat')
 }
 $('stage').style.mask=masks.join(',');
 return t
}
async function refreshTarget(){
 const latest=await invoke('monitors');
 displayTarget(latest,mode,0);
 if(JSON.stringify(latest)!==JSON.stringify(screens)){
 const selected=scenes[current],id=screens[current]?.id;
 const next=latest.map(d=>scenes[screens.findIndex(old=>old.id===d.id)]||structuredClone(builtins[0]));
 current=mode==='individual'?Math.max(0,latest.findIndex(d=>d.id===id)):0;
 if(selected)next[current]=selected;
 screens=latest;scenes=next;clonePreview=0;
 renderScreens()
 }
 return displayTarget(screens,mode,current)
}