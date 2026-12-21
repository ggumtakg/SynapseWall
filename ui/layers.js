function spriteSpec(p){
 const number=(v,min,max,def)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):def;
 return {name:String(p.name||'요소').slice(0,60),x:number(p.x,0,1,.5),y:number(p.y,0,1,.5),
 size:number(p.size,.025,.65,.18),motion:['float','glide','orbit','still','audio'].includes(p.motion)?p.motion:'float',
 period:number(p.period,3,300,18),interactive:p.interactive!==false}
}
builtins.push({title:'강변의 열기구 · 클릭과 드래그',asset:'builtin:spring',aligned:true,
 colors:['#87c6ed','#ffc591','#719e62'],speed:1,count:0,
 sprites:[{...spriteSpec({name:'열기구',x:.73,y:.18,size:.24,period:27}),asset:'builtin:balloon'}]});

// Approximate the opaque interior with at most eight horizontal strips per object.
function spriteMask(image){
 const canvas=document.createElement('canvas');canvas.width=16;canvas.height=8;
 const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,16,8);
 const data=ctx.getImageData(0,0,16,8).data,rows=[];
 let clear=false;
 for(let y=0;y<8;y++){
 let start=-1;
 for(let x=0;x<=16;x++){
 const alpha=x===16?0:data[(y*16+x)*4+3];
 if(x<16&&alpha<20)clear=true;
 if(alpha>=130){if(start<0)start=x}
 else if(start>=0){rows.push([start/16,y/8,(x-start)/16,1/8]);start=-1}
 }
 }
 return {clear,rows:rows.sort((a,b)=>b[2]-a[2]).slice(0,8)}
}
function spritePosition(s,t,volume){
 const a=t*Math.PI*2/s.period;
 switch(s.motion){
 case 'glide':return [((t/s.period+s.x+0.3)%1.6)-.3,s.y];
 case 'orbit':return [s.x+.07*Math.cos(a),s.y+.07*Math.sin(a)];
 case 'float':return [s.x+.035*Math.sin(a),s.y+.023*Math.cos(a*2)];
 case 'audio':return [s.x,s.y-.09*Math.min(1,volume||0)];
 default:return [s.x,s.y]
 }
}
async function mountSprites(scene,host){
 const layer=document.createElement('div');layer.className='spriteField';
 const items=[],resources=new Map(),videos=[];
 function dispose(){
 host.style.cursor='';layer.remove();
 for(const video of videos){video.pause();video.removeAttribute('src');video.load()}
 for(const r of resources.values())URL.revokeObjectURL(r.url)
 }
 try{
 for(const s of scene.sprites){
 let r=resources.get(s.asset);
 if(!r){
 const file=await asset(s.asset);if(!file)throw Error('요소 파일이 없습니다');
 r={url:URL.createObjectURL(file),video:file.type.startsWith('video/')};resources.set(s.asset,r)
 }
 const img=document.createElement(r.video?'video':'img');img.alt=s.name;img.draggable=false;
 if(r.video){
 img.muted=img.loop=img.playsInline=true;videos.push(img);
 await new Promise((ok,fail)=>{
 const timer=setTimeout(()=>finish(false),20000);
 function finish(valid){
 clearTimeout(timer);img.onloadeddata=img.onerror=null;
 valid?ok():fail(Error('영상 요소를 재생할 수 없습니다'))
 }
 img.onloadeddata=()=>finish(true);img.onerror=()=>finish(false);img.src=r.url
 });
 }else{img.src=r.url;await img.decode()}
 layer.append(img);
 const mask=s.interactive?(r.mask??=spriteMask(img).rows):[];
 items.push({s,img,mask,ratio:r.video?img.videoWidth/img.videoHeight:img.naturalWidth/img.naturalHeight,video:r.video,dx:0,dy:0,delay:0})
 }
 host.append(layer);
 }catch(e){dispose();throw e}
 let drag=null,down=false,W=1,H=1;
 const hit=(x,y)=>items.findLast(o=>o.rects?.some(([l,t,w,h])=>x*W>=l&&x*W<l+w&&y*H>=t&&y*H<t+h));
 function press(p){
 const o=hit(p.x,p.y);
 if(o)drag={o,x:p.x,y:p.y,dx:o.dx,dy:o.dy,start:o.time}
 down=true
 }
 function tick(input,p,v,t){
 const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return [];
 v??={x:0,y:0,w,h,fullW:w,fullH:h};W=v.fullW;H=v.fullH;
 if(p.down&&!down)press(p);
 if(drag){
 const {o,x,y,dx,dy}=drag;
 if(Math.hypot((p.x-x)*W,(p.y-y)*H)>4)drag.moved=true;
 if(drag.moved){
 o.dx=dx+p.x-x;o.dy=dy+p.y-y;
 if(!p.down&&o.frozen==null)o.delay+=t-drag.start
 }
 if(!p.down){
 if(!drag.moved){if(o.frozen!=null){o.delay+=t-o.frozen;o.frozen=null}else o.frozen=t}
 drag=null
 }
 }
 down=p.down;
 for(const o of items){
 o.time=t;
 const clock=drag?.o===o&&drag.moved?drag.start:t;
 const {s,img}=o,[x,y]=spritePosition(s,(o.frozen??clock)-o.delay,input.volume);
 const ih=s.size*H,iw=ih*o.ratio;
 if(o.video){if(o.frozen!=null){if(!img.paused)img.pause()}else if(img.paused)img.play().catch(()=>{})}
 const center=s.motion==='glide'?((x+o.dx+1.9)%1.6)-.3:x+o.dx;
 const l=center*W-iw/2,top=(y+o.dy)*H-ih/2;
 img.style.width=iw*w/v.w+'px';img.style.height=ih*h/v.h+'px';
 img.style.transform='translate3d('+(l-v.x)*w/v.w+'px,'+(top-v.y)*h/v.h+'px,0)';
 o.rects=o.mask.map(([a,b,c,d])=>[l+a*iw,top+b*ih,c*iw,d*ih])
 }
 const hover=drag?.o||hit(p.x,p.y);
 for(const o of items)o.img.classList.toggle('lit',o===hover||o.frozen!=null);
 host.style.cursor=hover?'grab':'';
 return items.flatMap(o=>o.rects)
 }
 return {hit,press,tick,dispose,pause(){for(const video of videos)if(!video.paused)video.pause()}}
}