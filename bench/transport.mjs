// WSL-local benchmark. Uses a temporary profile, synthetic strings and the
// same loopback server with a 15 ms delay for both implementations.
import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'
import {lab,host,button,fixture} from '../tests/lab.mjs'
import {children} from '../tests/pipe.mjs'

const l=await lab()
const worker=children(l)
const one=await host(l,{id:'single'})
const held=await host(l,{id:'held',processApi:worker.api})
const results={single:{input:[],output:[],sockets:0},held:{input:[],output:[],sockets:0}}
function describe(samples) {
  const a=[...samples].sort((a,b)=>a-b)
  const median=(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2
  const round=n=>Math.round(n*10)/10
  return {n:a.length,median:round(median),p95:round(a[Math.ceil(.95*a.length)-1]),first:round(samples[0])}
}
async function timeTurn(h,stats,index) {
  const sockets=l.sockets(), count=l.calls.length
  const before=performance.now()
  const reply=await h.send(button)
  stats.input.push(performance.now()-before)
  assert.equal(reply.text,fixture(button))
  const row='r'+index
  const answer='Please wait.'
  await h.append(row,answer)
  const draws=h.draws()
  const start=performance.now()
  await h.render(row,answer)
  while (h.draws()===draws && performance.now()-start<5000) await pause(1)
  const visible=(await h.render(row,answer)).text
  stats.output.push(performance.now()-start)
  assert.equal(visible,fixture(answer))
  assert.equal(l.calls.length-count,2)
  stats.sockets+=l.sockets()-sockets
}
try {
  for (let i=0;i<24;i++) {
    if (i%2===0) await timeTurn(one,results.single,i)
    await timeTurn(held,results.held,i)
    if (i%2===1) await timeTurn(one,results.single,i)
  }
  assert.equal(l.calls.length,96)
  assert.equal(worker.stats.opens,1)
  for(const [mode,data] of Object.entries(results)) {
    console.log(JSON.stringify({mode,inputMs:describe(data.input),displayMs:describe(data.output),
      httpConnections:data.sockets,workerStarts:mode==='single'?one.events.length:worker.stats.opens}))
  }
  // Start a fresh session on each trial. The 250 ms editing pause is outside
  // the Enter-to-submit interval, and must not start a translation.
  const cold=[],ready=[]
  for (let n=0;n<12;n++) {
    for (const warm of n%2?[false,true]:[true,false]) {
      const h=await host(l,{id:'startup-'+n+'-'+warm,processApi:worker.api})
      const before=worker.stats.requests,calls=l.calls.length
      if (warm) await h.edit(button)
      await pause(250)
      assert.equal(worker.stats.requests,before)
      assert.equal(l.calls.length,calls)
      const start=performance.now()
      assert.equal((await h.send(button)).text,fixture(button))
      ;(warm?ready:cold).push(performance.now()-start)
      assert.equal(l.calls.length,calls+1)
      await h.fire('session.end',{})
    }
  }
  console.log(JSON.stringify({mode:'startup',coldMs:describe(cold),preparedMs:describe(ready),
    typingPauseMs:250,preEnterRequests:0}))
} finally {
  await held.fire('session.end',{})
  await worker.closeAll()
  await l.close()
}
