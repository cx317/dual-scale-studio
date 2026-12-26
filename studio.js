'use strict';
const $=id=>document.getElementById(id), N=512, L=N*N, ids=['near','far','ink','output'];
const ctx=id=>$(id).getContext('2d',{willReadFrequently:true});
ids.forEach(id=>{$(id).width=$(id).height=N});
const sets=[['麦田与飞鸟','barley_photo','barley_target'],['海岸与白犬','photo','target'],['林间人像','woods_photo','woods_target']];
const archives=[[],[['平衡','balanced'],['外观参考','preserve'],['突出轮廓','reveal'],['分频重构','strong']],[['原重绘','case2_d0_p0'],['轻藏','case2_d-4_p12'],['均衡','case2_d0_p17'],['强相位','case2_d-4_p27']]];
let pixels,y,low,target,soft,blurKey,mask,free,version=0,archive=false,selected=0,writing=false,stack=[],choosing,frame;
const clamp=v=>Math.max(0,Math.min(1,v)),arr=()=>new Float32Array(L);
function mean(a){let v=0;for(const x of a)v+=x;return v/L}
function gray(p){let a=arr();for(let i=0;i<L;i++)a[i]=(.2126*p[i*4]+.7152*p[i*4+1]+.0722*p[i*4+2])/255;return a}
// 水平卷积后转置，第二遍复用同一套边界索引。
function gaussian(a,s){
 const r=Math.ceil(3*s),len=2*r+1,k=new Float64Array(len),map=new Int32Array(N*len);
 let sum=0;
 for(let j=-r;j<=r;j++){sum+=k[j+r]=Math.exp(-j*j/(2*s*s))}
 for(let j=0;j<len;j++)k[j]/=sum;
 for(let x=0;x<N;x++)for(let j=0;j<len;j++){
   const p=Math.abs(x+j-r);map[x*len+j]=p<N?p:2*N-2-p;
 }
 function pass(src){
   const out=arr();
   for(let row=0;row<N;row++)for(let x=0;x<N;x++){
     let v=0;
     for(let j=0;j<len;j++)v+=src[row*N+map[x*len+j]]*k[j];
     out[x*N+row]=v;
   }
   return out;
 }
 return pass(pass(a));
}
function read(){pixels=ctx('near').getImageData(0,0,N,N).data;y=gray(pixels);low=gaussian(y,5);
 const t=gray(ctx('far').getImageData(0,0,N,N).data),order=t.slice().sort();
 function quantile(f){let a=f*(L-1),i=Math.floor(a);return order[i]+(a-i)*(order[i+1]-order[i])}
 const min=quantile(.02),span=Math.max(1e-6,quantile(.98)-min);
 target=t.map(x=>clamp((x-min)/span));
 const avg=mean(target),base=mean(y);target=target.map(x=>clamp(base+.45*(x-avg)));
 blurKey=-1;updateMask();
}
function updateMask(){
 let a=ctx('ink').getImageData(0,0,N,N).data;mask=arr();
 for(let i=0;i<L;i++)mask[i]=a[4*i+3]/255;
 free=mask.some(Boolean)?gaussian(mask,4):mask;render();
}
function render(){
 if(!pixels||archive)return;
 const a=$('strength').value/100,g=$('detail').value/100,s=+$('smooth').value;
 if(blurKey!==s){soft=gaussian(target,Math.hypot(5,s));blurKey=s}
 const out=ctx('output').createImageData(N,N),data=out.data;
 for(let i=0;i<L;i++){
  const raw=low[i]+a*(soft[i]-low[i])+g*(y[i]-low[i]);
  const v=clamp(raw+free[i]*(y[i]-raw));let k=1;
  // 三通道共用一个色差缩放量，避免单独截断高光时偏色。
  for(let c=0;c<3;c++){const h=pixels[i*4+c]/255-y[i];if(h)k=Math.min(k,h>0?(1-v)/h:-v/h)}
  for(let j=i*4;j<i*4+3;j++)data[j]=mask[i]===1?pixels[j]:255*(v+k*(pixels[j]/255-y[i]));
  data[4*i+3]=255;
 }
 ctx('output').putImageData(out,0,0);refresh('保色融合 · 本地计算');
}
function shrink(c,n){c.width=c.height=n;let h=c.getContext('2d');h.imageSmoothingQuality='high';h.drawImage($('output'),0,0,n,n)}
function refresh(label){
 for(const [id,n] of [['big',128],['mid',64],['small',32]])shrink($(id),n);
 $('status').textContent=label;locked(false)
}
function locked(v){for(let id of ['save','preview','compare'])$(id).disabled=v}
function paint(id,img){let s=Math.min(img.naturalWidth,img.naturalHeight);ctx(id).drawImage(img,(img.naturalWidth-s)/2,(img.naturalHeight-s)/2,s,s,0,0,N,N)}
async function load(src){const img=new Image();img.src=src;await img.decode();return img}
function error(){locked(true);$('status').textContent='图片读取失败，请重新选择'}
function pressed(el,yes){el.setAttribute('aria-pressed',String(yes))}
async function choose(i){
 let tag=++version;selected=i;locked(true);$('status').textContent='正在载入…';
 $('editing').hidden=archive;$('records').hidden=!archive;
 $('ink').hidden=archive;$('pickA').disabled=$('pickB').disabled=archive;
 pressed($('live'),!archive);pressed($('gallery'),archive);
 [...$('pairs').children].forEach((b,j)=>{b.hidden=archive&&j===0;pressed(b,j===i)});
 $('versions').replaceChildren();
 try{
  let [p,t]=await Promise.all(sets[i].slice(1).map(n=>load(n+'.png')));if(tag!==version)return;
  $('title').textContent=sets[i][0];paint('near',p);paint('far',t);erase();
  if(!archive){read();return}
  for(const [label,path] of archives[i]){
   let b=document.createElement('button'),im=new Image();im.src=path+'.png';im.alt='';b.append(im,label);
   b.onclick=async()=>{let ticket=++version;locked(true);try{await im.decode();if(ticket!==version)return;
   for(const e of $('versions').children)pressed(e,e===b);paint('output',im);refresh('实机存档 · '+label)}catch{if(ticket===version)error()}};
   $('versions').append(b)
  }
  $('versions').firstChild.click();
 }catch{if(tag===version)error()}
}
$('live').onclick=()=>{if(archive){archive=false;choose(selected)}};
$('gallery').onclick=()=>{if(!archive){archive=true;choose(selected===2?2:1)}};
[...$('pairs').children].forEach((b,i)=>b.onclick=()=>choose(i));
for(let input of document.querySelectorAll('input[type=range]')){
 input.oninput=()=>{input.previousElementSibling.value=['pen','smooth'].includes(input.id)?input.value+' px':(+input.value/100).toFixed(2);if(input.id!=='pen'){cancelAnimationFrame(frame);frame=requestAnimationFrame(render)}};
 input.oninput()
}
$('reset').onclick=()=>document.querySelectorAll('input[type=range]').forEach(el=>{el.value=el.defaultValue;el.oninput()});
function erase(){stack=[];ctx('ink').clearRect(0,0,N,N)}
$('clear').onclick=()=>{erase();updateMask()};
$('undo').onclick=()=>{if(stack.length){ctx('ink').putImageData(stack.pop(),0,0);updateMask()}};
function point(e){let b=$('ink').getBoundingClientRect();return [(e.clientX-b.left)*N/b.width,(e.clientY-b.top)*N/b.height]}
$('ink').onpointerdown=e=>{
 if(writing||e.button!==0)return;writing=true;let c=ctx('ink');stack.push(c.getImageData(0,0,N,N));if(stack.length>12)stack.shift();
 $('ink').setPointerCapture(e.pointerId);c.lineWidth=+$('pen').value;c.strokeStyle='#ff6d25';c.lineCap=c.lineJoin='round';
 let [x,y]=point(e);c.beginPath();c.moveTo(x,y);c.lineTo(x+.01,y);c.stroke()
};
$('ink').onpointermove=e=>{if(writing){let c=ctx('ink');c.lineTo(...point(e));c.stroke()}};
$('ink').onlostpointercapture=()=>{writing=false;updateMask()};
$('pickA').onclick=()=>{choosing='near';$('file').click()};
$('pickB').onclick=()=>{choosing='far';$('file').click()};
$('file').onchange=async e=>{
 let f=e.target.files[0];if(!f)return;e.target.value='';let src=URL.createObjectURL(f),id=choosing,tag=++version;
 try{let img=await load(src);if(tag!==version)return;ctx(id).fillStyle='white';ctx(id).fillRect(0,0,N,N);paint(id,img);if(id==='near')erase();$('title').textContent='自选双图';for(let b of $('pairs').children)pressed(b,false);read()}catch{error()}finally{URL.revokeObjectURL(src)}
};
$('save').onclick=()=>{let a=document.createElement('a');const data=$('output');data.toBlob(blob=>{a.href=URL.createObjectURL(blob);a.download='dual-scale.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000)})};
$('compare').onpointerdown=e=>{let b=$('compare');b.setPointerCapture(e.pointerId);$('output').style.visibility='hidden';$('output').parentNode.style.setProperty('--original','url('+$('near').toDataURL()+')');$('output').parentNode.classList.add('holding')};
$('compare').onlostpointercapture=()=>{$('output').style.visibility='';$('output').parentNode.classList.remove('holding')};
$('preview').onclick=()=>{$('series').replaceChildren();for(let n of [512,256,96,48,32,16]){let f=document.createElement('figure'),c=document.createElement('canvas');shrink(c,n);f.append(c,n+' px');$('series').append(f)}$('scales').showModal()};
$('info').onclick=()=>$('help').showModal();$('credit').onclick=()=>$('sources').showModal();
document.querySelectorAll('.exit').forEach(b=>b.onclick=()=>b.parentNode.close());choose(0);


