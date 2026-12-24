// Run against a fresh local preview only. Each player has a separate cookie jar.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const root='http://127.0.0.1:8789/'
const browser=await chromium.launch()
const errors=[]
const watch=p=>p.on('pageerror',e=>errors.push(e.message))
async function phone(width){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,reducedMotion:'reduce'})
  const p=await context.newPage()
  watch(p)
  await p.goto(root)
  await p.locator('#solo').waitFor()
  await fits(p)
  return p
}
async function fits(p){
  await p.evaluate(()=>document.fonts.ready)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url())
}
async function choose(p,i){
  await p.locator('#roomPlaying .match').filter({hasText:'Otázka '+i+' / 10'}).waitFor()
  await fits(p)
  await p.waitForTimeout(500)
  await p.locator('button[data-answer="0"]').tap()
}
try{
  const host=await phone(390),guest=await phone(320)
  await host.locator('#solo').tap()
  for(let i=1;i<=10;i++)await choose(host,i)
  await host.locator('#again').waitFor()
  assert.equal(await host.locator('.review').count(),10)
  const download=host.waitForEvent('download')
  await host.locator('#shareCard').tap()
  assert.equal((await download).suggestedFilename(),'pub-quiz-cz.png')
  await host.goto(root)
  await host.locator('#createRoom').tap()
  await host.locator('#yourName').fill('Řehoř')
  await host.locator('#introduce button').tap()
  await host.locator('#roomLobby').waitFor()
  const link=await host.locator('#qr').getAttribute('data-link')
  assert.match(link,/\?room=\d{6}$/)
  const tv=await host.context().newPage()
  watch(tv)
  await tv.setViewportSize({width:1280,height:720})
  await tv.goto(new URL(await host.locator('#slide').getAttribute('href'),root).href)
  await tv.locator('#lobby').waitFor()
  await fits(tv)
  await guest.goto(link)
  await guest.locator('#yourName').fill('Šárka')
  await guest.locator('#introduce button').tap()
  await host.locator('#roomPlayers').filter({hasText:'Šárka'}).waitFor()
  await host.locator('#startRoom').tap()
  await guest.locator('#roomPlaying').waitFor()
  await guest.reload()
  for(let i=1;i<=10;i++){
    await Promise.all([choose(host,i),choose(guest,i)])
    await host.locator('#roomReveal .right').waitFor()
    assert.equal(await host.locator('.voter').count(),2)
    await fits(guest)
  }
  await host.locator('#rematch').waitFor()
  await guest.locator('#roomFinal').waitFor()
  await tv.locator('#final').waitFor()
  await host.locator('#rematch').tap()
  await guest.locator('#ready').tap()
  await host.locator('#startRoom').tap()
  await guest.locator('#roomPlaying').waitFor()
  assert.deepEqual(errors,[])
  console.log('Czech phone, TV, QR link, solo, download, party, refresh and rematch passed')
}finally{await browser.close()}
