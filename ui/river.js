function riverside(ctx,w,h,t,s,p){
 const c=ctx,pi=Math.PI,tau=2*pi,{sin,cos,min,max,floor}=Math;
 const W=w/h*900,H=900,rng=i=>{const n=sin(i*13.127+9)*43758.54;return n-floor(n)};
 c.scale(h/900,h/900);c.lineCap='round';c.lineJoin='round';
 const weather=s.weather||{},wc=weather.weather_code||0,wet=wc>=51,snow=wc>=71&&wc<=77||wc===85||wc===86;
 const timed=weather.sunrise>0&&weather.sunset>weather.sunrise;
 const rise=timed?weather.sunrise/3600:6.3,set=timed?weather.sunset/3600:18.6;
 const clock=timed?t/3600:(s.localHour??s.hour),sun=(clock-rise)/(set-rise);
 const clip=x=>min(1,max(0,x)),day=clip(min(clock-rise+.7,set-clock+.7)/1.4);
 const dusk=clip(1-min(Math.abs(clock-rise),Math.abs(clock-set))/1.6);
 const sky=wc>=3 ? .48 : wc*.08;
 function mix(u,v,k){return u.map((x,i)=>Math.round(x+(v[i]-x)*k))}
 function ink(a,b,z=a){return 'rgb('+mix(mix(b,a,day),z,dusk).join(',')+')'}
 function rect(x,y,b,d,f){c.fillStyle=f;c.fillRect(x,y,b,d)}
 function dot(x,y,r,f,b=r){c.fillStyle=f;c.beginPath();c.ellipse(x,y,r,b,0,0,tau);c.fill()}
 function path(a,f,l=0){c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);if(l){c.strokeStyle=f;c.lineWidth=l;c.stroke()}else{c.closePath();c.fillStyle=f;c.fill()}}
 function grad(y,z,...colors){const g=c.createLinearGradient(0,y,0,z);colors.forEach((co,i)=>g.addColorStop(i/(colors.length-1),co));return g}
 const dark=ink([50,76,92],[19,24,51],[80,65,90]);
 const haze=ink([224,248,244],[78,94,140],[255,207,144]);
 const tint=ink([110,171,187],[39,58,102],[165,122,139]);
 rect(0,0,W,490,grad(0,463,ink([74,161,221],[11,17,52],[97,112,184]),ink([163,218,239],[36,55,99],[248,150,146]),haze));
 const sx=W*(.2+.59*clip(sun)),sy=366-265*sin(pi*clip(sun));
 c.globalAlpha=1-day;
 for(let i=0;i<W*.12;i++)dot(W*rng(i+51),rng(i+2)*332,1+rng(i+3)*.7,'#e3edff');
 c.globalAlpha=1;
 const lightX=day>.3?sx:W*.68,lightY=day>.3?sy:126;
 const halo=c.createRadialGradient(lightX,lightY,4,lightX,lightY,230);
 halo.addColorStop(0,'#fff2ceaf');halo.addColorStop(1,'#fff0ba00');
 rect(lightX-230,lightY-230,460,460,halo);dot(lightX,lightY,day>.3?35:24,'#fff9df');
 for(let i=0;i<W/175;i++){
 const x=(rng(i+6)*(W+600)+t*(3+i%4))%(W+600)-300,y=65+220*rng(37+i);
 c.globalAlpha=.68;
 for(let j=0;j<11;j++){
 const r=10+rng(i*30+j)*27;
 dot(x+j*23,y-r*.45,r*1.6,ink([253,254,245],[64,81,124],[255,215,175]),r*.8)
 }
 dot(x+110,y+5,146,ink([222,241,240],[53,69,108],[245,180,157]),9)
 }
 c.globalAlpha=sky;rect(0,0,W,490,'#758c9c');c.globalAlpha=1;
 for(let j=0;j<3;j++){
 const a=[0,473];
 for(let x=0;x<W+18;x+=16)a.push(x,314+36*j+39*sin(x*.008+j)+14*sin(x*.018+j*1.5)+rng(x+j)*10);
 path([...a,W,476],[ink([157,198,205],[48,61,103],[184,156,165]),ink([119,167,181],[37,51,91],[147,119,142]),tint][j])
 }
 for(let j=0;j<2;j++)for(let i=0;i<W/48;i++){
 const x=i*48-12,y=448-(45+108*rng(i+14*j))*(x<W*.32 ? .52 : 1)+j*32;
 const shade=j?ink([135,170,185],[30,44,79],[144,117,140]):ink([178,204,210],[54,70,111],[179,145,156]);
 rect(x,y,44,463-y,shade);rect(x+30,y,14,463-y,dark);
 rect(x+6,y-6,18,6,shade);
 for(let yy=y+8;yy<450;yy+=12)for(let xx=4;xx<29;xx+=9){
 const on=rng(i*51+xx+yy)>.65;
 rect(x+xx,yy,5,5,on&&day<.58?'#ffda95':on?haze:tint)
 }
 }
 for(let i=0;i<W/8;i++)dot(i*8,448,5+12*rng(i),ink([71,135,117],[24,44,69],[96,92,94]));
 const water=grad(453,671,tint,ink([93,175,190],[29,59,100],[181,120,127]),ink([57,135,157],[17,41,78],[110,88,120]));
 rect(0,453,W,236,water);
 for(let i=0;i<W*.7;i++){
 const y=456+198*rng(i+50),x=W*rng(i+7)+sin(t*1.4+i)*7;
 c.globalAlpha=.1+.33*rng(i);
 rect(x,y,5+rng(i+33)*37,1+1.6*rng(i+72),Math.abs(x-lightX)<24+rng(i+9)*84?'#fff8cd':i%3?haze:dark)
 }
 c.globalAlpha=1;
 const bridge=W*.41;
 c.save();c.beginPath();c.rect(0,0,bridge,560);c.clip();
 for(let x=20;x<bridge+220;x+=214){
 path([x-19,420,x-10,500,x+9,500,x+19,420],dark);
 path([x-16,420,x-9,500,x-2,500,x-3,420],tint);
 c.beginPath();c.moveTo(x,420);c.quadraticCurveTo(x+107,301,x+214,420);c.strokeStyle=dark;c.lineWidth=6;c.stroke();
 for(let i=1;i<10;i++)rect(x+i*21.4,419-238*i/10*(1-i/10),2,238*i/10*(1-i/10),dark)
 }
 rect(0,417,bridge,14,dark);rect(0,419,bridge,3,tint);
 for(let i=0;i<7;i++){
 const x=(t*(40+i%3*12)+i*243)%(bridge+90)-45;
 rect(x,408,32,9,['#fff9de','#e3986e','#61759b'][i%3]);rect(x+5,403,19,7,haze);
 rect(x+8,404,13,5,dark);dot(x+6,417,3,dark);dot(x+25,417,3,dark);dot(x+31,413,2,'#fff8bb')
 }
 c.restore();
 for(let i=0;i<22;i++)dot(bridge-83+i*12,443+rng(i)*6,13+rng(i+7)*13,ink([84,144,112],[25,53,70],[101,99,90]));
 for(let i=0;i<5;i++){
 const x=(t*39+i*39)%(W+820)-200,y=186+17*sin(t*.8+i)+i*12,wing=sin(5*t+i)*7;
 path([x-11,y-wing,x-4,y-2,x,y+2,x+4,y-2,x+11,y-wing],dark,2)
 }
 rect(0,650,W,250,grad(650,900,ink([229,216,178],[70,73,94],[220,154,120]),ink([186,174,150],[36,42,67],[148,106,102])));
 for(let i=0;i<5;i++)rect(0,667+i*i*13,W,1,'#44305330');
 for(let x=0;x<W+160;x+=150)path([x,650,x+(x-W*.5)*.19,900],'#42364930',1.5);
 rect(0,639,W,17,dark);rect(0,642,W,6,tint);
 for(let x=0;x<W;x+=55)rect(x,572,5,69,dark);
 for(let y of [568,593,620]){rect(0,y,W,6,dark);rect(0,y,W,1,haze)}
 for(let x=115;x<W;x+=555){
 path([x-9,654,x+11,654,x-64,725,x-82,725],'#392e5128');
 rect(x,357,8,294,dark);rect(x-5,594,18,57,dark);rect(x-15,345,38,13,dark);
 path([x-25,313,x+4,293,x+33,313],dark);
 rect(x-15,313,38,32,day<.6?'#ffdc8a':haze);
 for(let k of [-15,3,20])rect(x+k,313,3,34,dark);
 if(day<.6){
 const g=c.createRadialGradient(x+4,330,0,x+4,330,112);g.addColorStop(0,'#ffcb6799');g.addColorStop(1,'#ffae4700');rect(x-108,215,224,224,g)
 }
 }
 function person(x,y,bike){
 c.save();c.translate(x,y);
 const f=t*(bike?5.6:8.7),bob=sin(2*f)*2;
 const coat=bike?'#487999':'#ed825c',skin='#ecb490',navy='#21304b';
 dot(0,2,66,'#30254845',6);
 if(bike){
 for(const xx of [-34,36]){
 c.beginPath();c.arc(xx,-24,24,0,tau);c.lineWidth=4;c.strokeStyle=navy;c.stroke();
 for(let i=0;i<6;i++){let a=t*4.6+i*pi/3;path([xx,-24,xx+22*cos(a),-24+22*sin(a)],'#efeddd99',1)}
 }
 path([-34,-24,-11,-52,0,-24,-34,-24,0,-24,25,-54,-11,-52],'#f1be65',4);
 path([36,-24,24,-64,31,-66],navy,4);path([-20,-56,-5,-56],navy,5)
 }
 const hipX=bike?-12:0,hipY=(bike?-59:-52)+bob,neck=bike?8:3;
 for(let k=0;k<2;k++){
 const a=f+k*pi;
 const fx=bike?12*cos(a):25*cos(a)-5,fy=bike?-24+12*sin(a):-4-20*max(0,-sin(a));
 const knee=bike?10+9*cos(a):3+13*cos(a);
 path([hipX,hipY,knee,hipY+21+5*sin(a),fx,fy],k?navy:'#445070',9);
 path([fx,fy,fx+9,fy+1],'#faf1d8',5);
 const elbow=bike?15:-12*cos(a);
 path([neck,hipY-29,elbow,hipY-13,bike?30:elbow+15,bike?-66:hipY-23],skin,6)
 }
 path([hipX-10,hipY,neck-10,hipY-32,neck+6,hipY-37,hipX+12,hipY+3],coat);
 dot(neck,hipY-44,10,skin);dot(neck-2,hipY-49,12,bike?'#e6cb86':navy,7);
 if(!bike)dot(neck-14,hipY-42+3*sin(f),8,navy,5);
 if(!bike){
 const dogY=-18+sin(f*2)*2;
 c.beginPath();c.moveTo(17,-70);c.quadraticCurveTo(45,-18,80,dogY);c.strokeStyle=navy;c.lineWidth=1.6;c.stroke();
 for(let k=0;k<4;k++){const xx=57+(k%2)*17;path([xx,dogY,xx+sin(f*1.5+k)*7,-2],'#ad6c3d',5)}
 dot(66,dogY,20,'#df9854',10);dot(83,dogY-8,10,'#f5cb85');
 dot(79,dogY-10,5,'#99532f',8);dot(91,dogY-8,2,navy);
 path([49,dogY,42,dogY-9,44,dogY-16+sin(f)*4],'#f9cc82',5)
 }
 c.restore()
 }
 for(let i=0;i<120;i++){
 const x=rng(i+3)*W,y=663+225*rng(i+120);
 if(x<W*.18||x>W*.82)dot(x,y,13+rng(i)*23,'#39556120',3+rng(i+77)*7)
 }
 person((t*111)%(W+1350)-160,712,true);
 person((t*61+W*.5)%(W+790)-145,794,false);
 const breeze=sin(t*1.3)*(2+min(7,(weather.wind_speed_10m||4)/4));
 for(const side of [0,1]){
 c.save();if(side){c.translate(W,0);c.scale(-1,1)}
 path([-15,912,27,340,0,102,21,65,70,308,196,142,208,153,91,353,61,571,107,920],dark);
 path([30,900,47,565,104,346,63,600,70,769,111,900],ink([77,96,94],[30,39,63],[105,89,93]));
 for(let i=0;i<175;i++){
 const x=rng(i+side*33)*min(W*.37,487),y=rng(i+740)*253-x*.37;
 dot(x+breeze,y,24+rng(i+11)*47,[dark,ink([66,125,94],[21,44,63],[91,91,71]),ink([113,163,89],[32,64,73],[162,120,66]),ink([160,190,95],[53,75,91],[196,144,68])][i%4],16+24*rng(i))
 }
 for(let i=0;i<150;i++){
 const x=rng(i+31)*min(W*.32,453),y=rng(i+460)*257-x*.34;
 dot(x+breeze*1.25,y,4+rng(i+12)*7,[ink([180,203,103],[44,67,90],[231,163,82]),dark,ink([109,161,83],[42,70,76],[154,122,78])][i%3],3+rng(i+4)*4)
 }
 c.restore()
 }
 for(let i=0;i<W/7;i++){
 const x=i*7,y=887+28*sin(x*.009)+28*rng(i);
 dot(x,y,14+rng(i+5)*12,i%2?dark:ink([70,125,87],[26,40,58],[104,95,73]));
 if(i%4===0)dot(x+breeze,y-22,3,i%8?'#ffeec7':'#ffb492')
 }
 if(wet){
 c.globalAlpha=.52;
 for(let i=0;i<W*.28;i++){
 const y=(rng(i)*H+t*(snow?45:535))%H,x=(rng(i+41)*W-y*.12+W)%W;
 if(snow)dot(x+sin(t+i)*13,y,2,'white');else path([x,y,x-2,y+13],'#c2ebff',1.2)
 }
 c.globalAlpha=1
 }
}
builtins.push({title:'대구 · 강변의 하루',colors:['#234564','#a7d7bd','#6daecf'],count:0,speed:1,live:true,daegu:true,code:'('+riverside.toString()+')(ctx,w,h,t,s,p)'});