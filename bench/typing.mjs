// No client or remote service. Time real hooks and subprocess against one
// fixed network delay. Do not interpret wall times as an online prediction.
import {strict as assert} from 'node:assert'
import {setTimeout as wait} from 'node:timers/promises'
import {readFileSync} from 'node:fs'
import {host,lab,animation,button,fixture} from '../tests/lab.mjs'
import {children} from '../tests/pipe.mjs'
import {terminalSeries} from './report.mjs'

const simulated=970
const l=await lab({delayMs:simulated})
const pool=children(l)
const report={simulatedMs:simulated,editUs:{},submitMs:[]}
function stats(raw) {
  const values=raw.slice().sort((a,b)=>a-b)
  return {n:raw.length,median:Math.round((values[(raw.length-1)>>1]+values[raw.length>>1])/2),
    p95:Math.round(values[Math.ceil(values.length*.95)-1])}
}
async function trial({kind,preview,rest,change}) {
  const h=await host(l,{id:'trial-'+report.submitMs.length,processApi:pool.api})
  try {
    if(preview)await h.command('preview')
    const baseline=l.calls.length
    if(kind==='paste')await h.edit(animation)
    else{
      let text=''
      for (const inputText of button) {
        await h.fire('prompt.edit',{origin:{kind:'composer'},text,start:text.length,end:text.length,inputText})
        text+=inputText
        await wait(8)
      }
    }
    if(change) {
      for(let i=0;i<100&&l.calls.length===baseline;i++)await wait(15)
      assert.equal(l.calls.length,baseline+1)
      await h.edit(button,animation)
    }
    await wait(rest)
    const before=l.calls.length-baseline
    const original=change||kind==='type'?button:animation
    const start=performance.now()
    const reply=await h.send(original)
    const took=performance.now()-start
    assert.equal(h.sent.length,1)
    if(original===button)assert.equal(reply.text,fixture(button))
    else assert.match(reply.text,/Make that animation.*colors unchanged\./)
    if(!preview) assert.equal(before,0)
    const calls=l.calls.length-baseline
    assert.equal(calls,change?2:1)
    report.submitMs.push({kind,preview,rest,change:!!change,requestsBeforeEnter:before,calls,delivered:h.sent.length,afterEnter:Math.round(took)})
  } finally {await h.fire('session.end',{})}
}
try {
  const h=await host(l,{id:'edits',processApi:pool.api})
  const measure=async (kind,n,make)=>{
    const times=[]
    for(let i=0;i<n;i++){
      const e=make(i)
      const t=performance.now()
      const box=await h.fire('prompt.edit',{...e,origin:{kind:'composer'}})
      times.push((performance.now()-t)*1000)
      assert.equal(box.text,e.text.slice(0,e.start)+e.inputText+e.text.slice(e.end))
    }
    report.editUs[kind]=stats(times)
  }
  await measure('type',2000,i=>({text:animation.slice(0,i%animation.length),inputText:'改',start:i%animation.length,end:i%animation.length}))
  await measure('paste',500,()=>({text:'',inputText:animation.repeat(4),start:0,end:0}))
  await measure('long',100,()=>({text:'',inputText:animation.repeat(150),start:0,end:0}))
  await wait(400)
  report.draftRequests=l.calls.length
  assert.equal(l.calls.length,0)
  assert.equal(pool.stats.requests,0)
  assert.equal(pool.stats.opens,1)
  await h.fire('session.end',{})
  for(const [kind,preview,rest,change] of [
    ['paste',false,0],['paste',false,800],['paste',true,0],['paste',true,800],
    ['paste',true,1500],['type',true,800],['paste',true,80,true]
  ])await trial({kind,preview,rest,change})
  report.cageFive=terminalSeries(readFileSync(new URL('../docs/evidence/native-v04.txt',import.meta.url),'utf8'))
  console.log(JSON.stringify(report,null,2))
} finally {
  await pool.closeAll()
  await l.close()
}
