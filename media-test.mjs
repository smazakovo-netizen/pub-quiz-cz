import assert from 'node:assert/strict'
import jsQR from 'jsqr'
import {readFileSync} from 'node:fs'
const link='https://quiz.example/?room=123456'
for(const file of ['qr','slide']){
 const ctx={fillRect(x,y,w,h){
   if(!this.pixels)this.pixels=new Uint8ClampedArray(canvas.width*canvas.height*4).fill(255)
   if(this.fillStyle==='black')for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
     const pos=4*(j*canvas.width+i)
     this.pixels.fill(0,pos,pos+3)
   }
 }}
 const canvas={getContext:()=>ctx,dataset:{}}
 const src=readFileSync('public/'+file+'.js','utf8')
 const fn=file==='qr'?src+';lobbyQR(link)':src.slice(src.indexOf('function drawQR'),src.indexOf('function node('))+src.slice(src.indexOf('/*!'))+';drawQR()'
 new Function('document','el','link',fn)({getElementById:()=>canvas},()=>canvas,link)
 assert.equal(jsQR(ctx.pixels,canvas.width,canvas.height).data,link)
}
const labels=[]
const fake={fonts:{ready:Promise.resolve()},querySelector:()=>({decode:async()=>{}}),createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},drawImage(){},fillText:t=>labels.push(t)}),toBlob:fn=>fn(new Blob(['test'],{type:'image/png'}))})}
const Pub=new Function('document','navigator','location',readFileSync('public/brand.js','utf8')+';return Pub')(fake,{canShare:()=>true,share:async()=>{}},{host:'quiz.example'})
await Pub.share({round:1,players:[{name:'Řehoř',score:1,total:0,rank:1,avg:15}]},{})
assert.ok(labels.includes('Řehoř')&&labels.includes('1,5 s'))
console.log('Phone and TV QR decoded. Czech share labels passed on a mock canvas.')
