import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'
import {lab,host} from './lab.mjs'
import {children,clock} from './pipe.mjs'

// Virtual time only advances the host's timers. Node processes, HTTP, local
// storage and the staged plugin are real. This is NOT an hour of client use.
async function eventually(condition) {
  for(let i=0;i<400;i++) {
    if (await condition()) return
    await pause(10)
  }
  assert.fail('fixture did not settle')
}

test('模拟时钟一小时 · 十二轮口述补充、空闲退出、排队回显、原文核对和重开',async t=>{
  const l=await lab(),pipe=children(l,{fragment:7}),timers=clock()
  t.after(async()=>{await pipe.closeAll();await l.close()})
  const start=()=>host(l,{id:'long-session',processApi:pipe.api,clock:timers})
  const h=await start()
  const records=[]
  let simulated=0
  const advance=ms=>{simulated+=ms;timers.advance(ms)}
  for(let i=1;i<=12;i++){
    const n=String(i).padStart(2,'0')
    const partial='先核对第 '+n+' 项，'
    const source=partial+'别修改。'
    const english='Check item '+n+' first, without making changes.'
    const original='I checked item '+n+'.'
    const translated='已核对第 '+n+' 项。'
    const user='u-'+n,assistant='a-'+n
    const previous=l.calls.length
    await h.edit(partial)
    assert.equal(pipe.stats.opens,2*i-1)
    const gap=[42000,75000,122000,210000][i%4]
    advance(gap)
    await eventually(()=>pipe.all.size===0)
    await h.fire('prompt.edit',{origin:{kind:'composer'},text:partial,start:partial.length,
      end:partial.length,inputText:'别修改。'})
    assert.equal(pipe.stats.opens,2*i)
    assert.equal(l.calls.length,previous)
    assert.equal((await h.send(source,{turnId:'work',wait:i%2===0})).text,english)
    assert.equal(h.sent.length,i)
    await h.fire('session.append',{uuid:user,door:'delivery',origin:{kind:'composer'},
      message:{type:'attachment',name:'queued_command',content:[{type:'text',text:'Queued:\n'+english+'\n\n'}]}})
    assert.equal((await h.render(user,english,'UserMessage')).text,source)
    assert.equal((await h.render(user,english,'UserMessage',{isExpanded:true})).text,english)
    await h.append(assistant,original)
    await eventually(async()=>(await h.render(assistant,original)).text===translated)
    assert.equal(l.calls.length,previous+2)
    records.push({user,assistant,source,english,original,translated})
    await h.command('both')
    for(const r of records){
      assert.equal((await h.render(r.assistant,r.original)).text,r.translated+'\n\n'+r.original)
      assert.equal((await h.render(r.user,r.english,'UserMessage')).text,r.source+'\n\n'+r.english)
    }
    await h.command('zh')
    advance(300000-gap)
    await eventually(()=>pipe.all.size===0)
    assert.equal(timers.count(),0)
  }
  assert.equal(simulated,3600000)
  assert.equal(l.calls.length,24)
  assert.equal(pipe.stats.exited,24)
  assert.deepEqual(h.sent.map(x=>x.text),records.map(r=>r.english))
  await h.fire('session.end',{})
  const resume=await start()
  for(const r of [...records].reverse()){
    await eventually(async()=>(await resume.render(r.assistant,r.original)).text===r.translated)
    await eventually(async()=>(await resume.render(r.user,r.english,'UserMessage')).text===r.source)
  }
  assert.equal(l.calls.length,24)
  assert.equal(resume.sent.length,0)
  assert.equal(pipe.stats.opens,25)
  await resume.fire('session.end',{})
  await eventually(()=>pipe.all.size===0)
  assert.equal(timers.count(),0)
})
