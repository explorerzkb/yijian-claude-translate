import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {lab,host} from './lab.mjs'
import {plan} from '../mod/core/document.mjs'

let source
before(async()=>{source=await lab()})
after(()=>source.close())
const answer='Please wait.'
const corrected='请等一下。'
async function setup() {
  let finish,opened
  const ui={
    open(opts){opened=opts;return new Promise(resolve=>{finish=kind=>resolve({isPlaced:true,origin:{kind}})})},
    close(opts){assert.deepEqual(opts,{id:'cct-correction'});finish('plugin')},
    resolve(){return {Box:p=>p,Text:p=>p,Input:p=>p}}
  }
  const h=await host(source,{ui})
  const show=async()=> (await h.render('a',answer)).text
  await h.append('a',answer)
  await show()
  await source.idle()
  const begin=async()=>{
    const done=h.command('fix')
    await tick()
    assert.equal(opened.wait,true)
    const pane=await h.fire('ui.render',{requestId:opened.id,component:'Pane',surface:'terminal'})
    assert.equal(pane.children[1].overflowY,'scroll')
    assert.equal(pane.children[1].children[0].children[0],answer)
    return {input:pane.children[2],done,escape:()=>finish('person')}
  }
  return {h,begin,show}
}

test('短答订正只改当前行显示，双语和原始视图保留原始证据，清空可还原',async()=>{
  const {h,begin,show}=await setup()
  const before=h.events.length
  const {done,input}=await begin()
  assert.equal(input.value,'请稍候。')
  input.onInput(corrected)
  await input.onSubmit(corrected)
  const ack=await done
  assert.equal(ack.isTextDisplayOnly,true)
  assert.ok(!JSON.stringify(ack).includes(corrected))
  assert.equal(await show(),'〔本地订正〕'+corrected)
  await h.command('both')
  assert.equal(await show(),'〔本地订正〕'+corrected+'\n\n'+answer)
  await h.command('en')
  assert.equal(await show(),answer)
  await h.command('zh')
  const clear=await begin()
  assert.equal(clear.input.value,corrected)
  await clear.input.onSubmit('')
  assert.equal((await clear.done).text,undefined)
  assert.match(h.toasts.at(-1),/恢复/)
  assert.equal(await show(),'请稍候。')
  assert.equal(h.events.length,before)
  assert.equal(h.sent.length,0)
  const fresh=await host(source)
  await fresh.render('a',answer)
  await source.idle()
  assert.equal((await fresh.render('a',answer)).text,'请稍候。')
})
test('取消、换行、恶意链接、出现新回复、会话切换不能写入旧行',async()=>{
  const {h,begin,show}=await setup()
  const first=await begin()
  for(const t of ['\x1b[2J','请看\n换行','[注](file:///test)','https://example.test','甲'.repeat(701)])
    await first.input.onSubmit(t)
  first.input.onInput(corrected)
  first.escape()
  await first.done
  assert.equal(await show(),'请稍候。')
  const next=await begin()
  await h.append('b',answer)
  await next.input.onSubmit(corrected)
  assert.equal((await next.done).text,undefined)
  assert.equal(await show(),'请稍候。')
  assert.equal(h.sent.length,0)
  assert.equal(h.events.length,1)
  await h.fire('session.end',{})
  await first.input.onSubmit(corrected)
  assert.equal(h.sent.length,0)
})
test('代码、路径、数值、引用、结构和长答均不得被纯文字订正入口覆盖',()=>{
  assert.equal(plan(answer,'zh').editable,true)
  for(const text of ['Check ./test.txt.','Check 12 items.','Check "Menu".','> Check this.',
    'Check this.\n\nThen quit.','Check **all** of it.','Check the results. '.repeat(41)])
    assert.ok(!plan(text,'zh').editable,text)
})
