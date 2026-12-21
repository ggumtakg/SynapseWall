// Extract hues locally. Lift very dark scenes to a readable editor background.
function ambientTone(r,g,b){
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b),delta=hi-lo;
 const sector=!delta?0:hi===r?(g-b)/delta:hi===g?2+(b-r)/delta:4+(r-g)/delta;
 return {h:(sector*60+360)%360,chroma:delta,light:(hi+lo)/510}
}
function artworkTones(pixels){
 const bins=Array.from({length:24},()=>({score:0,r:0,g:0,b:0}));
 for(let i=0;i<pixels.length;i+=4){
 const r=pixels[i],g=pixels[i+1],b=pixels[i+2],tone=ambientTone(r,g,b);
 if(tone.chroma<18||pixels[i+3]<80)continue;
 const weight=tone.chroma* Math.min(1,tone.light*4)*pixels[i+3]/255;
 const bin=bins[Math.round(tone.h/15)%24];
 bin.score+=weight;bin.r+=weight*r;bin.g+=weight*g;bin.b+=weight*b
 }
 const ranked=bins.filter(v=>v.score).sort((a,b)=>b.score-a.score);
 if(!ranked.length)return [];
 const tones=ranked.map(v=>ambientTone(v.r/v.score,v.g/v.score,v.b/v.score));
 const other=tones.find((v,i)=>ranked[i].score>=ranked[0].score*.08&&Math.abs((v.h-tones[0].h+540)%360-180)>34);
 return other?[tones[0],other]:[tones[0]]
}
function ambientPalette(tones){
 const [a,b]=tones.filter(v=>v.chroma>=16);
 if(!a)return ['#64778b','#899eb1','#c7d5de','#92a2c2','#556579'];
 const h=a.h,k=b?.h??h+44;
 const boost=v=>Math.round(Math.min(90,55+v.chroma*.18));
 const color=(h,s,l)=>'hsl('+Math.round((h+360)%360)+' '+s+'% '+l+'%)';
 return [color(h,boost(a)-8,45),color(k,boost(b||a)-7,54),
 color(h,boost(a),68),color(k,boost(b||a),72),color(h-32,80,60)]
}
let ambientRevision=0;
function setAmbient(tones){
 const style=$('ambient').style;
 const names=['--base-a','--base-b','--glow-a','--glow-b','--glow-c'];
 ambientPalette(tones).forEach((color,i)=>style.setProperty?.(names[i],color))
}
function selectAmbient(scene){
 const revision=++ambientRevision;
 const colors=scene.empty?builtins[0].colors:scene.colors;
 setAmbient([colors[1],colors[2],colors[0]].map(hex=>ambientTone(...hex.slice(1).match(/../g).map(x=>parseInt(x,16)))));
 return element=>{
 if(!element||revision!==ambientRevision)return;
 const sample=()=>{
 if(revision!==ambientRevision)return;
 try{
 const c=document.createElement('canvas');c.width=48;c.height=30;
 const ctx=c.getContext('2d');
 ctx.drawImage(element,0,0,c.width,c.height);
 setAmbient(artworkTones(ctx.getImageData(0,0,c.width,c.height).data))
 }catch{/* Retain the declared palette if this media frame is unavailable. */}
 };
 const video=element.tagName==='VIDEO';
 if(video?element.readyState>=2:element.complete)sample();
 else element.addEventListener(video?'loadeddata':'load',sample,{once:true})
 }
}