// No device access in scenes. Only normalized levels are passed to the renderer.
function soundLights(ctx,w,h,t,s,p,overlay=false){
 ctx.save();
 if(!overlay){
 const sky=ctx.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,'#050a24');sky.addColorStop(.64,'#152049');sky.addColorStop(1,'#050815');
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 }
 const mid=(overlay ? .81 : .63)*h,span=Math.min(w*.84,h*2.9),left=(w-span)/2;
 ctx.globalCompositeOperation='lighter';
 for(let i=0;i<3;i++){
 const x=w/2+span*(i-1)*.34,r=h*(.35+.2*[s.bass,s.mid,s.treble][i]);
 const g=ctx.createRadialGradient(x,mid,0,x,mid,r);
 g.addColorStop(0,['#13667b','#39489a','#813561'][i]);g.addColorStop(1,'#00000000');
 ctx.fillStyle=g;ctx.globalAlpha=.58;ctx.fillRect(x-r,mid-r,r*2,r*2)
 }
 const step=span/32;
 p.heights??=Array(32).fill(0);
 for(let i=0;i<32;i++){
 const v=p.heights[i]=Math.max(s.spectrum[i],p.heights[i]*.88);
 const x=left+(i+.5)*step,y=mid-h*(.012+v*(overlay ? .24 : .48));
 ctx.strokeStyle='hsl('+(169+i*4.9)+' 95% 67%)';ctx.lineCap='round';
 for(const [width,alpha] of [[1.2,.09],[.55,.8],[.16,1]]){
 ctx.globalAlpha=alpha;ctx.lineWidth=step*width;
 ctx.beginPath();ctx.moveTo(x,mid);ctx.lineTo(x,y);ctx.stroke()
 }
 ctx.globalAlpha=.18;ctx.lineWidth=.44*step;ctx.beginPath();ctx.moveTo(x,mid+step*.6);ctx.lineTo(x,mid+(mid-y)*.44+step*.6);ctx.stroke()
 }
 ctx.restore()
}
builtins.push({title:'소리의 빛 · 사운드 비주얼라이저',colors:['#071028','#34ecca','#bd64fa'],count:0,speed:1,code:'('+soundLights.toString()+')(ctx,w,h,t,s,p)'});
function usesOutput(s){
 return /\b(spectrum|volume|bass|treble)\b/.test((s?.code||'')+(s?.shader||''))||s?.sprites?.some(o=>o.motion==='audio')
}
function askForSound(){
 if(options.audio)return;
 if(confirm('Windows 기본 출력 장치의 소리에 반응하도록 설정할까요? 음량과 32개 주파수 대역을 PC 안에서 계산합니다. 마이크를 사용하거나 소리를 저장·전송하지 않습니다. 재생 설정에서 끌 수 있습니다.')){
 options.audio=true;localStorage.options=JSON.stringify(options);
 invoke('sound',{on:true}).catch(report)
 }
}
let observedScene=null;
function displaySound(v){
 const active=!!options.audio&&v.audio_state===1;
 const level=active?Math.max(v.volume,...v.spectrum):v.volume||0;
 const message=!options.audio?'소리 반응 꺼짐':active?(level>.005?'시스템 소리 감지 중 · 32대역':'출력 장치 연결됨 · 소리 대기 중'):v.audio_state===2?'주파수 분석 불가 · 음량만 감지':v.audio_state===3?'기본 출력 장치를 확인하세요':'출력 장치 연결 중';
 if($('settings').open){
 $('audioState').textContent=message;
 $('audioMeter').value=options.audio?level:0
 }
 const button=$('soundIndicator');
 if(observedScene!==scene()){observedScene=scene();button.hidden=!usesOutput(observedScene)}
 const text='♫ '+message+' · 설정';
 if(!button.hidden&&button.textContent!==text)button.textContent=text
}