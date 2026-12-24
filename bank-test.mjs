import assert from 'node:assert/strict'
import base from './questions.json' with {type:'json'}
import extra from './trivia.json' with {type:'json'}
import {draw} from './worker.js'
import {readFileSync} from 'node:fs'
const bank=base.concat(extra)
const byId=new Map(bank.map(q=>[q[9],q]))
assert.equal(byId.size,bank.length)
assert.equal(new Set(bank.map(q=>q[1].trim().toLowerCase())).size,bank.length)
for(const q of bank){
  assert.equal(new Set(q[2]).size,4)
  assert.equal(q[2].length,4)
  assert.ok(q[3]&&q[4]&&new URL(q[5]).protocol==='https:'&&q[8]&&Number.isInteger(q[9]))
}
let recent=[],unique=new Set()
for(let n=0;n<2000;n++){
  const deck=draw(recent)
  assert.deepEqual(deck.map(q=>byId.get(q.index)[6]),[1,1,1,1,1,2,2,2,4,2])
  assert.equal(new Set(deck.map(q=>byId.get(q.index)[8])).size,10)
  for(const q of deck){
    assert(!recent.includes(q.index))
    assert.equal(q.options[q.correct],byId.get(q.index)[2][0])
    unique.add(q.index)
  }
  recent=recent.concat(deck.map(q=>q.index)).slice(-60)
}
console.log('2000 rounds passed, unique questions:',unique.size)
const Pub=new Function(readFileSync('public/brand.js','utf8')+';return Pub')()
assert.deepEqual([1,2,5].map(Pub.points),['1 bod','2 body','5 bodů'])
