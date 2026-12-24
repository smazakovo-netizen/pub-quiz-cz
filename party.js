// A bounded roster and one immutable deck. Optimistic writes avoid losing
// simultaneous joins or answers, with a fresh read on each conflict.
const fail=(error,status=400)=>{throw Response.json({error},{status})}
const badge=x=>Number.isInteger(x)&&x>=0&&x<16?x:0
const member=(id,nick='',icon)=>({id,nick,icon:badge(icon),total:0,answers:[],seen:Date.now(),ready:true})
function nickname(value=''){
  if(typeof value!=='string'||!/^[\p{L}0-9 .’'-]{0,20}$/u.test(value))fail('Neplatná přezdívka.')
  return value.trim()
}
function phase(r,now){
  if(r.step<0)return 'lobby'
  if(r.step===r.deck.length)return 'done'
  if(now<r.until-15000)return 'countdown'
  return now<r.until?'playing':'reveal'
}
// Times and averages use tenths of a second. Incomplete legacy timings
// leave the whole score group tied, keeping the comparison transitive.
function totals(r,p){
  let points=p.total||0,ms=p.bankMs||0,measured=p.bankCount||0
  r.deck.forEach((q,i)=>{
    if(p.answers[i]!==q.correct)return
    points++
    if(Number.isInteger(p.times?.[i])){ms+=p.times[i];measured++}
  })
  return {points,ms,measured,avg:points&&points===measured?Math.round(ms/points/100):null}
}
function movement(players,round){
  const previous=players.filter(p=>p.joined<round)
  function ranks(list,points,time,key){
    const missing=new Set(list.filter(p=>p[time]==null).map(points))
    for(const p of list)p[key]=1+list.filter(q=>points(q)>points(p)||
      (points(q)===points(p)&&!missing.has(points(p))&&q[time]<p[time])).length
  }
  ranks(players,p=>p.total+p.score,'avg','rank')
  if(!(round>1))return
  ranks(previous,p=>p.total,'priorAvg','priorRank')
  for(const p of previous){
    p.move=p.priorRank-p.rank
    p.passed=previous.filter(q=>q.priorRank<p.priorRank&&q.rank>p.rank).map(q=>q.id)
  }
}
const online=(p,now)=>p.seen==null||now-p.seen<24000
const hostOf=r=>r.hostId??r.people[0].id
function advance(r,now,lead=0){
  delete r.autoAt
  r.step++
  r.until=r.step<r.deck.length?now+lead+15000:0
}
function view(code,r,me,waiting=false){
  if(!waiting&&r.previous&&r.people[me].ready===false){
    const prior=r.previous.people.findIndex(p=>p.id===r.people[me].id)
    if(prior>=0)return view(code,r.previous,prior,true)
  }
  const now=Date.now(), state=phase(r,now), step=r.step
  const show=state==='reveal'||state==='done'
  const players=r.people.map(({answers},i)=>({
    id:i+1,seat:r.people[i].seat??i+1,host:r.people[i].id===hostOf(r),online:online(r.people[i],now),ready:r.people[i].ready!==false,joined:r.people[i].joined||1,icon:badge(r.people[i].icon),total:r.people[i].total||0,name:r.people[i].nick ? r.people[i].nick+' #'+(r.people[i].seat??i+1) : 'Hráč '+(r.people[i].seat??i+1),
    ...(state==='reveal'&&!r.solo?{vote:answers[step]??null}:{}),
    ...(show?{score:r.deck.reduce((n,q,j)=>n+Number(answers[j]===q.correct),0)}:{})
  }))
  if(state==='reveal'&&!r.solo){
    players.forEach((p,i)=>{
      const ms=r.people[i].times?.[step]
      if(ms!=null)p.time=Math.round(ms/100)
    })
    const right=players.filter(p=>p.vote===r.deck[step].correct)
    if(right.every(p=>p.time!=null)){
      const best=Math.min(...right.map(p=>p.time))
      for(const p of right)if(p.time===best)p.fastest=true
    }
  }
  if(state==='done'){
    players.forEach((p,i)=>{
      const source=r.people[i]
      p.avg=totals(r,source).avg
      const correctTimes=(source.times||[]).filter((ms,j)=>Number.isInteger(ms)&&source.answers[j]===r.deck[j].correct)
      if(correctTimes.length)p.quick=Math.round(Math.min(...correctTimes)/100)
      p.priorAvg=p.total&&source.bankCount===p.total?Math.round(source.bankMs/p.total/100):null
    })
    movement(players,r.round)
  }
  const choice=r.people[me].answers[step]??null
  const q=state==='countdown'?null:r.deck[step]
  const question=q&&{category:q.category,index:q.index,prompt:q.question,options:q.options,...(show?{correct:q.correct,explanation:q.explanation}:{})}
  const review=state==='done'?r.deck.map((item,j)=>({
    category:item.category,ms:r.people[me].times?.[j]??null,prompt:item.question,correct:item.options[item.correct],
    explanation:item.explanation,answers:r.people.map(p=>item.options[p.answers[j]]??null)
  })):undefined
  return Response.json({code,submitted:state==="playing"?r.people.filter(p=>p.answers[step]!=null).length:undefined,count:r.deck.length,round:r.round||1,level:r.level||'Classic',solo:!!r.solo,review,waiting,host:!waiting&&r.people[me].id===hostOf(r),me:me+1,players,resultId:state==='done'?r.resultId:undefined,phase:state,step,question,
    autoIn:r.autoAt?Math.max(0,r.autoAt-now):null,startsIn:Math.max(0,r.until-now-15000),remaining:Math.min(15000,Math.max(0,r.until-now)),answered:choice!==null,choice})
}
export async function party(sql,body,player,draw){
  const received=Date.now()
  const {code,action,step,answer}=body
  if(Object.keys(body).some(k=>!['code','action','step','answer','nick','recent','icon','round','level','seat','countdown'].includes(k)))fail('Neplatný požadavek.')
  if(action==='create'||action==='solo'){
    const solo=action==='solo'
    const recent=Array.isArray(body.recent)?body.recent.filter(Number.isInteger).slice(-60):[]
    for(let i=0;i<5;i++){
      const key=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
      const level='Classic'
      const room={level,round:1,recent,resultId:crypto.randomUUID(),people:[member(player,nickname(body.nick),body.icon)],solo,deck:draw(recent,level),step:solo?0:-1,until:solo?Date.now()+15000:0}
      if(await sql('INSERT OR IGNORE INTO rooms VALUES(?,?,0,?) RETURNING code',key,Date.now()+14400000,JSON.stringify(room)).first())
        return view(key,room,0)
    }
    fail('Zkus založit novou hru.',503)
  }
  if(typeof code!=='string'||!/^\d{6}$/.test(code))fail('Zadej šestimístný kód.')
  for(let n=0;n<12;n++){
    const row=await sql('SELECT * FROM rooms WHERE code=?',code).first()
    const now=Date.now()
    if(!row||row.expires<=now)fail('Hra neexistuje nebo už skončila.',404)
    const r=JSON.parse(row.data),state=phase(r,now)
    r.people.forEach((p,i)=>{p.seat??=i+1;p.seen??=now})
    r.nextSeat??=r.people.length+1
    r.hostId??=r.people[0].id
    let me=r.people.findIndex(p=>p.id===player)
    if(me<0&&r.removed?.includes(player))fail('Zakladatel tě odebral ze hry.',403)
    if(action==='inspect'&&me<0){
      if(r.solo||state!=='lobby')fail('Hra už začala.',409)
      if(r.people.length>=10)fail('Hra je plná.',409)
      return Response.json({phase:'identity',code})
    }
    if(action==='join'&&me<0){
      if(r.solo||state!=='lobby')fail('Hra už začala.',409)
      if(r.people.length>=10)fail('Hra je plná.',409)
      me=r.people.push(member(player,nickname(body.nick),body.icon??r.people.length))-1
      r.people[me].seat=r.nextSeat++
      r.people[me].joined=r.round||1
    }else{
      if(me<0)fail('Nejdřív se připoj ke hře.',403)
      const self=r.people[me], host=r.people.find(p=>p.id===r.hostId)
      let changed=false
      if(!r.solo&&(!host||!online(host,now))){
        r.hostId=player
        changed=true
      }
      if(!r.solo&&(changed||now-self.seen>=7500||action!=='state')){
        self.seen=now
        changed=true
      }
      if(['state','join','inspect'].includes(action)){
        if(r.autoAt&&now>=r.autoAt)advance(r,now)
        else if(state==='playing'&&!r.solo&&r.people.some(p=>p.answers[r.step]!=null)&&r.people.every(p=>!online(p,now)||p.answers[r.step]!=null)){
          r.until=now;r.autoAt=now+4000
        }else if(!changed)return view(code,r,me)
      }else if(action==='ready'&&state==='lobby'&&body.round===r.round-1){
        self.ready=true
      }else {
        if((body.round??1)!==(r.round||1))return view(code,r,me)
        if(action==='rematch'){
          if(player!==r.hostId||r.solo)fail('To může jen zakladatel hry.',403)
          if(state!=='done')return view(code,r,me)
          r.previous=JSON.parse(JSON.stringify({...r,previous:undefined,removed:undefined}))
          for(const p of r.people){
            p.ready=p.id===player
            const sum=totals(r,p)
            p.total=sum.points
            p.bankMs=sum.ms
            p.bankCount=sum.measured
            p.times=[]
            p.answers=[]
          }
          r.round=(r.round||1)+1
          r.resultId=crypto.randomUUID()
          r.recent=[...(r.recent||[]),...r.deck.map(q=>q.index)].slice(-60)
          r.level='Classic'
          r.deck=draw(r.recent)
          r.step=-1
        }else if(action==='remove'){
          if(player!==r.hostId)fail('Hráče může odebrat jen zakladatel hry.',403)
          if(!['lobby','reveal'].includes(state)||r.autoAt||(state==='reveal'&&step!==r.step))return view(code,r,me)
          const target=r.people.find(p=>p.seat===body.seat)
          if(!target||target===self)return view(code,r,me)
          r.removed=[...(r.removed||[]),target.id].slice(-40)
          r.people=r.people.filter(p=>p!==target)
          me=r.people.indexOf(self)
        }else if(action==='rename'){
          if(state!=='lobby')return view(code,r,me)
          r.people[me].nick=nickname(body.nick)
          r.people[me].icon=badge(body.icon)
        }else if(action==='answer'){
          if(!Number.isInteger(answer)||answer<0||answer>3)fail('Neplatná odpověď.')
          if(state!=='playing'||step!==r.step||r.people[me].answers[step]!=null)return view(code,r,me)
          r.people[me].answers[step]=answer
          const times=r.people[me].times??=[]
          times[step]=Math.max(0,received-(r.until-15000))
          if(r.solo)r.until=now
          else if(r.people.every(p=>!online(p,now)||p.answers[step]!=null)){
            r.until=now
            r.autoAt=now+4000
          }
        }else if(action==='start'||action==='next'){
          if(player!==r.hostId)fail('To může jen zakladatel hry.',403)
          if(action==='start'&&!r.solo&&r.people.length<2)fail('Počkej na dalšího hráče.',409)
          if(action==='start'?state!=='lobby':state!=='reveal'||step!==r.step)return view(code,r,me)
          if(action==='start'){
            if(r.people.some(p=>p.ready===false||!online(p,now)))return view(code,r,me)
            delete r.previous
            r.sync=body.countdown===true
          }
          advance(r,now,r.solo||!r.sync?0:action==='start'?3000:1600)
        }else fail('Neznámá akce.')
      }
    }
    if(await sql('UPDATE rooms SET data=?,version=version+1 WHERE code=? AND version=? AND expires=? RETURNING code',JSON.stringify(r),code,row.version,row.expires).first())return view(code,r,me)
  }
  fail('Zkus to znovu.',409)
}
