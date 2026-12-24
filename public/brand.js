'use strict'
const Pub=(()=>{
  const icons=['🦊','🦁','🐸','🐙','🐝','🐬','🦉','🐞','🐻','🐼','🏜️🪱','💍🌋']
  const art=['Baryk','Eso','Blesk','Koruna']
  const src=n=>n===12?'/baryk.webp':'/badge-'+n+'.svg'
  function portrait(p){
    const n=p.icon
    if(n<12)return icons[n]
    const img=document.createElement('img')
    img.className='portrait';img.alt=art[n-12];img.src=src(n)
    return img
  }
  const progress=s=>'<div class="steps" aria-hidden="true">'+Array.from({length:s.count},(_,i)=>'<i class="'+(i<s.step?'past':i===s.step?'now':'')+'"></i>').join('')+'</div>'
  function clock(el,ms){
    const seconds=Math.max(0,Math.ceil(ms/1000))
    if(!el.querySelector('svg'))el.innerHTML='<svg viewBox="0 0 64 64" focusable="false" aria-hidden="true"><text x="32" y="32" text-anchor="middle" dominant-baseline="central"></text></svg>'
    const value=el.querySelector('text')
    if(value.textContent!==String(seconds)){
      value.textContent=String(seconds)
      el.setAttribute('aria-label',seconds+' s do konce')
    }
    el.style.setProperty('--left',Math.min(100,Math.max(0,ms/150))+'%')
    el.classList.toggle('last',ms<=5000)
  }
  function summary(s){
    const names=ps=>ps.map(p=>p.name).join(' & ')
    const winners=s.players.filter(p=>p.rank===1)
    const best=Math.min(...s.players.map(p=>p.quick??Infinity))
    const rise=Math.max(0,...s.players.map(p=>p.move||0))
    return {
      winner:names(winners)+(winners.length===1?' vítězí!':' se dělí o první místo!'),
      speed:isFinite(best)?'⚡ Nejrychlejší odpověď kola · '+names(s.players.filter(p=>p.quick===best))+' · '+(best/10).toFixed(1).replace('.',',')+' s':'',
      climb:rise?'Největší posun · '+names(s.players.filter(p=>p.move===rise))+' ↑'+rise:''
    }
  }
  function confetti(){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const box=document.createElement('div')
    box.className='confetti';box.setAttribute('aria-hidden','true')
    document.body.append(box)
    for(let i=0;i<42;i++){
      const fleck=document.createElement('i')
      box.append(fleck)
      fleck.style.left=(i*37%100)+'%'
      fleck.style.animationDelay=(i%9)*.09+'s'
    }
    setTimeout(()=>box.remove(),3400)
  }
  async function share(s,notice){
    const c=document.createElement('canvas'),ctx=c.getContext('2d')
    c.width=1080;c.height=570+s.players.length*102
    const text=(v,x,y,size,colour,width=900)=>{
      ctx.fillStyle=colour;ctx.font='600 '+size+'px Montserrat, sans-serif'
      ctx.fillText(v,x,y,width)
    }
    const cream='#fff6e2',ink='#063d32',lime='#dbfa45'
    ctx.fillStyle=ink;ctx.fillRect(0,0,c.width,c.height)
    ctx.strokeStyle='#ffad32';ctx.lineWidth=5;ctx.strokeRect(30,30,1020,c.height-60)
    const logo=document.querySelector('.brand img')
    await Promise.all([document.fonts.ready,logo.decode()])
    ctx.drawImage(logo,68,58,180,180)
    text('PUB QUIZ CZ',270,158,95,cream,730)
    text(s.solo?'SÓLO':'KVÍZ   /   KOLO '+s.round,275,215,36,lime)
    text(s.solo?'Můj výsledek':summary(s).winner,75,322,62,cream)
    text('POŘADÍ     HRÁČ',78,395,26,lime)
    text('ČAS',748,395,26,lime);text('BODY',872,395,26,lime)
    const sorted=[...s.players].sort((a,b)=>a.rank-b.rank)
    sorted.forEach((p,i)=>{
      const y=420+102*i
      ctx.fillStyle=p.rank===1?lime:cream;ctx.fillRect(72,y,936,88)
      text('#'+p.rank,91,y+59,36,ink)
      text(s.solo?'Sólo':p.name,217,y+59,39,ink,486)
      text(p.avg==null?'–':(p.avg/10).toFixed(1).replace('.',',')+' s',739,y+57,31,ink,113)
      text(String(p.total+p.score)+(s.solo?'/'+s.count:''),877,y+59,40,ink,120)
    })
    text(location.host,76,c.height-69,31,cream)
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
    if(!blob)throw Error('Obrázek není k dispozici')
    const file=new File([blob],'pub-quiz-cz.png',{type:blob.type})
    try{
      if(navigator.canShare?.({files:[file]})){
        await navigator.share({files:[file],title:'Výsledky Pub Quiz'})
        return
      }
    }catch(e){if(e.name==='AbortError')return}
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download=file.name;a.click()
    notice.textContent='Obrázek najdeš ve stažených souborech.'
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }
  const points=n=>n+(n===1?' bod':n>=2&&n<=4?' body':' bodů');return {points,icons,art,src,portrait,progress,clock,summary,confetti,share}
})()
