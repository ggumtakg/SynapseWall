// Inspect Git index blobs, including staged changes that differ from the working tree.
// Reports only paths, line numbers and categories. Never prints matching values.
const {execFileSync}=require('node:child_process');
const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024,windowsHide:true});
const files=git('ls-files','--stage','-z').toString().split('\0').filter(Boolean);
const rules=[
 ['credential',/(?:\bsk-(?:proj-|ant-)?[\w-]{18,}|\bAIza[\w-]{30,}|\bgh[pousr]_[\w]{20,}|\bgithub_pat_[\w]{20,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bxox[baprs]-[\w-]{12,}|\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})/],
 ['private key',/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
 ['secret assignment',/(?:\b(?:api[_-]?key|secret|client[_-]?secret|password|access[_-]?token|refresh[_-]?token|token|key)["']?\s*[:=]\s*["'][^"'\s]{10,}["']|Bearer\s+[a-z0-9_.-]{16,}|https?:\/\/[^/\s]+:[^/\s]+@)/i],
 ['email',/[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i],
 ['local path',/(?:\b[a-z]:[\\/]+(?:Users|Documents and Settings)[\\/]|\/(?:Users|home)\/[^/\s]+\/|\b[a-z]:[\\/]+[\w.-]+[\\/]+)/i],
 ['phone',/(?:^|[^\d])(?:\+82[- ]?|0)1[016789][- ]\d{3,4}[- ]\d{4}(?!\d)/],
 ['personal number',/\b\d{6}-[1-8]\d{6}\b/],
 ['private network',/\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/],
 ['high entropy',/(?<![a-zA-Z0-9_/+-])(?=[a-zA-Z0-9_+-]*\d)(?=[a-zA-Z0-9_+-]*[A-Z])(?=[a-zA-Z0-9_+-]*[a-z])[a-zA-Z0-9_+-]{36,}(?![a-zA-Z0-9_/+-])/]
];
let hits=0;
function flag(file,type,line=0){
 console.error(file+(line?':'+line:'')+' ['+type+']');
 hits++
}
function scan(file,text){
 text.split(/\r?\n/).forEach((line,i)=>{
 for(const [type,re] of rules)if(re.test(line))flag(file,type,i+1)
 })
}
for(const item of files){
 const [header,...parts]=item.split('\t'),file=parts.join('\t');
 const [mode,oid,stage]=header.split(' ');
 if(stage!=='0'||!['100644','100755'].includes(mode)){flag(file,'unexpected entry');continue}
 if(/(?:^|\/)(?:\.env(?:\.|$)|target\/|gen\/|\.aws\/|credentials|secrets?\.|auth\.json)|\.(?:synwall|exe|log|pdb|pem|pfx|key|db|sqlite)$/i.test(file))flag(file,'private file');
 const bytes=git('cat-file','blob',oid);
 if(file.endsWith('.png')){
 let pos=8;
 while(pos+12<=bytes.length){
 const n=bytes.readUInt32BE(pos),tag=bytes.toString('ascii',pos+4,pos+8);
 if(['eXIf','tEXt','iTXt','zTXt'].includes(tag))flag(file,'review metadata '+tag);
 if(tag==='caBX'){
 const metadata=bytes.toString('latin1',pos+8,pos+8+n);
 // C2PA signing authority contact in the two distributed scene assets.
 scan(file,metadata.replace(/\bca@trufo\.ai\b/gi,''));
 console.log(file+' [C2PA provenance present]')
 }
 pos+=n+12;if(tag==='IEND')break
 }
 if(pos!==bytes.length)flag(file,'unexpected PNG length');
 }else if(file.endsWith('.ico')){
 scan(file,bytes.toString('latin1').replace(/[^\x20-\x7e]/g,' '));
 }else if(bytes.includes(0))flag(file,'binary requires review');
 else scan(file,bytes.toString('utf8'))
}
console.log(files.length+' indexed files, '+hits+' potential findings');
if(!files.length||hits)process.exitCode=1;
