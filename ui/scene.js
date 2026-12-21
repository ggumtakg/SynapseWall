function aurora(ctx,w,h,t,s,p){
 const [night,a,b]=p.colors, v=s.volume, x=s.x*w,y=s.y*h;
 const g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,night);g.addColorStop(.72,a+'55');g.addColorStop(1,night);
 ctx.fillStyle=night;ctx.fillRect(0,0,w,h);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 ctx.globalCompositeOperation='lighter';
 function glow(x,y,r,color,alpha){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color+'00');
 ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}
 glow(w*.65,h*.4,h*.62,b,.22+v*.25);
 glow(x,y,h*.32,a,.25);
 const speed=t*p.speed;
 for(let i=1;i<=p.count;i++){
 const u=(i*.61803399)%1, k=(i*.293847)%1;
 ctx.globalAlpha=.38+.32*Math.sin(i+speed*1.6);
 ctx.fillStyle='#ffffff';const r=(1+i%3)*h/1350;
 ctx.fillRect((u*w+Math.sin(i+speed)*6+w)%w,(k*h-speed*(i%7+1)%h+h)%h,r,r);
 }
 for(let j=0;j<2;j++){
 const color=j?a:b;
 for(let line=0;line<54;line++){
 const f=line/54;
 ctx.beginPath();
 for(let i=0;i<=120;i++){
 const u=i/120,dx=u-s.x;
 const z=.49+.17*Math.sin(5*u+speed*.32+f*2+j*2)+.085*Math.cos(8*u-speed*.43+f*3)+.035*Math.sin(13*u+speed*.64+j)+f*.19-.23*Math.exp(-dx*dx*24)*(.62-s.y+v);
 ctx.lineTo(u*w,z*h);
 }
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,h*.0025);ctx.globalAlpha=(1-f)**2*.22+.02;
 ctx.stroke();
 }}
 if(s.down||s.dragged){p.star=[s.x,s.y]}
 const [sx,sy]=p.star||[.72,.28];
 const radius=h*(.036+.025*v);s.button(sx*w-radius,sy*h-radius,radius*2,radius*2);
 glow(sx*w,sy*h,radius*3,a,.45);
 ctx.globalAlpha=.92;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(sx*w,sy*h,radius,0,7);ctx.fill();
 if(s.clickAge<1){ctx.globalAlpha=1-s.clickAge;ctx.strokeStyle=a;ctx.beginPath();ctx.arc(s.clickX*w,s.clickY*h,h*.23*s.clickAge,0,7);ctx.stroke()}
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
 if(p.live){
 ctx.fillStyle='#020621';ctx.globalAlpha=Math.abs(s.hour-12)/40;ctx.fillRect(0,0,w,h);
 ctx.globalAlpha=.4;ctx.fillStyle='#fff';
 for(let i=0;i<Math.min(280,(s.weather?.weather_code>=51?160:0)+Math.floor(120*s.cpu));i++){
 ctx.fillRect(w*(i*.713%1),h*((i*.339+t*.62)%1),1,h*.014)}
 }
}
function run(draw){
 let ctx,p,last=false,start=0,cx=.5,cy=.5;
 self.onmessage=({data:d})=>{
 if(d.canvas){ctx=d.canvas.getContext('2d');p=d.params;return}
 if(!ctx)return;
 if(ctx.canvas.width!==d.w||ctx.canvas.height!==d.h){ctx.canvas.width=d.w;ctx.canvas.height=d.h}
 if(!last&&d.down){start=d.t;cx=d.x;cy=d.y}
 d.spectrum??=Array(32).fill(d.volume||0);
 d.bass=Math.max(...d.spectrum.slice(0,11));d.mid=Math.max(...d.spectrum.slice(11,22));d.treble=Math.max(...d.spectrum.slice(22));
 last=d.down;d.clickX=cx;d.clickY=cy;d.clickAge=d.t-start;
 ctx.save();ctx.clearRect(0,0,d.w,d.h);
 const rects=[];d.button=(x,y,w,h)=>rects.push([x,y,w,h]);
 ctx.setTransform(d.w/d.view.w,0,0,d.h/d.view.h,-d.view.x*d.w/d.view.w,-d.view.y*d.h/d.view.h);
 draw(ctx,d.view.fullW,d.view.fullH,d.t,d,p);
 ctx.restore();postMessage(rects);
 }
}
const builtins=[
 {title:'극광의 궤도',colors:['#04091e','#2ce6cc','#8955ff'],speed:.8,count:420,live:true},
 {title:'복숭아빛 황혼',colors:['#220d2d','#ff9578','#e64095'],speed:.55,count:260},
 {title:'빙하의 밤',colors:['#020e20','#4d9bff','#83e7ff'],speed:1.15,count:760,live:true}
];
const $=id=>document.getElementById(id);
const invoke=window.__TAURI__.core.invoke;
function dbOpen(){
 return new Promise((ok,fail)=>{
 const req=indexedDB.open('synapse',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('assets');
 req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
 })
}
async function asset(id,value){
 if(['builtin:spring','builtin:balloon'].includes(id)&&!value){
 const image=await fetch(id==='builtin:spring'?'Daegu-spring.png':'balloon.png');if(!image.ok)throw Error('대구 배경 파일을 찾지 못했습니다');
 return image.blob()
 }
 const db=await dbOpen();
 return new Promise((ok,fail)=>{
 const tx=db.transaction('assets',value?'readwrite':'readonly'),store=tx.objectStore('assets');
 const req=value?store.put(value,id):store.get(id);
 tx.oncomplete=()=>{ok(req.result);db.close()};tx.onabort=()=>fail(tx.error)
 })
}
let buttons=[],view=null,onButtons=()=>{},spriteAreas=[],media,spriteField,preview={x:.5,y:.5,down:false};
function report(e){if($('status'))$('status').textContent=String(e.message||e)}
// AI code only runs inside a Worker owned by an opaque-origin sandbox.
function bridge(){
 addEventListener('message',event=>{
 if(event.source!==parent||!event.ports[0]||typeof event.data!=='string')return;
 const port=event.ports[0];
 try{
 const url=URL.createObjectURL(new Blob([event.data],{type:'text/javascript'}));
 const task=new Worker(url);URL.revokeObjectURL(url);
 task.onmessage=e=>{if(Array.isArray(e.data))port.postMessage(e.data)};
 task.onerror=e=>port.postMessage({error:e.message||"장면 코드 실행 오류"});
 port.onmessage=e=>task.postMessage(e.data,e.data.canvas?[e.data.canvas]:[]);
 }catch(e){port.postMessage({error:e.message})}
 });
}
function isolatedWorker(source){
 const iframe=document.createElement('iframe'),channel=new MessageChannel();
 iframe.hidden=true;iframe.setAttribute('sandbox','allow-scripts');
 iframe.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-synapse\'; worker-src blob:"><script nonce="synapse">('+bridge.toString()+')()<\/script>';
 const port=channel.port1;
 const proxy={postMessage:(...args)=>port.postMessage(...args),terminate:()=>{port.close();iframe.remove()}};
 port.onmessage=e=>e.data.error?proxy.onerror?.({message:e.data.error}):proxy.onmessage?.(e);
 iframe.onload=()=>iframe.contentWindow.postMessage(source,'*',[channel.port2]);
 document.body.appendChild(iframe);
 return proxy;
}
function createPlayer(host,viewport,notify=()=>{},fail=report){
let korea=false,serial=0,renderers=[],media,url,spriteField=null,spriteAreas=[];
function publishAreas(){
 notify(renderers.flatMap(r=>r.areas),spriteAreas)
}
function attachRenderer(host,params){
 const canvas=document.createElement('canvas');host.append(canvas);
 const off=canvas.transferControlToOffscreen();
 const code=params.code?'function(ctx,w,h,t,s,p){\n'+params.code+'\n}':aurora.toString();
 const source=params.shader?'('+render3D.toString()+')()':'('+run.toString()+')('+code+')';
 let worker;
 if(params.code||params.shader)worker=isolatedWorker(source);
 else{
 const blob=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 worker=new Worker(blob);URL.revokeObjectURL(blob)
 }
 const r={worker,areas:[],first:true,busy:false,stop(){clearTimeout(r.timer);worker.terminate();canvas.remove();r.dead=true;r.areas=[]}};
 renderers.push(r);
 worker.onerror=e=>{fail(e);r.stop();publishAreas()};
 worker.onmessage=e=>{
 if(r.dead)return;
 r.first=false;r.busy=false;clearTimeout(r.timer);
 if(Array.isArray(e.data)){r.areas=e.data.filter(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)).slice(0,32);publishAreas()}
 };
 worker.postMessage({canvas:off,params},[off])
}
async function play(scene){
 spriteField?.dispose();spriteField=null;
 const token=++serial;korea=!!scene.daegu;spriteAreas=[];
 for(const r of renderers)r.stop();
 renderers=[];notify([],[]);
 if(url)URL.revokeObjectURL(url);
 media?.pause?.();media=null;
 host.replaceChildren();
 if(scene.empty)return;
 if(scene.asset){
 const file=await asset(scene.asset);if(token!==serial)return;
 if(!file)throw Error('저장된 미디어가 없습니다');
 media=document.createElement(file.type.startsWith('video')?'video':'img');
 if(scene.aligned)media.style.objectFit='fill';
 media.loop=media.muted=media.autoplay=true;media.src=url=URL.createObjectURL(file);
 media.onerror=()=>fail('이 형식은 재생할 수 없습니다');host.append(media);
 }
 if(scene.shader)attachRenderer(host,{...scene,code:undefined});
 const underlay=!scene.shader&&!scene.asset;
 if(underlay)attachRenderer(host,scene);
 if(scene.sprites?.length){
 const field=await mountSprites(scene,host);
 if(token!==serial){field.dispose();return}
 spriteField=field
 }
 if(scene.code&&!underlay)attachRenderer(host,{...scene,shader:undefined});
}
function frame(input,pos,pause,weather,time=Date.now()/1000){
 const view=viewport();
 if(media?.pause){if(pause&&!media.paused)media.pause();if(!pause&&media.paused)media.play().catch(()=>{})}
 if(spriteField){
 if(pause)spriteField.pause();
 else{spriteAreas=spriteField.tick(input,pos,view,time);publishAreas()}
 }
 if(pause||!renderers.length)return;
 const box=host;
 if(!box.clientWidth||!box.clientHeight)return;
 const native=box.classList?.contains('wall')&&view;
 const w=native?view.w:Math.max(1,Math.round(box.clientWidth*devicePixelRatio));
 const h=native?view.h:Math.max(1,Math.round(box.clientHeight*devicePixelRatio));
 const clock=new Date(),local=korea?new Date(clock.getTime()+32400000):clock;
 const hour=korea?local.getUTCHours():local.getHours();
 const localHour=hour+(korea?local.getUTCMinutes():local.getMinutes())/60+local.getSeconds()/3600;
 if(korea&&weather?.location!=='daegu')weather=null;
 for(const r of renderers){
 if(r.busy||r.dead)continue;
 r.busy=true;
 r.timer=setTimeout(()=>{r.stop();publishAreas();fail('그리기 중단 · 장면 코드가 응답하지 않습니다')},r.first?20000:6000);
 r.worker.postMessage({...pos,w,h,localHour,view:view||{x:0,y:0,w,h,fullW:w,fullH:h},t:time,hour,weather,volume:input.volume,spectrum:input.audio_state===2?Array(32).fill(input.volume):input.spectrum,cpu:input.cpu,ram:input.ram/100});
 }
}
return {play,frame,get media(){return media},get field(){return spriteField},dispose:()=>play({empty:true})}
}
let primaryPlayer;
async function play(scene){
 primaryPlayer??=createPlayer($('stage'),()=>view,(areas,sprites)=>{
 buttons=areas;spriteAreas=sprites;onButtons([...areas,...sprites])
 });
 buttons=[];spriteAreas=[];spriteField=null;media=null;
 await primaryPlayer.play(scene);
 media=primaryPlayer.media;spriteField=primaryPlayer.field
}
function frame(...args){primaryPlayer?.frame(...args)}