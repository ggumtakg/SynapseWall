const magic = 'SYNWALL1', maxHeader = 16 * 1024 * 1024;
const allowed = ['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm'];
function cleanScene(s){
 if(!s || typeof s.title!=='string'||s.title.length>255||
 !Array.isArray(s.colors)||s.colors.length!==3||!s.colors.every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))||
 !Number.isFinite(s.speed)||!Number.isFinite(s.count)||s.count<0||s.count>1500||
 (s.code!=null&&typeof s.code!=='string')||(s.shader!=null&&typeof s.shader!=='string'))throw Error('잘못된 장면 데이터');
 if(s.button!=null&&(!Array.isArray(s.button)||s.button.length!==4||!s.button.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error('잘못된 버튼 영역');
 return {aligned:s.aligned===true,daegu:s.daegu===true,button:s.button,title:s.title,colors:s.colors,count:s.count,speed:s.speed,live:!!s.live,code:s.code,shader:s.shader}
}
async function pack(s,file){
 if(s.sprites?.length){
 const ids=[...new Set(s.sprites.map(o=>o.asset))],indices=new Map(ids.map((id,i)=>[id,i]));
 const files=[file||new Blob([]),...await Promise.all(ids.map(id=>asset(id)))];
 const header=new TextEncoder().encode(JSON.stringify({scene:cleanScene(s),sprites:s.sprites.map(o=>({...spriteSpec(o),source:indices.get(o.asset)})),files:files.map(f=>({type:f.type,length:f.size}))}));
 if(header.length>maxHeader)throw Error('장면 데이터가 너무 큽니다');
 const len=new DataView(new ArrayBuffer(4));len.setUint32(0,header.length,true);
 return new Blob(['SYNWALL3',len,header,...files],{type:'application/octet-stream'})
 }
 if(file&&!allowed.includes(file.type))throw Error('지원하지 않는 미디어');
 if(s.asset&&!file)throw Error('미디어 사본을 찾지 못했습니다');
 const header=new TextEncoder().encode(JSON.stringify({scene:cleanScene(s),type:file?.type||'',length:file?.size||0}));
 if(header.length>maxHeader)throw Error('장면 코드가 너무 큽니다');
 const len=new DataView(new ArrayBuffer(4));len.setUint32(0,header.length,true);
 return new Blob([magic,len,header,file||''],{type:'application/octet-stream'})
}
async function unpack(blob){
 const version=await blob.slice(0,8).text();
 if(blob.size<12||![magic,'SYNWALL2','SYNWALL3'].includes(version))throw Error('SynapseWall v1 파일이 아닙니다');
 const n=new DataView(await blob.slice(8,12).arrayBuffer()).getUint32(0,true);
 if(n>maxHeader||n+12>blob.size)throw Error('파일 헤더 오류');
 const {scene,type,length,files,sprites}=JSON.parse(await blob.slice(12,12+n).text());
 if(version!==magic){
 const clean=cleanScene(scene);
 if(!Array.isArray(sprites)||!sprites.length||!Array.isArray(files)||files.length<2||files.length>sprites.length+1||version==='SYNWALL2'&&files.length!==sprites.length+1)throw Error('레이어 정보 오류');
 let offset=12+n;
 const [file,...parts]=files.map(({type,length},i)=>{
 if(i===0&&version==='SYNWALL3'&&type===''&&length===0)return null;
 if(!allowed.includes(type)||!Number.isSafeInteger(length)||length<=0||offset+length>blob.size)throw Error('레이어 파일 오류');
 const start=offset;offset+=length;return blob.slice(start,offset,type)
 });
 if(offset!==blob.size)throw Error('레이어 크기 오류');
 const indices=sprites.map((o,i)=>version==='SYNWALL2'?i:o.source);
 if(indices.some(i=>!Number.isInteger(i)||i<0||i>=parts.length)||new Set(indices).size!==parts.length)throw Error('요소 참조 오류');
 return {scene:{...clean,sprites:sprites.map(spriteSpec)},file,parts,indices}
 }
 if(length!==blob.size-12-n||(length?!allowed.includes(type):type!==''))throw Error('미디어 크기 또는 형식 오류');
 return {scene:cleanScene(scene),file:length?blob.slice(12+n,blob.size,type):null}
}
async function exportScene(s){
 const name=(s.title.replace(/[<>:"/\\|?*]/g,'_').slice(0,80)||'wallpaper')+'.synwall';
 let handle;
 if(window.showSaveFilePicker){
 try{handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:'SynapseWall',accept:{'application/octet-stream':['.synwall']}}]})}
 catch(e){if(e.name==='AbortError')return;if(e.name!=='NotSupportedError'&&e.name!=='SecurityError')throw e}
 }
 const data=await pack(s,s.asset?await asset(s.asset):null);
 if(handle){
 const stream=await handle.createWritable();await stream.write(data);await stream.close();status('공유 파일 저장 완료')
 }else{
 const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(data);
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);status('다운로드를 요청했습니다')
 }
}
async function importScene(blob){
 const {scene:s,file,parts,indices}=await unpack(blob);
 if((s.code||s.shader)&&!confirm('이 파일에는 실행되는 그래픽 코드가 있습니다. 출처를 신뢰할 수 있을 때만 미리보세요.'))return;
 if(file){s.asset=crypto.randomUUID();await asset(s.asset,file)}
 if(parts){
 const ids=[];
 for(const part of parts){const id=crypto.randomUUID();await asset(id,part);ids.push(id)}
 s.sprites.forEach((o,i)=>o.asset=ids[indices[i]])
 }
 if(s.daegu)linkDaegu();choose(s);status('가져왔습니다. 보관하려면 사본 저장을 누르세요.')
}