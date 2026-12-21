// Local artwork only. Render one still at card resolution and release all decoders.
async function thumbnailBitmap(id,signal){
 const file=await asset(id);
 signal.throwIfAborted();
 if(!file)throw Error('미디어 파일을 찾을 수 없습니다');
 if(!file.type.startsWith('video/'))return createImageBitmap(file);
 const video=document.createElement('video'),url=URL.createObjectURL(file);
 video.muted=true;video.preload='auto';video.playsInline=true;
 function wait(event,start){
 return new Promise((resolve,reject)=>{
 const stop=()=>finish(signal.reason),timer=setTimeout(()=>finish(Error('영상 읽기 시간 초과')),9000);
 function finish(error){
 clearTimeout(timer);signal.removeEventListener('abort',stop);
 video['on'+event]=video.onerror=null;
 if(error)reject(error);else resolve()
 }
 signal.addEventListener('abort',stop,{once:true});
 video['on'+event]=()=>finish();video.onerror=()=>finish(Error('영상 재생 불가'));
 try{signal.throwIfAborted();start()}catch(e){finish(e)}
 })
 }
 try{
 await wait('loadeddata',()=>video.src=url);
 if(Number.isFinite(video.duration)&&video.duration>.2){
 await wait('seeked',()=>video.currentTime=Math.min(3,video.duration*.2))
 }
 return await createImageBitmap(video)
 }finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
async function thumbnailFrame(scene,target,signal){
 const s={...scene,sprites:scene.sprites||[]};
 if(!s.asset&&!s.shader&&!s.code)s.code='('+aurora.toString()+')(ctx,w,h,t,s,p)';
 const now=new Date(),local=s.daegu?new Date(now.getTime()+32400000):now;
 const hour=s.daegu?local.getUTCHours():local.getHours();
 const sample={hour,localHour:hour+local.getMinutes()/60,weather:s.daegu&&weather?.location!=='daegu'?null:weather};
 return drawReferenceFrames(target,s,signal,false,{maxWidth:420,maxHeight:260,time:now.getTime()/1000,sample,bitmap:thumbnailBitmap})
}
const thumbCache=new WeakMap(),thumbNodes=new WeakMap(),thumbQueue=new Set();
let thumbObserver,thumbBusy=0,thumbSize='';
function resetThumbnails(){
 thumbSize=view?.fullW+'x'+view?.fullH;
 releaseThumbnails($('library'))
}
function releaseThumbnails(container){
 for(const el of container.querySelectorAll?.('.thumbnail')||[]){
 thumbObserver?.unobserve(el);thumbQueue.delete(el);
 thumbNodes.get(el)?.controller?.abort()
 }
}
function observeThumbnail(el,scene,size){
 if(scene.empty){el.textContent='제작 대기 중';return}
 thumbNodes.set(el,{scene,size});
 if(!thumbObserver)thumbObserver=new IntersectionObserver(entries=>{
 for(const {target:node,isIntersecting} of entries){
 if(!node.isConnected)continue;
 const job=thumbNodes.get(node);
 job.visible=isIntersecting;
 if(isIntersecting)thumbQueue.add(node);
 else{thumbQueue.delete(node);thumbNodes.get(node)?.controller?.abort()}
 }
 pumpThumbnails()
 },{rootMargin:'120px'});
 thumbObserver.observe(el)
}
function pumpThumbnails(){
 while(thumbBusy<2&&thumbQueue.size){
 const el=thumbQueue.values().next().value;thumbQueue.delete(el);
 const job=thumbNodes.get(el);
 if(!el.isConnected||job.controller)continue;
 thumbBusy++;
 const control=job.controller=new AbortController();
 paintThumbnail(el,job.scene,control.signal,job.size).finally(()=>{
 if(control.signal.aborted&&job.visible&&el.isConnected)thumbQueue.add(el);
 job.controller=null;thumbBusy--;pumpThumbnails()
 })
 }
}
async function paintThumbnail(el,scene,signal,size){
 const target=size||{w:view?.fullW||1920,h:view?.fullH||1080};
 const key=target.w+'x'+target.h;
 try{
 const old=thumbCache.get(scene);
 const canvas=old?.key===key?old.canvas:await thumbnailFrame(scene,target,signal);
 if(!el.isConnected||signal.aborted)return;
 thumbCache.set(scene,{key,canvas});
 el.prepend(canvas);thumbObserver.unobserve(el)
 }catch(error){
 if(signal.aborted||!el.isConnected)return;
 el.title=String(error.message||error);
 el.textContent='미리보기 불가';thumbObserver.unobserve(el)
 }
}