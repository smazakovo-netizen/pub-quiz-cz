import assert from 'node:assert/strict'
import worker from './worker.js'
import {local} from './preview.mjs'
const env=local()
const ids=Array.from({length:11},()=>crypto.randomUUID())
 let code
 async function send(index,action,props={},status=200){
  const result=await worker.fetch(new Request('https://example.org/api/room',{method:'POST',headers:{cookie:'pubquizcz='+ids[index],'content-type':'application/json'},body:JSON.stringify({code,action,...props})}),env)
  const data=await result.json()
  assert.equal(result.status,status,data.error)
  assert.ok(!ids.some(id=>JSON.stringify(data).includes(id)))
  return data
 }
 code=(await send(0,'create')).code
 await send(0,'start',{},409)
 await Promise.all(ids.slice(1,10).map((_,i)=>send(i+1,'join')))
 await send(10,'join',{},409)
 await send(2,'start',{},403)
 const start=await send(0,'start')
 assert.equal(start.players.length,10)
 assert.equal(start.question.correct,undefined)
 assert.equal(start.phase,'playing')
 assert.equal((await send(0,'next',{step:0})).step,0)
 await send(1,'answer',{step:0,answer:0,score:5},400)
 await Promise.all(ids.slice(0,10).map((_,i)=>send(i,'answer',{answer:1,step:0})))
 assert.equal((await send(1,'answer',{answer:2,step:0})).choice,1)
 assert.equal((await send(1,'join')).choice,1)
 await env.sqlite.prepare("UPDATE rooms SET data=json_set(data,'$.until',0)").run()
 const reveal=await send(3,'state')
 assert.ok(reveal.players.every(p=>p.score===Number(reveal.question.correct===1)))
 await send(2,'next',{step:0},403)
 await Promise.all([send(0,'next',{step:0}),send(0,'next',{step:0})])
 assert.equal((await send(0,'state')).step,1)
 await env.sqlite.prepare('UPDATE rooms SET expires=0').run()
 await send(0,'state',{},404)
 console.log('SQLite concurrency passed: 10 simultaneous players, cap, identity isolation, no key, CAS, host authority, expiry')
