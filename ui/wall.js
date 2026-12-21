(async()=>{
 const i=Number(new URLSearchParams(location.search).get('i'));
 const {mode,scenes,screens,epoch}=JSON.parse(localStorage.active);
 const left=Math.min(...screens.map(d=>d.x)),top=Math.min(...screens.map(d=>d.y));
 const full={x:left,y:top,w:Math.max(...screens.map(d=>d.x+d.w))-left,h:Math.max(...screens.map(d=>d.y+d.h))-top};
 const tile=screens[i],d=mode==='span'?full:tile;
 view={x:tile.x-d.x,y:tile.y-d.y,w:tile.w,h:tile.h,fullW:d.w,fullH:d.h};
 await play(scenes[mode==='individual'?i:0]);
 if(media)Object.assign(media.style,{width:d.w/tile.w*100+'%',height:d.h/tile.h*100+'%',left:-view.x/tile.w*100+'%',top:-view.y/tile.h*100+'%'});
 let settings=JSON.parse(localStorage.options),weather=JSON.parse(localStorage.weather||'null');
 window.onstorage=()=>{settings=JSON.parse(localStorage.options);weather=JSON.parse(localStorage.weather||'null')};
 let sent=0,playing=true;
 onButtons=areas=>{
 if(!playing||settings.click==='off'||Date.now()-sent<75)return;
 sent=Date.now();
 const rects=areas.map(([x,y,w,h])=>{
 const l=Math.max(x+d.x,tile.x),t=Math.max(y+d.y,tile.y);
 return [l,t,Math.min(tile.x+tile.w,x+d.x+w)-l,Math.min(tile.y+tile.h,y+d.y+h)-t].map(Math.round)
 }).filter(([, ,w,h])=>w>0&&h>0&&w*h<tile.w*tile.h*.2);
 invoke('buttons',{rects});
 };
 const contains=(m,x,y)=>x>=m.x&&x<m.x+m.w&&y>=m.y&&y<m.y+m.h;
 window.__TAURI__.event.listen('frame',({payload:v})=>{
 const covered=m=>v.cover.some(([l,t,r,b])=>l<=m.x&&t<=m.y&&r>=m.x+m.w&&b>=m.y+m.h);
 const pause=settings.pause==='all'?screens.some(covered):settings.pause==='one'&&covered(tile);
 if(playing&&pause)invoke('buttons',{rects:[]});
 playing=!pause;
 const ref=mode==='clone'?screens.find(m=>contains(m,v.x,v.y))||d:d;
 const x=(v.x-ref.x)/ref.w,y=(v.y-ref.y)/ref.h;
 const down=!!(v.down&&v.press&&settings.click!=='off'&&(mode!=='individual'||contains(tile,...v.press)));
 if(!pause&&media?.duration&&mode!=='individual'){
 const target=((Date.now()-epoch)/1000)%media.duration;
 if(!media.seeking&&Math.abs(media.currentTime-target)>.28)media.currentTime=target;
 }
 frame(v,{x,y,down},pause,weather);
 });
})()