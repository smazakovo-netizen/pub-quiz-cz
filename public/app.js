'use strict';
const $=selector=>document.querySelector(selector);
const main=$('#main');
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const arrow='<span aria-hidden="true">→</span>';
async function api(path,body){
  const res=await fetch('/api/'+path,{
    signal:AbortSignal.timeout(10000),cache:'no-store',
    ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data) throw Object.assign(Error(data?.error||'Připojení se nezdařilo. Zkus to znovu.'),{status:res.status});
  return data;
}
function message(e){
  return e.name==='TimeoutError'||e instanceof TypeError?'Zkontroluj připojení a zkus to znovu.':esc(e.message);
}
function inRound(active) {
  document.body.classList.toggle('playing',active);
  if(active) $('details').open=false;
}
function paint(html){
  main.innerHTML=html;
  const heading=$('h1');
  heading.tabIndex=-1;
  heading.focus({preventScroll:true});
  window.scrollTo(0,0);
}
async function boot(){
  main.innerHTML='<p role="status">Načítáme kvíz…</p>';
  try {
    const load=()=>api('home');
    if(navigator.locks) await navigator.locks.request('pub-quiz-cz-session',load);
    else await load();
    openRoom(new URLSearchParams(location.search).get('room')||'');
  } catch(e){
    paint('<section><h1>Kvíz se nepodařilo načíst</h1><p role="alert">'+message(e)+'</p><button class="cta" id="retry">Zkusit znovu</button></section>');
    $('#retry').onclick=boot;
  }
}
boot();
function openRoom(code) {
  const roomUrl = key => location.origin+'/?room='+encodeURIComponent(key);
  let countdown=true
  let current, poll, ticker, pending=false, revision=0;
  const leave='<a class="refresh" href="/">Zpět na začátek</a>';
  const alerts='<p id="roomError" role="alert"></p>';
  const valid = key => /^\d{6}$/.test(key);
  function read(key,fallback){
    try{return JSON.parse(localStorage.getItem('pqcz:'+key))??fallback}catch{return fallback}
  }
  function save(key,value){
    try{localStorage.setItem('pqcz:'+key,JSON.stringify(value));return true}catch{return false}
  }
  const icons=[...Pub.icons,...Pub.art.map((name,i)=>'<img class="portrait" alt="'+name+'" src="'+Pub.src(12+i)+'">')]
  const badge=p=>'<span class="badge b'+p.icon+'">'+icons[p.icon]+'</span>'+esc(p.name)
  let audio, sound=read('sound',false), lastTick
  const toggle=document.createElement('button')
  toggle.id='sound'
  main.after(toggle)
  function soundLabel(){
    toggle.textContent='Zvuk '+(sound?'zapnutý':'vypnutý')
    toggle.setAttribute('aria-pressed',String(sound))
  }
  function tone(hz){
    if(!audio||!sound)return
    const osc=audio.createOscillator(), gain=audio.createGain()
    osc.frequency.value=hz
    gain.gain.value=.065
    gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.13)
    osc.connect(gain).connect(audio.destination)
    osc.start();osc.stop(audio.currentTime+.14)
  }
  document.addEventListener('click',()=>{
    if(window.AudioContext&&sound){audio??=new AudioContext();audio.resume()}
  },true)
  toggle.onclick=()=>{
    sound=!sound;save('sound',sound);soundLabel()
    if(sound&&window.AudioContext){audio??=new AudioContext();audio.resume();tone(660)}
  }
  soundLabel()
  function best(list){
    return [10,5].flatMap(n=>{
      const scores=list.filter(x=>(x.count??5)===n)
      return scores.length?[Math.max(...scores.map(x=>x.points))+' / '+n]:[]
    }).join(' · ')
  }
  function personal(list){
    if(!list.length)return ''
    const items=list.flatMap(s=>s.detail||[])
    const total=list.reduce((n,s)=>n+(s.count??5),0)
    const right=list.reduce((n,s)=>n+s.points,0)
    const times=items.filter(x=>Number.isFinite(x.ms))
    const topics=new Map()
    let longest=0
    for(const game of list){
      let streak=0
      for(const x of game.detail||[]){
        streak=x.hit?streak+1:0
        longest=Math.max(longest,streak)
        if(!x.topic)continue
        const row=topics.get(x.topic)||{name:x.topic,n:0,score:0}
        row.n++;row.score+=Number(x.hit);topics.set(x.topic,row)
      }
    }
    const ranked=[...topics.values()].filter(x=>x.n>=3).sort((a,b)=>b.score/b.n-a.score/a.n)
    const line=x=>esc(x.name)+' '+x.score+'/'+x.n
    const strong=ranked[0],weak=ranked.at(-1)
    return '<p>'+list.length+(list.length===1?' hra · ':list.length<5?' hry · ':' her · ')+Math.round(right/total*100)+' % správně</p>'+
      (items.length?'<p>Nejdelší série · '+longest+' správně'+(times.length?' · '+(times.reduce((n,x)=>n+x.ms,0)/times.length/1000).toFixed(1).replace('.',',')+' s na odpověď':'')+'</p>':'')+
      (strong&&strong.score/strong.n>weak.score/weak.n?'<p>Nejlépe ti jde · '+line(strong)+'<br>Zkus procvičit · '+line(weak)+'</p>':'<p>Porovnání se objeví po třech pokusech ve dvou tématech s různou úspěšností.</p>')+
      '<p>Poslední výsledky od nejnovějšího</p><div class="recentGames">'+list.slice(0,10).map(x=>'<span>'+esc(x.points)+'/'+esc(x.count??5)+'</span>').join('')+'</div>'
  }
  function record(s,player,rank){
    if(!s.resultId)return ''
    const key=s.solo?'soloScores':'scores'
    const previous=read(key,[])
    const scores=[{id:s.resultId,detail:s.solo?s.review.map(q=>({topic:q.category,ms:q.ms,hit:q.answers[0]===q.correct})):undefined,count:s.count,name:player.name,points:player.score,place:rank,total:s.players.length,date:Date.now()},...previous.filter(x=>x.id!==s.resultId)].slice(0,50)
    if(!previous.some(x=>x.id===s.resultId)&&!save(key,scores))return 'Výsledek nelze na tomto zařízení uložit.'
    return 'Uloženo v zařízení · Rekord '+best(scores)
  }
  const bird=(line,mood='')=>'<div class="who '+mood+'"><img src="/baryk.webp" alt="Baryk"><span>'+esc(line)+'</span></div>'
  function identity(action){
    inRound(false)
    const names=['Liška','Lev','Žába','Chobotnice','Včela','Delfín','Sova','Slunéčko','Medvěd','Panda','Písečný červ','Jeden prsten',...Pub.art]
    const pref=read('icon',Math.floor(Math.random()*icons.length))
    paint(`<section class="paper group" id="intro">
      <h1>Kdo hraje?</h1>
      <p>${action==='create'?'Hru řídíš a taky hraješ.':'Připojuješ se ke hře '+esc(code)}</p>
      <form id="introduce"><label for="yourName">Přezdívka pro ostatní hráče</label>
      <input id="yourName" maxlength="20" placeholder="Nepovinné · až 20 znaků" autocomplete="nickname" value="${esc(read('nick',''))}">
      <div id="look"></div><label for="yourIcon">Vyber si odznak</label>
      <select id="yourIcon">${names.map((name,i)=>'<option value="'+i+'" '+(i===pref?'selected':'')+'>'+(Pub.icons[i]||'★')+' '+name+'</option>').join('')}</select>
      ${alerts}<button class="cta">${action==='create'?'Vytvořit hru':'Připojit se'} →</button></form>${leave}</section>`)
    const picker=$('#yourIcon')
    picker.onchange=()=>$('#look').innerHTML=icons[Number(picker.value)]
    picker.onchange()
    $('#introduce').onsubmit=e=>{
      e.preventDefault()
      const nick=$('#yourName').value.trim()
      if(!/^[\p{L}0-9 .’'-]{0,20}$/u.test(nick)){
        $('#roomError').textContent='Použij písmena, číslice, mezery, tečky, apostrofy nebo spojovníky.'
        return
      }
      send(action,{nick,icon:Number(picker.value)})
    }
  }
  function manage(s){
    if(!s.host)return
    main.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
      const target=s.players.find(p=>p.seat===Number(b.dataset.remove))
      if(target&&confirm('Odebrat hráče '+target.name+' ze hry? Návrat nebude možný.'))send('remove',{seat:target.seat,step:s.step})
    })
  }
  function removal(p){
    return '<button type="button" class="remove" data-remove="'+p.seat+'" aria-label="Odebrat hráče '+esc(p.name)+'">Odebrat</button>'
  }
  function setup(error='') {
    const scores=read('scores',[])
    inRound(false);
    paint(`<section id="setup" class="paper group">
      <div class="tag">Hospodský kvíz · 2–10 hráčů</div>
      <h1>Dáme kvíz?</h1>
      <p>10 otázek · 15 sekund na každou</p>
      <button id="createRoom" class="cta">Založit hru ${arrow}</button>
      <form id="roomForm">
        <label for="roomCode">Máš kód hry?</label>
        <input id="roomCode" placeholder="000000" inputmode="numeric" autocomplete="off" maxlength="7" required>
        <button id="joinRoom" >Připojit se ${arrow}</button>
      </form>${alerts}
      <button id="solo">Hrát sólo ${arrow}</button>
      <p class="hint">${read('soloScores',[]).length?'Sólo rekord · '+best(read('soloScores',[])):scores.length?'Rekord v partě · '+best(scores):'Na sólo kód nepotřebuješ.'}</p>
      <details id="profile"><summary>Moje výsledky v tomto zařízení</summary>
      <h3>Sólo</h3>
      <p>${read('soloScores',[]).length?'Osobní rekord · '+best(read('soloScores',[])):'Zahraj si sólo a nastav první rekord.'}</p>
      ${personal(read('soloScores',[]))}
      ${read('soloScores',[]).map(x=>`<p>${new Date(x.date).toLocaleDateString('cs-CZ')} · ${esc(x.points)}/${esc(x.count??5)}</p>`).join('')}
      <h3>Hry v partě</h3>
      <p>${scores.length?'Rekord '+best(scores)+' · Uložené hry: '+scores.length:'Po první hře tu uvidíš výsledek.'}</p>
      ${scores.map(x=>`<p>${new Date(x.date).toLocaleDateString('cs-CZ')} · ${esc(x.name)} · ${esc(x.points)}/${esc(x.count??5)} · Pořadí ${esc(x.place)} z ${esc(x.total)}</p>`).join('')}
      <button id="clearProfile">Smazat výsledky a přezdívku</button></details></section>`);
    $('#clearProfile').onclick=()=>{
      if(confirm('Smazat výsledky a přezdívku z tohoto prohlížeče?')){
        save('scores',[]);save('soloScores',[]);save('recent',[]);save('nick','');save('icon',0);setup()
      }
    };
    $('#roomError').innerHTML=error;
    $('#solo').onclick=()=>send('solo');
    $('#createRoom').onclick=()=>identity('create');
    $('#roomForm').onsubmit=e=>{
      e.preventDefault();
      code=$('#roomCode').value.replace(/\s/g,'');
      if(!valid(code)) {
        $('#roomError').textContent='Zadej šestimístný kód hry.';
        $('#roomCode').focus();
      } else send('inspect');
    };
  }
  function roster(s) {
    if(s.solo)return '';
    return '<p class="hint roster">Spoluhráči · '+s.players.filter(p=>p.id!==s.me).map(p=>badge(p)).join(' · ')+'</p>';
  }
  function lobby(s) {
    const mine=s.players.find(p=>p.id===s.me);
    const savedName=mine.name.replace(/ #\d+$/,'');
    const fieldName=mine.name===savedName?'':savedName;
    const link=roomUrl(code);
    paint(`<section id="roomLobby" class="paper group">
      <span class="tag">${s.host?"Řídíš hru":"Jsi ve hře"}</span>
      <h1>Kód hry <strong>${esc(code)}</strong></h1>
      ${bird(s.host?'Otázky mám já. Hru řídíš ty.':'Ahoj, '+mine.name+'!')}
      <p>Kolo ${s.round} · Naskenuj a připoj se</p><canvas id="qr" aria-label="QR kód pro připojení"></canvas>
      <div class="roomTools">
        <button id="roomInvite">Kopírovat odkaz</button>
        ${s.host?'<a id="slide" href="/slide.html?room='+encodeURIComponent(code)+'" target="_blank" rel="noopener">Na televizi</a>':''}
      </div>
      <p id="copyRoom" role="status"></p>
      <p class="hint">Každý hráč potřebuje vlastní zařízení. Hra se uzavře po čtyřech hodinách.</p>
      ${s.host?'<button id="startRoom" class="cta">Spustit kvíz '+arrow+'</button>':''}
      <p id="roomStatus" role="status"></p>${alerts}
      <h2 id="roomCount"></h2>
      <ul id="roomPlayers"></ul>
      <form id="nickname"><label for="nick">Přezdívka pro ostatní hráče</label>
      <input id="nick" maxlength="20" autocomplete="off" placeholder="Nepovinné · až 20 znaků" value="${esc(fieldName)}">
      <label for="icon">Tvůj odznak</label><select id="icon">${icons.map((v,i)=>'<option value="'+i+'" '+(mine.icon===i?'selected':'')+'>'+(i>=12?'★':v)+' '+['Liška','Lev','Žába','Chobotnice','Včela','Delfín','Sova','Slunéčko','Medvěd','Panda','Písečný červ · Duna','Jeden prsten · Pán prstenů',...Pub.art][i]+'</option>').join('')}</select>
      <div id="artBadges" aria-label="Kreslené odznaky">${Pub.art.map((name,i)=>`<button type="button" aria-label="${name}" data-badge="${12+i}"><img width="38" height="38" src="${Pub.src(12+i)}" alt=""></button>`).join("")}</div><button>Uložit jméno a odznak</button><p id="nameState" role="status" class="hint roster">Ostatní tě vidí jako ${esc(mine.name)}</p></form>
      <p class="hint">${s.count} otázek · 15 sekund na každou · Při shodě rozhoduje rychlost správných odpovědí</p>
      ${leave}</section>`);
    lobbyQR(link)
    const start=$('#startRoom');
    if(start){
      start.insertAdjacentHTML('beforebegin','<label class="countPref"><input type="checkbox" id="countPref"> Odpočet 3 sekund před startem</label>')
      $('#countPref').checked=countdown
      $('#countPref').onchange=e=>{countdown=e.target.checked}
    }
    main.querySelectorAll('[data-badge]').forEach(b=>b.onclick=()=>{
      $('#icon').value=b.dataset.badge
      $('#icon').onchange()
      $('#nickname').requestSubmit()
    })
    $('#icon').onchange=()=>{$('#nameState').textContent='Změnu potvrď tlačítkem Uložit jméno a odznak.'};
    $('#nick').oninput=()=>{
      if(start)start.textContent=$('#nick').value.trim()===fieldName?'Spustit kvíz →':'Uložit a začít →';
      $('#nameState').textContent=$('#nick').value.trim()===fieldName?'Ostatní tě vidí jako '+mine.name:'Změnu potvrď tlačítkem Uložit jméno a odznak.';
    };
    $('#nickname').onsubmit=e=>{
      e.preventDefault()
      const nick=$('#nick').value.trim()
      if(!/^[\p{L}0-9 .’'-]{0,20}$/u.test(nick)){
        delete e.currentTarget.dataset.start;
        $('#roomError').textContent='Použij písmena, číslice, mezery, tečky, apostrofy nebo spojovníky.'
        return
      }
      const launch=e.currentTarget.dataset.start==='yes';
      delete e.currentTarget.dataset.start;
      send('rename',{nick,icon:Number($('#icon').value)},launch)
    }
    const notice=$('#copyRoom');
    $('#roomInvite').onclick=async()=>{
      try {
        await navigator.clipboard.writeText(link);
        notice.textContent='Odkaz zkopírován.';
      } catch {
        notice.innerHTML='<label for="manualRoom">Zkopíruj tento odkaz</label><input id="manualRoom" readonly value="'+esc(link)+'">';
        notice.querySelector('input').select();
      }
    };
    if(s.host) $('#startRoom').onclick=()=>{
      if($('#nick').value.trim()!==fieldName||Number($('#icon').value)!==mine.icon){
        $('#nickname').dataset.start='yes';
        $('#nickname').requestSubmit();
        return;
      }
      send('start');
    };
  }
  function updateLobby(s) {
    const count=s.players.length;
    $('#roomCount').textContent=count+' / 10 · obsazená místa';
    const list=$('#roomPlayers');
    const names=JSON.stringify(s.players);
    if(list.dataset.names!==names){
      list.dataset.names=names;
      list.innerHTML=s.players.map(p=>`<li class="${p.id===s.me?'mine':''} ${p.online?'':'offline'}">${badge(p)}${p.id===s.me?' · ty':''}<small>${p.host?'👑 Zakladatel · ':''}${!p.online?'Offline':p.ready?'Připraveno':'Prohlíží výsledky'}</small>${s.host&&!p.host?removal(p):''}</li>`).join('');
      manage(s)
    }
    $('#roomStatus').textContent=s.host?(count<2?'Pošli kód ostatním. Stačí dva hráči, každý na vlastním zařízení.':'Můžete začít. Počet hráčů: '+count+'.'):'Čekáme, až zakladatel spustí hru.';
    const waiting=s.players.filter(p=>!p.ready||!p.online)
    if(waiting.length)$('#roomStatus').textContent='Čekáme na: '+waiting.map(p=>p.name).join(', ')+'.'
    if(s.host)$('#startRoom').disabled=count<2||waiting.length>0;
  }
  function playing(s,end) {
    const unlock=performance.now()+(s.solo&&s.step>0?400:0)
    const id=s.question.index;
    if(Number.isInteger(id)){
      const recent=read('recent',[])
      if(recent.at(-1)!==id)save('recent',[...recent,id].slice(-60))
    }
    const q=s.question, me=s.players.find(p=>p.id===s.me);
    paint(`<section class="paper round" id="roomPlaying">
      <div class="match"><div><b>${badge(me)}</b>Otázka ${s.step+1} / ${s.count}</div>
      <div id="timer" role="timer" aria-label="Zbývající čas"></div></div>
      <div id="category">${esc(q.category||'Všeobecný přehled')}</div>${Pub.progress(s)}<div class="meter" aria-hidden="true"><div></div></div>
      <div class="row"><div class="tag">${s.solo?"Sólo":'<span id="answeredCount">'+s.submitted+'/'+s.players.length+' odpovědí</span>'}</div><span role="status" id="timerWarning"></span></div>
      <h1 id="question">${esc(q.prompt)}</h1>
      <div class="choices answers" role="group" aria-labelledby="question">
      ${q.options.map((text,i)=>`<button data-answer="${i}" ${s.answered?'disabled':''} class="${s.choice===i?'selected':''}"><b>${'ABCD'[i]}</b>${esc(text)}</button>`).join('')}
      </div><p class="hint" id="roomStatus" role="status">${s.answered?'✓ Odpověď uložena. Čekáme na ostatní.':'Klepnutím odpověď rovnou odešleš.'}</p>${alerts}${roster(s)}</section>`);
    const buttons=[...main.querySelectorAll('.answers button')];
    buttons.forEach((btn,answer)=>btn.onclick=()=>{
      if(pending || s.answered || performance.now()<unlock || performance.now()>=end) return;
      buttons.forEach(b=>b.disabled=true);
      btn.classList.add('selected');
      $('#roomStatus').textContent='Odesíláme odpověď…';
      send('answer',{step:s.step,answer});
    });
    const bar=$('.meter div');
    const left=Math.max(0,end-performance.now());
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches && bar.animate){
      bar.animate([{transform:'scaleX('+Math.min(1,left/15000)+')'},{transform:'scaleX(0)'}],{duration:left,easing:'linear',fill:'forwards'});
    }
    let checking=false,nextCheck=performance.now()+1900
    function tick() {
      const ms=Math.max(0,end-performance.now());
      const sec=Math.ceil(ms/1000)
      if(sec>0&&sec<=3&&!s.answered&&lastTick!==s.step+':'+sec){lastTick=s.step+':'+sec;tone(440)}
      Pub.clock($('#timer'),ms)

      if(!s.solo&&!s.answered&&!pending&&!checking&&!document.hidden&&ms>750&&performance.now()>=nextCheck){
        checking=true
        api('room',{action:'state',code}).then(live=>{
          if(current===s&&live.phase==='playing'&&s.step===live.step&&live.round===s.round&&$('#answeredCount'))
            $('#answeredCount').textContent=live.submitted+'/'+live.players.length+' odpovědí'
        }).catch(()=>{}).finally(()=>{checking=false;nextCheck=performance.now()+1900})
      }
      if(!bar.animate) bar.style.transform='scaleX('+Math.min(1,ms/15000)+')';
      if(ms<=5000 && !s.answered && !$('.round.urgent')) {
        $('.round').classList.add('urgent');
        $('#timerWarning').textContent='Zbývá 5 sekund';
      }
      if(!ms) {
        clearInterval(ticker);
        buttons.forEach(b=>b.disabled=true);
        $('#roomStatus').textContent='Čas vypršel. Kontrolujeme odpovědi…';
        poll=setTimeout(()=>send('state'),150);
      }
    }
    ticker=setInterval(tick,100);
    tick();
  }
  const seconds=t=>t==null?'—':(t/10).toFixed(1).replace('.',',')+' s'
  function standings(s) {
    const rows=[...s.players].sort((a,b)=>a.rank-b.rank);
    let rank=1;
    return `<table id="roomResults">
      <caption>Kvízový večer · Kolo ${s.round}</caption>
      <thead><tr><th>Poř.</th><th>Hráč</th><th>Kolo</th><th>Celkem</th></tr></thead>
      <tbody>${rows.map((p,i)=>{
        rank=p.rank;
        return `<tr class="${rank===1?'gold':rank<=3?'medal':''} ${p.id===s.me?'mine':''}"><td>${['','🥇','🥈','🥉'][rank]||rank}${p.move==null?'':'<small class="shift">'+(p.move>0?'↑'+p.move:p.move<0?'↓'+(-p.move):'–')+'</small>'}</td><th scope="row">${badge(p)}${p.id===s.me?' · ty':''}</th><td>${p.score}</td><td>${p.score+p.total}<small class="avg">${seconds(p.avg)} prům.</small></td></tr>`;
      }).join('')}</tbody></table><p class="hint">Rozhodují body. Při shodě vyhrává kratší průměrný čas správných odpovědí za všechna kola.</p>`;
  }
  function reveal(s) {
    const q=s.question, good=s.choice===q.correct;
    const names=vote=>s.players.filter(p=>p.vote===vote).map(p=>
      '<span class="voter'+(p.id===s.me?' mine':'')+'">'+badge(p)+(p.id===s.me?' · ty':'')+(p.time==null?'':' · '+seconds(p.time))+(p.fastest?' <strong class="verdict" aria-label="Nejrychlejší správná odpověď">⚡</strong>':'')+'</span>'
    ).join('');
    const missed=names(null);
    paint(`<section class="paper round" id="roomReveal">
      <div class="match"><strong>Otázka ${s.step+1} / ${s.count}</strong><strong class="verdict">${good?'Správně +1':s.choice==null?'Čas vypršel':'Špatně'}</strong></div>
      ${Pub.progress(s)}
      <h1 id="question">${esc(q.prompt)}</h1>
      <div class="choices answers" role="list" aria-labelledby="question">
      ${q.options.map((option,i)=>`<div role="listitem" class="resultChoice ${i===q.correct?'pendingRight':''}">
        <b>${'ABCD'[i]}</b><div>${esc(option)}${i===q.correct?' <strong class="verdict">✓ Správně</strong>':''}
        <div class="roster votes">${names(i)}</div></div></div>`).join('')}
      </div>
      ${missed?'<div class="roster votes">Čas vypršel '+missed+'</div>':''}
      <div class="verdict">${bird(good?'Trefa!':s.choice==null?'To bylo o fous.':'Příště to vyjde.',good?'yes':'no')}</div>
      ${s.host&&s.autoIn==null?s.players.filter(p=>!p.host&&!p.online).map(p=>'<p>'+esc(p.name)+' · Offline</p>'+removal(p)).join(''):''}
      ${s.autoIn!=null?'<p role="status">Všichni aktivní hráči odpověděli · '+(s.step+1===s.count?'Výsledky':'Další otázka')+' za chvíli…</p>':s.host?'<button id="nextRoom" class="cta">'+(s.step===s.count-1?'Zobrazit výsledky':'Další otázka')+' '+arrow+'</button>':'<p id="roomStatus" role="status">Čekáme na zakladatele hry…</p>'}
      ${alerts}
      ${leave}</section>`);
    const panel=$('#roomReveal')
    const finish=()=>{
      if(!panel.isConnected)return
      panel.querySelector('.pendingRight')?.classList.add('right')
      panel.classList.add('resolved')
      tone(good?740:240)
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)finish()
    else setTimeout(finish,850)
    manage(s)
    if(s.host&&s.autoIn==null) $('#nextRoom').onclick=()=>send('next',{step:s.step});
  }
  function final(s) {
    const player=s.players.find(p=>p.id===s.me);
    const tied=s.players.filter(p=>p.rank===player.rank).length>1;
    const rank=player.rank;
    const result=Pub.summary(s)
    const quip=player.score===s.count?'Podezřele dobré. Telefony na stůl!':!player.score?'Aspoň byla legrace!':player.score*2===s.count?'Slušné! Ještě jedno kolo?':player.score*2>s.count?'Máš to v malíku!':'Co zkusit odvetu?'
    const tricky=s.review.map((q,i)=>({i,prompt:q.prompt,n:q.answers.filter(a=>a===q.correct).length})).sort((a,b)=>a.n-b.n)[0]
    const top=s.players.filter(p=>p.rank<=3).sort((a,b)=>a.rank-b.rank)
    paint(`<section class="paper group" id="roomFinal">
      <span class="tag">Pub Quiz CZ · ${esc(player.name)}</span>
      <h1>${s.solo?player.score+' / '+s.count:esc(result.winner)}</h1>
      ${bird(quip,rank===1?'yes':'')}
      ${s.solo?'<button id="again" class="cta">Hrát sólo znovu</button>':s.waiting?'<button id="ready" class="cta">Jdu do dalšího kola →</button>':s.host?'<button id="rematch" class="cta">Další kolo se stejnou partou →</button>':'<p id="waitingNote">Čekáme na otevření dalšího kola…</p>'}
      ${s.solo?'':'<div class="podium">'+top.map(p=>'<div class="place pos'+p.rank+'"><b>'+['','🥇','🥈','🥉'][p.rank]+'</b>'+badge(p)+'<strong>'+Pub.points(p.score+p.total)+'</strong></div>').join('')+'</div>'}
      <p class="honour">${esc(result.speed)}</p><p class="honour">${esc(result.climb)}</p>
      <p id="roomStatus" role="status">${s.solo?'Sólo dokončeno':(tied?'Dělené ':'')+'#'+rank+' · Toto kolo '+player.score+' / '+s.count}</p>
      ${player.passed?.length?'<p class="pass">🎉 Posun v pořadí před hráče '+s.players.filter(p=>player.passed.includes(p.id)).map(p=>esc(p.name)).join(', ')+'!</p>':''}
      ${s.solo?'':standings(s)}
      <p class="hint">${record(s,player,rank)}</p>
      ${s.solo?'<details><summary>Můj pokrok</summary>'+personal(read('soloScores',[]))+'</details>':tricky&&tricky.n<s.players.length?'<p class="hardest"><b>Nejtěžší otázka · '+tricky.n+'/'+s.players.length+' správně</b><br>'+esc(tricky.prompt)+'</p>':''}
      ${leave}
      <button id="shareCard">Sdílet obrázek s výsledky ↗</button>
      <p class="hint" id="shared" role="status">${s.solo?'':'Na obrázku jsou jména, časy a body hráčů.'}</p>
      <h2>${s.solo?'Tvoje odpovědi':'Odpovědi všech hráčů'}</h2>
      ${s.review.map((q,i)=>`<details class="review">
        <summary>${i+1}. ${esc(q.prompt)}</summary>
        <p>Správná odpověď · <strong>${esc(q.correct)}</strong></p>
        ${s.players.map((p,j)=>'<p><b>'+esc(p.id===s.me?'Ty':p.name)+'</b> · '+(q.answers[j]==null?'Čas vypršel':esc(q.answers[j])+(q.answers[j]===q.correct?' ✓ Správně':' ✕ Špatně'))+'</p>').join('')}
        <p>${esc(q.explanation)}</p></details>`).join('')}
      </section>`);
    if(!s.waiting&&(!s.solo||player.score===s.count))Pub.confetti()
    $('#shareCard').onclick=()=>Pub.share(s,$('#shared')).catch(()=>{$('#shared').textContent='Obrázek se nepodařilo vytvořit. Zkus to znovu.'})
    if(!s.waiting)tone(880)
    if($('#ready'))$('#ready').onclick=()=>send('ready')
    if($('#rematch'))$('#rematch').onclick=()=>send('rematch')
    if(s.solo)$('#again').onclick=()=>send('solo');
  }
  function render(s,end,force) {
    const same=!force && current?.phase===s.phase && current.step===s.step && current.round===s.round && current.host===s.host && current.waiting===s.waiting && (s.phase!=='reveal'||current.players.map(p=>p.online).join()===s.players.map(p=>p.online).join());
    current=s;
    // Do not start another timed solo question in a background tab.
    if(s.solo && s.phase==='reveal'){
      if(!document.hidden)return send('next',{step:s.step});
      return;
    }
    inRound(s.phase==='playing'||s.phase==='reveal');
    if(s.phase==='countdown'){
      paint('<section id="countIn"><h1>Připrav se</h1>'+bird('Otázka '+(s.step+1)+' z '+s.count)+'<strong role="timer" id="startIn"></strong></section>')
      const start=end-s.remaining+s.startsIn
      const update=()=>$('#startIn').textContent=Math.max(1,Math.ceil((start-performance.now())/1000))
      update();ticker=setInterval(update,100)
      poll=setTimeout(()=>send('state'),Math.max(40,start-performance.now()+20))
      return
    }
    if(s.phase==='lobby'){
      if(!same) lobby(s);
      updateLobby(s);
    } else if(s.phase==='playing') {
      playing(s,end);
      if(!s.solo&&s.answered)poll=setTimeout(()=>send('state'),Math.min(1450,Math.max(120,s.remaining+60)))
      return;
    } else if(s.phase==='done'){
      if(!same&&s.waiting&&$('#roomFinal')&&$('#roomFinal .podium')&&!$('#rematch')){
        const old=$('#roomFinal .who')
        if(old&&!$('#ready')){
          const ready=document.createElement('button')
          ready.id='ready';ready.className='cta';ready.textContent='Jdu do dalšího kola →'
          ready.onclick=()=>send('ready')
          old.after(ready)
          const note=$('#waitingNote');if(note)note.remove()
        }
      }else if(!same)final(s)
      if(!s.solo)poll=setTimeout(()=>send('state'),3500)
      return
    }
    else if(!same){reveal(s)}
    poll=setTimeout(()=>send('state'),s.autoIn==null?1250:s.autoIn+50);
  }
  async function send(action,extra={},launch=false) {
    if(pending || (action==='state' && document.hidden)) return;
    clearTimeout(poll);
    if(action!=="answer") clearInterval(ticker);
    const token=++revision;
    pending=action!=='state';
    if(pending) main.querySelectorAll('button').forEach(b=>b.disabled=true);
    const began=performance.now();
    try {
      const s=await api('room',{action,countdown:action==='start'&&countdown,round:current?.round||1,...(['create','solo','join'].includes(action)?{nick:read('nick',''),icon:read('icon',undefined)}:{}),...(['create','solo'].includes(action)?{recent:read('recent',[])}:{}),...(action==='create'?{}:{code}),...extra});
      if(token!==revision) return;
      if(s.phase==='identity'){pending=false;identity('join');return}
      if(['join','create'].includes(action)&&extra.icon!=null){save('nick',extra.nick);save('icon',extra.icon)}
      if(action==='state'&&s.answered&&s.phase==='playing'&&current?.answered&&current.phase==='playing'&&current.step===s.step&&current.round===s.round){
        if($('#answeredCount'))$('#answeredCount').textContent=s.submitted+'/'+s.players.length+' odpovědí'
        clearTimeout(poll)
        poll=setTimeout(()=>send('state'),Math.min(1450,Math.max(120,s.remaining+60)))
        return
      }
      clearTimeout(poll);
      clearInterval(ticker);
      pending=false;
      if(action==='create'||action==='solo'||action==='join'||action==='inspect'){
        code=s.code;
        history.replaceState(null,'',roomUrl(code));
      }
      if(action==='rename' && s.phase==='lobby') {save('nick',extra.nick);save('icon',extra.icon)}
      if(launch && s.host && s.phase==='lobby' && s.players.length>=2)return send('start');
      render(s,began+(performance.now()-began)/2+s.remaining,action!=='state');
    } catch(e) {
      if(token!==revision) return;
      clearTimeout(poll);
      clearInterval(ticker);
      pending=false;
      if(!current || [403,404,410].includes(e.status)) {
        current=null;
        setup(message(e));
        if(valid(code)) $('#roomCode').value=code;
        return;
      }
      if(current?.phase==='done'&&action==='state'){
        const status=$('#roomStatus')
        if(status)status.textContent='Výsledky jsou tady · Obnovujeme spojení…'
        poll=setTimeout(()=>send('state'),5000)
        return
      }
      inRound(false);
      current=null;
      paint(`<section class="paper group"><h1>Spojení přerušeno</h1>
        <p id="roomError" role="alert">${message(e)}</p>
        <p>Čas běží dál. Zkontroluj připojení a vrať se do hry.</p>
        <button class="cta" id="retry">Znovu se připojit</button>${leave}</section>`);
      $('#retry').onclick=()=>send('join');
    }
  }
  const resume=()=>{
    if(current && (!current.solo||current.phase!=='done') && !document.hidden && !pending) send('state');
  };
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{if(e.persisted) resume()});
  if(valid(code)) send('inspect');
  else setup(code?'Zadej šestimístný kód hry.':'');
}
