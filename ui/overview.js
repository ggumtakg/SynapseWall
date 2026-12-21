// The overview only plays editor scenes. Desktop windows and their input routes stay untouched.
function overviewViews(list,mode){
 const full=displayTarget(list,'span',0);
 return full.tiles.map(({x,y,w,h},i)=>({
 index:mode==='individual'?i:0,
 view:mode==='span'?{x,y,w,h,fullW:full.w,fullH:full.h}:{x:0,y:0,w,h,fullW:w,fullH:h}
 }))
}
function sameRow(list){
 return list.length>1&&Math.max(...list.map(d=>d.y))<Math.min(...list.map(d=>d.y+d.h))&&
 [...list].sort((a,b)=>a.x-b.x).every((d,i,row)=>!i||row[i-1].x+row[i-1].w<=d.x)
}
let overviewItems=[],overviewStart=0,overviewScreens;
function positionOverview(){
 const list=overviewScreens;
 const layout=extensionLayout(list,0,$('overviewHeight').checked&&sameRow(list));
 const map=$('overviewMap');
 map.style.aspectRatio=layout.w+' / '+layout.h;
 map.style.width='min(100cqw, '+100*layout.w/layout.h+'cqh)';
 for(const d of layout.tiles){
 const tile=overviewItems[d.number-1].tile;
 Object.assign(tile.style,{left:d.x/layout.w*100+'%',top:d.y/layout.h*100+'%',width:d.w/layout.w*100+'%',height:d.h/layout.h*100+'%'})
 }
}
function overviewFrame(input){
 const now=Date.now()/1000;
 if(overviewScreens!==screens){$('overview').close();return}
 for(const {player,pos} of overviewItems){
 const video=player.media;
 if(!document.hidden&&mode!=='individual'&&video?.duration&&!video.seeking){
 const time=(now-overviewStart)%video.duration;
 if(Math.abs(video.currentTime-time)>.28)video.currentTime=time
 }
 player.frame(input,pos,document.hidden,weather,now)
 }
}
function clearOverview(){
 for(const item of overviewItems)item.player.dispose();
 overviewItems=[];overviewScreens=null;
 $('overviewMap').replaceChildren();$('overviewList').replaceChildren()
}
function showOverview(){
 clearOverview();
 overviewScreens=screens;
 overviewStart=Date.now()/1000;
 const shared=mode==='span',selectable=!shared&&screens.length>1;
 const height=$('overviewHeight');
 height.disabled=!sameRow(screens);
 height.checked=!height.disabled&&(localStorage.overviewHeight??localStorage.equalHeight)==='true';
 $('overviewMode').textContent=$('mode').selectedOptions[0].textContent+' · '+screens.length+'대';
 $('overviewStatus').textContent=selectable?'화면이나 아래 목록을 누르면 해당 디스플레이의 미리보기로 돌아갑니다.':'현재 배치를 미리 보고 있습니다. Esc 키로 돌아가세요.';
 overviewItems=overviewViews(screens,mode).map(({index,view},i)=>{
 const s=scenes[index],tile=document.createElement('div'),host=document.createElement('div'),badge=document.createElement('span'),entry=document.createElement('button');
 const title=s.empty?'빈 화면':s.title;
 tile.className='monitorTile';host.className='monitorScene';
 badge.textContent=s.empty?(i+1)+' · 빈 화면':String(i+1);
 tile.append(host,badge);$('overviewMap').append(tile);
 const label=(i+1)+'번 · '+view.w+' × '+view.h;
 entry.title=label+' · '+title;
 const caption=document.createElement('small');caption.textContent=label;
 const name=document.createElement('b');name.textContent=title;
 entry.append(caption,name);$('overviewList').append(entry);
 entry.disabled=!selectable;
 if(selectable){
 tile.classList.add('pickable');
 tile.onclick=entry.onclick=()=>{
 $('overview').close();
 if(mode==='clone')clonePreview=i;
 else if(current!==i){current=i;choose(scene())}
 renderScreens()
 }
 }
 const pos={x:.5,y:.5,down:false};
 tile.onpointermove=e=>{
 const rect=tile.getBoundingClientRect();
 const x=(view.x+view.w*(e.clientX-rect.left)/rect.width)/view.fullW;
 const y=(view.y+view.h*(e.clientY-rect.top)/rect.height)/view.fullH;
 if(mode==='individual')Object.assign(pos,{x,y});
 else for(const item of overviewItems)Object.assign(item.pos,{x,y})
 };
 const fail=e=>{if(tile.isConnected)$('overviewStatus').textContent=(i+1)+'번 미리보기 · '+String(e.message||e)};
 const player=createPlayer(host,()=>view,undefined,fail);
 player.play(s).then(()=>{
 if(shared&&player.media)Object.assign(player.media.style,{width:view.fullW/view.w*100+'%',height:view.fullH/view.h*100+'%',left:-view.x/view.w*100+'%',top:-view.y/view.h*100+'%'})
 }).catch(fail);
 return {tile,player,pos}
 });
 positionOverview();
 $('overview').showModal()
}
$('allDisplays').onclick=async()=>{
 if(running||$('overview').open)return;
 await refreshTarget();
 if(!running&&!$('overview').open)showOverview()
};
$('overviewHeight').onchange=()=>{
 localStorage.overviewHeight=String($('overviewHeight').checked);positionOverview()
};
$('closeOverview').onclick=()=>$('overview').close();
$('overview').onclose=clearOverview;