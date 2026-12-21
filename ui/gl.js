function render3D(){
 let gl,program,uniforms,button,pressed=false,press=[.5,.5];
 function compile(type,source){
 const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
 gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 self.onmessage=({data:d})=>{
 if(d.canvas){
 button=d.params.button;
 gl=d.canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false});
 if(!gl)throw Error('WebGL 2를 사용할 수 없습니다');
 program=gl.createProgram();
 compile(gl.VERTEX_SHADER,`#version 300 es
 void main(){
 vec2 pos=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(pos,0.,1.);}`);
 compile(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform vec2 resolution,tileSize,offset,bufferSize,mouse,press;
 uniform float spectrum[32];
 uniform float time,volume,cpu,ram,hour,weather,down;
 out vec4 color;
 `+d.params.shader+`
 void main(){
 vec2 pixel=gl_FragCoord.xy/bufferSize*tileSize+offset;
 color=scene(pixel);
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 uniforms=Object.fromEntries('spectrum[0] resolution tileSize offset bufferSize mouse press time volume cpu ram hour weather down'.split(' ').map(k=>[k,gl.getUniformLocation(program,k)]));
 return
 }
 if(gl.canvas.width!==d.w||gl.canvas.height!==d.h){gl.canvas.width=d.w;gl.canvas.height=d.h}
 const v=d.view;
 gl.viewport(0,0,d.w,d.h);
 gl.uniform2f(uniforms.resolution,v.fullW,v.fullH);
 gl.uniform2f(uniforms.tileSize,v.w,v.h);
 gl.uniform2f(uniforms.offset,v.x,v.fullH-v.y-v.h);
 gl.uniform2f(uniforms.bufferSize,d.w,d.h);
 if(!pressed&&d.down)press=[d.x,1-d.y];pressed=d.down;
 gl.uniform2f(uniforms.press,...press);
 gl.uniform2f(uniforms.mouse,d.x,1-d.y);
 for(const key of ['volume','cpu','ram','hour','down'])gl.uniform1f(uniforms[key],Number(d[key]));
 gl.uniform1fv(uniforms['spectrum[0]'],d.spectrum||Array(32).fill(d.volume||0));
 gl.uniform1f(uniforms.time,d.t%86400);
 gl.uniform1f(uniforms.weather,d.weather?.weather_code??-1);
 gl.drawArrays(gl.TRIANGLES,0,3);
 postMessage(button?[button.map((n,i)=>n*(i%2?v.fullH:v.fullW))]:[])
 }
}
builtins.push({title:'청록의 고리 · 3D',colors:['#020821','#41f9eb','#7536dd'],speed:1,count:0,shader:`
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float world(vec3 p){
 p.yz=rot(.42+.22*sin(time*.35)+.45*(mouse.y-.5))*p.yz;
 p.xz=rot(.3*time+mouse.x)*p.xz;
 float core=length(p)-.67-.07*volume;
 float outer=length(vec2(length(p.xz)-1.23,p.y))-.026;
 p.xy=rot(.7)*p.xy;
 float inner=length(vec2(length(p.xz)-.96,p.y))-.05;
 float moon=length(p-vec3(.96,0,0))-.13;
 return min(min(inner,outer),min(moon,core));
}
vec4 scene(vec2 pixel){
 vec2 uv=(2.*pixel-resolution)/resolution.y;
 vec3 origin=vec3(0,0,3.75),dir=normalize(vec3(uv,-2.35));
 vec3 cold=vec3(.09,.95,.92),warm=vec3(.62,.23,.97);
 vec3 bg=vec3(.008,.016,.064)+.09*warm*exp(-dot(uv-.46,uv-.46))+.08*cold*exp(-dot(uv+.6,uv+.6));
 float star=fract(sin(dot(floor(pixel/2.),vec2(12.9898,78.233)))*43758.5453);
 bg+=smoothstep(.998,1.,star)*(.54+.35*sin(time+uv.x*10.));
 float dist=2.,shine=0.;vec3 p=origin;
 for(int i=0;i<68;i++){
 p=origin+dir*dist;float h=world(p);
 shine+=.004*exp(-14.*abs(h));
 if(h<.001){
 vec2 e=vec2(.001,0);
 vec3 n=normalize(vec3(world(p+e.xyy)-world(p-e.xyy),world(p+e.yxy)-world(p-e.yxy),world(p+e.yyx)-world(p-e.yyx)));
 vec3 r=reflect(dir,n);float rim=pow(1.-max(0.,dot(-dir,n)),2.);
 float stripe=.5+.5*sin(13.*r.y+3.*sin(4.*r.x+.4*time)+1.8*cos(r.z*6.));
 vec3 surface=mix(warm,cold,smoothstep(-.8,.7,r.x+stripe*.28));
 bg=surface*(.08+rim+.36*pow(stripe,4.)+.4*max(dot(n,normalize(vec3(-1,2,1))),0.));
 bg+=vec3(.82,.95,1.)*pow(max(0.,dot(r,normalize(vec3(-1,2,1)))),32.);
 break;
 }
 dist+=h;if(dist>5.3)break;
 }
 return vec4(bg+cold*shine*(1.+volume),1.);
}`});