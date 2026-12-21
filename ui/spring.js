function spring(c,w,h,t,s,p){
 const {sin,cos,abs,floor,max,min,sqrt,PI}=Math,T=2*PI,H=821,W=w*H/h,X=W/1915;
 c.scale(h/H,h/H);c.lineCap='round';c.lineJoin='round';
 const seed=i=>{const z=sin(i*39.123+6.712)*8917.4;return z-floor(z)};
 const clamp=v=>min(1,max(0,v)),weather=s.weather||{},code=weather.weather_code||0;
 const snow=code>=71&&code<=77||code===85||code===86,rain=code>=51&&!snow;
 const kst=u=>(u+32400)%86400/3600;
 const rise=weather.sunrise?kst(weather.sunrise):6.2,set=weather.sunset?kst(weather.sunset):18.8;
 const solar=min(s.localHour-rise,set-s.localHour);
 const night=clamp((.9-solar)/1.7),gold=clamp(1-abs(solar)/1.7);
 const stroke=(a,col,l)=>{c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1]);c.stroke()};
 const oval=(x,y,r,z,col,angle=0)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,r,z,angle,0,T);c.fill()};
 const rect=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)};
 const ink='#253049',skin='#f6ba91',cream='#fff8da';
 // The bridge deck descends gently toward the opposite bank.
 for(let i=0;i<6;i++){
 const phase=(t*(.036+.007*(i%3))+i*.327)%1,u=i%2?phase:1-phase;
 const x=(u*1040-42)*X;if(x>772*X)continue;
 c.save();c.translate(x,391+x/X*.054);c.scale((i%2?1:-1)*(1-.6*u),1-.6*u);
 rect(-13,-6,26,6,['#dd714b','#ebdfbf','#48638c'][i%3]);rect(-7,-10,14,5,cream);rect(-6,-9,12,4,'#506886');
 oval(-8,0,2,2,ink);oval(8,0,2,2,ink);oval(12,-3,1.5,1,cream);c.restore()
 }
 for(let i=0;i<6;i++){
 const x=(t*48+64*i)%(W+1180)-430,y=143+24*sin(t*.51+i*.74)+13*cos(i*5.1);
 const a=sin(t*(4.5+i*.13)+i)*7;
 stroke([x-10,y-a,x-5,y-2,x,y+2,x+5,y-2,x+10,y-a],'#344762',1.6);
 }
 for(let i=0;i<250;i++){
 const x=seed(i)*W+sin(t*1.6+i)*6,y=484+seed(i+693)*87;
 c.globalAlpha=.15+.65*(.5+.5*sin(t*(2+seed(i))+i))**4;
 rect(x,y,3+seed(i+21)*17,1.2,'#e6ffff')
 }
 c.globalAlpha=1;
 function knee(x,y,fx,fy,l){
 const dx=fx-x,dy=fy-y,d=max(.001,Math.hypot(dx,dy)),r=sqrt(max(0,l*l-d*d/4));
 return [x+dx/2+dy*r/d,y+dy/2-dx*r/d]
 }
 function character(x,y,bike){
 c.save();c.translate(x,y);
 const scale=bike?1.06:1.23;c.scale(scale,scale);
 const phase=t*(bike?5.1:8.0),hip=bike?-65:-55+2.9*cos(phase*2),hx=bike?-10:0;
 const shoulder=bike?10:4,sy=hip-(bike?29:35),coat=bike?'#376c97':'#cf5347';
 oval(-10,2,63,4,'#21355245');stroke([0,2,-45,12],'#29344d33',6);
 if(bike){
 for(const xx of [-37,37]){
 for(let i=0;i<12;i++){const a=t*5+i*PI/6;stroke([xx,-26,xx+25*cos(a),-26+25*sin(a)],'#41597066',.75)}
 c.beginPath();c.arc(xx,-26,25,0,T);c.strokeStyle=ink;c.lineWidth=3;c.stroke()
 }
 stroke([-37,-26,-12,-55,0,-26,-37,-26,0,-26,27,-58,-12,-55],'#f09f38',4);
 stroke([37,-26,26,-68,34,-70],ink,3);
 stroke([-20,-60,-6,-60],ink,5)
 }
 for(let k=0;k<2;k++){
 const a=phase+k*PI;
 const fx=bike?13*sin(a):20*cos(a)-3,fy=bike?-26+13*cos(a):-4-23*max(0,-sin(a));
 const mid=knee(hx,hip,fx,fy,bike?28:29);
 stroke([hx,hip,...mid,fx,fy],k?ink:'#414969',8);
 stroke([hx,hip,...mid],k?'#293657':'#455678',10);
 stroke([fx-2,fy,fx+7,fy+1],cream,5)
 }
 stroke([hx,hip,shoulder,sy],coat,19);
 stroke([hx+6,hip-2,shoulder+6,sy],bike?'#89b8ce':'#ff987d',4);
 const ex=bike?17:shoulder+14*cos(phase),ey=sy+17;
 stroke([shoulder,sy+2,ex,ey,bike?34:ex+16,bike?-70:ey-11],skin,5);
 stroke([shoulder,sy+2,ex,ey],coat,7);
 stroke([shoulder,sy,shoulder+2,sy-9],skin,7);
 oval(shoulder+4,sy-14,9,11,skin);oval(shoulder+1,sy-18,10,8,'#372c39');
 oval(shoulder+10,sy-14,1,1,ink);
 if(bike){
 oval(shoulder+2,sy-21,12,5,cream);stroke([shoulder,sy-22,shoulder+7,sy-22],coat,2)
 }else{
 oval(shoulder-12,sy-15+3*sin(phase),10,5,'#402f3b',-.6);
 const dy=-20+2*sin(phase*2);
 c.beginPath();c.moveTo(ex+16,ey-11);c.quadraticCurveTo(52,-22,82,dy-4);c.strokeStyle='#764b43';c.lineWidth=1.6;c.stroke();
 oval(75,1,29,3,'#21355244');
 for(let k=0;k<4;k++){
 const xx=65+(k%2)*17,a=phase*1.4+k*2.3;
 stroke([xx,dy,xx+sin(a)*4,-10,xx+sin(a)*8,-3-5*max(0,cos(a))],k<2?'#a05a33':'#e8a054',5)
 }
 oval(74,dy,18,10,'#cc7b37');oval(87,dy-8,10,10,'#e59e4b');
 oval(92,dy-5,7,5,cream);oval(98,dy-7,2,2,ink);oval(90,dy-10,1.4,1.4,ink);
 oval(82,dy-14,4,7,'#9f522e',-.2);stroke([58,dy,52,dy-8,55,dy-16+4*sin(phase)],'#f8cf84',6)
 }
 c.restore()
 }
 character((t*125)%(W+1360)-155,686,true);
 character((t*76+W*.49)%(W+910)-150,750,false);
 const wind=1+min(2,(weather.wind_speed_10m||5)/20);
 for(let i=0;i<24;i++){
 const q=(t*.063+seed(i))%1;
 const x=seed(i+157)*W+sin(t*.85+i)*41+wind*q*97;
 const y=H*q;
 if(!snow)oval(x,y,3.8,1+abs(cos(t+i)),i%2?'#bcd86bba':'#fffadfaa',sin(t+i))
 }
 c.globalAlpha=gold*.38;rect(0,0,W,H,'#ff8a43');
 c.globalAlpha=night*.81;rect(0,0,W,H,'#041431');
 c.globalAlpha=min(.45,(code>=3 ? .16 : 0)+(rain||snow ? .2 : 0));rect(0,0,W,H,'#435970');
 if(night>0){
 for(let i=0;i<105;i++){
 const x=(910+seed(i+22)*630)*X,y=360+seed(i+92)*27;
 c.globalAlpha=night*(.3+.65*seed(i));rect(x,y,2,3,'#ffdd92');
 c.globalAlpha*=.6;rect(x+sin(t+i)*5,485+seed(i+29)*80,7,1.5,'#ffc263')
 }
 }
 c.globalAlpha=.63;
 if(rain||snow)for(let i=0;i<450;i++){
 const y=(seed(i)*H+t*(snow?42:540))%H,x=(W+seed(i+3)*W-y*.1*wind)%W;
 if(snow)oval(x+sin(t+i)*12,y,2,2,'white');else stroke([x,y,x-2*wind,y+17],'#bcdcff',1.1)
 }
 c.globalAlpha=1;
 if(s.y>.58&&s.y<.7){
 for(let i=0;i<2;i++){const z=(t*.62+i*.5)%1;c.globalAlpha=.36*(1-z);c.strokeStyle='white';c.lineWidth=1.6;c.beginPath();c.ellipse(s.x*W,s.y*H,60*z,11*z,0,0,T);c.stroke()}
 }
}
builtins.push({title:'대구 · 초여름의 강변',asset:'builtin:spring',aligned:true,daegu:true,colors:['#204e80','#73b4de','#acd465'],count:0,speed:1,live:true,code:'('+spring.toString()+')(ctx,w,h,t,s,p)'});