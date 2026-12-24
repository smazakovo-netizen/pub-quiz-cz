import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import worker from './worker.js'

export function local(filename=':memory:'){
  const sqlite=new DatabaseSync(filename)
  sqlite.exec(readFileSync('migrations/0001_rooms.sql','utf8'))
  const DB={
    prepare(query){
      const stmt=sqlite.prepare(query)
      return { bind(...args){return {
        first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})
      }}}
    },
    batch(items){
      sqlite.exec('BEGIN')
      try{items.forEach(s=>s.run());sqlite.exec('COMMIT')}
      catch(err){sqlite.exec('ROLLBACK');throw err}
    }
  }
  const types={'.webp':'image/webp','.woff':'font/woff','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'}
  const ASSETS={fetch(req){
    const path=new URL(req.url).pathname
    const name=path==='/'?'index.html':path.slice(1)
    if(/^[a-zA-Z0-9_.-]+$/.test(name)&&types[extname(name)])try{
      return new Response(readFileSync(new URL('./public/'+name,import.meta.url)),
        {headers:{'Content-Type':types[extname(name)]+'; charset=utf-8','Referrer-Policy':'no-referrer'}})
    }catch{}
    return new Response('',{status:404})
  }}
  return {DB,ASSETS,sqlite}
}
if(import.meta.main){
  const env=local(process.env.PUB_CZ_DB||':memory:')
  const clean=()=>worker.scheduled({scheduledTime:Date.now()},env)
  clean()
  setInterval(clean,86400000).unref()
  createServer(async (req,res)=>{
    try {
      const chunks=[]
      let size=0
      for await(const chunk of req){
        if((size+=chunk.length)>2048){res.writeHead(413).end();return}
        chunks.push(chunk)
      }
      const request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,
        body:chunks.length?Buffer.concat(chunks):undefined})
      const result=await worker.fetch(request,env)
      res.writeHead(result.status,Object.fromEntries(result.headers))
      res.end(Buffer.from(await result.arrayBuffer()))
    } catch {res.writeHead(400).end()}
  }).listen(Number(process.env.PORT||8789),'127.0.0.1',()=>console.log('http://127.0.0.1:'+(process.env.PORT||8789)))
}
