// A minimal implementation of the documented Mods child API. It can ONLY
// start our temporary Node worker. No shell or CC executable is accepted.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import path from 'node:path'
import assert from 'node:assert/strict'
export function children(l, {fragment=0}={}) {
  const all=new Set()
  const stats={opens:0,requests:0,cancels:0,closes:0,exited:0}
  const api={
    async open({argv,cwd}){
      assert.deepEqual(argv,['/usr/bin/env','-i','LANG=C.UTF-8',process.execPath,path.join(l.plugin,'core/worker.mjs'),'--session'])
      assert.equal(cwd,l.plugin)
      const child=spawn(argv[0],argv.slice(1),{cwd,env:{NODE_OPTIONS:'--invalid-host-option'}})
      stats.opens++
      const queue=[],waiting=[]
      const push=piece=>waiting.length?waiting.shift()(piece):queue.push(piece)
      const token={child,queue,waiting,closed:once(child,'close')}
      all.add(token)
      child.stdin.on('error',()=>{})
      for (const stream of ['stdout','stderr']) {
        child[stream].setEncoding('utf8')
        child[stream].on('data',text=>{
          if (!fragment) return push({stream,text})
          for(let i=0;i<text.length;i+=fragment) push({stream,text:text.slice(i,i+fragment)})
        })
      }
      child.once('close',(code,signal)=>{
        stats.exited++
        all.delete(token)
        push({exit:{code,signal}})
      })
      return {token}
    },
    async send({token,text}){
      if (!all.has(token)) throw Error('closed')
      const message=JSON.parse(text)
      if (message.cancel) stats.cancels++
      else stats.requests++
      await new Promise((resolve,reject)=>token.child.stdin.write(text,err=>err?reject(err):resolve()))
    },
    async read({token}) {
      return token.queue.length?token.queue.shift():new Promise(resolve=>token.waiting.push(resolve))
    },
    async close({token}){
      stats.closes++
      if (all.has(token)) token.child.kill()
      await token.closed
    },
    run(){throw Error('unexpected replay')}
  }
  async function closeAll() {await Promise.all([...all].map(token=>api.close({token})))}
  return {api,stats,all,closeAll}
}

export function clock() {
  let now=0
  const timers=new Map()
  return {
    after(ms,fn){const token={cancel:()=>timers.delete(token)};timers.set(token,{at:now+ms,fn});return token},
    advance(ms){
      now+=ms
      for(const [key,timer] of timers) if(timer.at<=now) {
        timers.delete(key)
        timer.fn()
      }
    },
    count(){return timers.size}
  }
}
