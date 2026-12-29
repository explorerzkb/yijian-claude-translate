import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {setTimeout as pause} from 'node:timers/promises'
import {lab,host,animation,button,response} from './lab.mjs'
import {children} from './pipe.mjs'

const l=await lab()
const pipe=children(l)
const elapsed=t=>Math.round(performance.now()-t)
async function shown(h) {
  const start=performance.now()
  while (elapsed(start)<5000) {
    const {text}=await h.render('a',response)
    if (text.startsWith('我会保留')) return text
    await pause(5)
  }
  throw Error('超时，未看到完整译文')
}
try {
  const h=await host(l,{processApi:pipe.api})
  console.log('模拟宿主 · 本地固定译文 · 不启动 CC，不访问外部 API')
  for (const word of ['Mulling','Clauding','Cogitating']) {
    const {props}=await h.fire('ui.render',{component:'Spinner',surface:'terminal',viewport:{columns:88},
      props:{word,message:null,suffix:'…',mode:'thinking'}})
    console.log('  '+props.word+props.suffix)
  }
  console.log('\n/zh words\n'+(await h.command('words')).text)
  assert.equal(pipe.stats.opens,0)
  for (const [i,text] of [animation,button].entries()) {
    await h.edit(text)
    const start=performance.now()
    const result=await h.send(text,i?{turnId:'active'}:{})
    if (result.drop) throw Error(result.drop)
    console.log('\n模拟提交耗时',elapsed(start),'ms')
    await h.append('u'+i,result.text,'user')
    console.log('  自己看到 ➜',(await h.render('u'+i,result.text,'UserMessage')).text)
    console.log('  宿主收到 ➜',result.text)
  }
  await h.append('a',response)
  const start=performance.now()
  const rendered=await shown(h)
  console.log('\n首次完整显示',elapsed(start),'ms\n'+rendered)
  const count=l.calls.length
  await h.command('both')
  const parallel=await shown(h)
  console.log('\n/zh both · 同一段代码只出现一次\n'+parallel)
  assert.equal(parallel.split('const title').length,2)
  assert.equal(l.calls.length,count)
  await h.command('zh')
  console.log('\n失败场景 ➜',(await h.send('故障注入')).drop)
  assert.equal(h.sent.length,2)
  console.log('当前会话启动的本地翻译进程数',pipe.stats.opens)
  await h.fire('session.end',{})
  const before=l.calls.length
  const other=await host(l,{processApi:pipe.api})
  const restore=performance.now()
  assert.equal(await shown(other),rendered)
  assert.equal(l.calls.length,before)
  console.log('重开后恢复同一条译文',elapsed(restore),'ms，翻译请求增加',l.calls.length-before)
  await other.fire('session.end',{})
} finally {await pipe.closeAll();await l.close()}
