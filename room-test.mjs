import assert from 'node:assert/strict'
import {local} from './preview.mjs'
import worker from './worker.js'
const env=local()
const base='https://quiz.test'
const get=path=>worker.fetch(new Request(base+path),env)
for(const path of ['/','/slide.html','/baryk.webp','/brand.js','/app.js','/slide.js']){
  const response=await get(path)
  assert.equal(response.status,200,path)
  if(path.endsWith('.html')||path==='/')assert.match(await response.text(),/lang="cs-CZ"/)
  if(path.endsWith('.js'))new Function(await response.text())
}
assert.equal((await get('/questions.json')).status,404)
let now=Date.now()
const original=Date.now
Date.now=()=>now
async function browser(){
  const cookie=(await get('/api/home')).headers.get('set-cookie').split(';')[0]
  assert.match(cookie,/^pubquizcz=/)
  return async(action,body={},status=200)=>{
    const r=await worker.fetch(new Request(base+'/api/room',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({action,...body})}),env)
    const s=await r.json()
    assert.equal(r.status,status,action+JSON.stringify(s.error))
    return s
  }
}
const host=await browser(),guest=await browser()
let s=await host('solo')
for(let step=0;step<10;step++){
  assert.equal(s.step,step)
  assert.equal(s.question.correct,undefined)
  now+=step?800:15000
  const a=await host('answer',{code:s.code,step,answer:0})
  assert.equal(a.choice,step?0:null)
  s=await host('next',{code:s.code,step})
}
assert.equal(s.phase,'done')
assert.equal(s.review.length,10)
const {code}=await host('create',{nick:'Řehoř'})
await host('start',{code},409)
assert.equal((await guest('inspect',{code})).phase,'identity')
await guest('join',{code,nick:'Šárka'})
await guest('start',{code},403)
await host('answer',{code,score:55},400)
s=await host('start',{code,countdown:true})
assert.equal(s.phase,'countdown')
assert.equal(s.question,null)
now+=3000
for(let step=0;step<10;step++){
  s=await host('state',{code})
  assert.equal(s.step,step)
  assert.equal(s.remaining,15000)
  const g=await guest('inspect',{code})
  assert.deepEqual(s.question,g.question)
  assert.equal(g.question.correct,undefined)
  const row=env.sqlite.prepare('SELECT data FROM rooms WHERE code=?').get(code)
  const answer=JSON.parse(row.data).deck[step].correct
  now+=500
  await host('answer',{code,step,answer})
  assert.equal((await host('answer',{code,step,answer:(answer+1)%4})).choice,answer)
  now+=500
  s=await guest('answer',{code,step,answer})
  assert.equal(s.phase,'reveal')
  assert.equal(s.autoIn,4000)
  assert.equal(s.players[0].fastest,true)
  assert.equal(s.players[1].vote,answer)
  now+=4001
  s=await host('state',{code})
  now+=s.startsIn
}
assert.equal(s.phase,'done')
assert.deepEqual(s.players.map(p=>[p.score,p.rank]),[[10,1],[10,2]])
assert.ok(s.review.every(q=>q.answers.length===2))
await host('rematch',{code})
assert.equal((await host('start',{code,round:2})).phase,'lobby')
await guest('ready',{code,round:1})
assert.equal((await host('start',{code,round:2})).phase,'playing')
now+=25000
assert.equal((await guest('state',{code})).host,true)
await guest('next',{code,round:2,step:0})
now+=14400001
await host('state',{code},404)
Date.now=original
console.log('Assets, solo, party, deadlines, duplicate, rematch, takeover and expiry passed')
