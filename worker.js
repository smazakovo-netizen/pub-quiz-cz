import extra from './trivia.json' with {type:'json'}
import base from './questions.json' with {type:'json'}
import {party} from './party.js'
const bank=base.concat(extra)
function shuffle(items){
  for(let i=items.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[items[i],items[j]]=[items[j],items[i]]
  }
  return items
}
// Each slot matches a different family, independently of translated labels.
// Augmenting paths allow earlier picks to move when a later slot needs them.
const levels=[1,1,1,1,1,2,2,2,4,2]
function draw(recent=[]){
  const avoid=new Set(recent.slice(-60))
  function match(fresh){
    const groups=new Map()
    for(const q of bank){
      if(q[7]!=='pub'||fresh&&avoid.has(q[9]))continue
      const byTopic=groups.get(q[6])||new Map()
      groups.set(q[6],byTopic)
      if(!byTopic.has(q[8]))byTopic.set(q[8],[])
      byTopic.get(q[8]).push(q)
    }
    const owner=new Map(),chosen=[]
    function assign(i,seen){
      const available=groups.get(levels[i])
      if(!available)return false
      for(const topic of shuffle([...available.keys()])){
        if(seen.has(topic))continue
        seen.add(topic)
        if(!owner.has(topic)||assign(owner.get(topic),seen)){
          owner.set(topic,i)
          chosen[i]=available.get(topic)
          return true
        }
      }
      return false
    }
    return levels.every((_,i)=>assign(i,new Set()))?chosen:null
  }
  return (match(true)||match(false)).map(group=>{
    const fresh=group.filter(q=>!avoid.has(q[9]))
    const [category,question,choices,explanation,,,,,,index]=shuffle(fresh.length?fresh:group)[0]
    const options=shuffle([...choices])
    return {category,index,question,options,correct:options.indexOf(choices[0]),explanation}
  })
}
const fail=(error,status=400)=>{throw Response.json({error},{status})}
async function route(req,env){
  const url=new URL(req.url)
  const home=url.pathname==='/api/home'
  if(!home&&url.pathname!=='/api/room')fail('Nenalezeno.',404)
  if(req.method!==(home?'GET':'POST'))fail('Chybná metoda.',405)
  const session=req.headers.get('cookie')?.match(/(?:^|; *)pubquizcz=([a-f0-9-]{36})(?:;|$)/)?.[1]
  if(home)return Response.json({},{headers:{'Set-Cookie':'pubquizcz='+(session||crypto.randomUUID())+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=14400'+(url.protocol==='https:'?'; Secure':'')}})
  if(!session)fail('Povol cookies a obnov stránku.',403)
  if(req.headers.get('origin')&&req.headers.get('origin')!==url.origin)fail('Neplatný původ požadavku.',403)
  if(!/^application\/json\b/i.test(req.headers.get('content-type')||''))fail('Očekává se formát JSON.')
  const reader=req.body?.getReader()
  if(!reader)fail('Prázdný požadavek.')
  let used=0,bytes=new Uint8Array(2048)
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if(value.length+used>2048){reader.cancel();fail('Příliš velký požadavek.',413)}
    bytes.set(value,used);used+=value.length
  }
  let body
  try{body=JSON.parse(new TextDecoder().decode(bytes.subarray(0,used)))}catch{fail('Neplatný požadavek.')}
  if(!body||typeof body!=='object'||Array.isArray(body))fail('Neplatný požadavek.')
  return party((q,...args)=>env.DB.prepare(q).bind(...args),body,session,draw)
}
export default {
  async fetch(req,env){
    if(!new URL(req.url).pathname.startsWith('/api/'))return env.ASSETS.fetch(req)
    let res
    try{
      const limiter=new URL(req.url).pathname==='/api/room'?env.PARTY_LIMIT:env.API_LIMIT
      if(limiter&&!(await limiter.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success)fail('Příliš mnoho požadavků. Zkus to za chvíli.',429)
      res=await route(req,env)
    }catch(e){res=e instanceof Response?e:Response.json({error:'Připojení se nezdařilo. Zkus to znovu.'},{status:503})}
    res.headers.set('Cache-Control','private, no-store')
    return res
  },
  async scheduled(event,env){await env.DB.prepare('DELETE FROM rooms WHERE expires<=?').bind(event.scheduledTime).run()}
}

export {draw}
