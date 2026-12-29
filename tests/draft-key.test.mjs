import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {host,lab,button,animation,fixture} from './lab.mjs'
import {clock} from './pipe.mjs'

let l
before(async()=>{l=await lab()})
after(()=>l.close())
const key={component:'Prompt',key:'f9'}
const tab={component:'Prompt',key:'tab'}
const band={surface:'terminal',component:'AbovePrompt',props:{hasSurvey:false,isCollapsed:false,isWorking:false,maxRows:6,bodyColumns:105}}
const render=(h,props={})=>h.fire('ui.render',{...band,props:{...band.props,...props}})
const ui={resolve:()=>({Box:p=>p,Text:p=>p})}
const english=fixture(button)
async function setup({text=button,worker=()=>({text:english}),version,reader}={}) {
  const box={text,reads:0,fills:[]}
  const timer=clock()
  const prompt={read:()=>{box.reads++;return reader?reader():{text:box.text}},
    fill:({text})=>{box.text=text;box.fills.push(text);return {isFilled:true}}}
  const h=await host(l,{ui,clock:timer,prompt,worker,version})
  async function f9(){const x=await h.fire('ui.key',key);timer.advance(1);await tick();return x}
  return {box,timer,h,f9}
}
test('写完才按 F9，按键事件不等翻译，中文不动，英文本身尚未派发',async()=>{
  const {box,h,timer}=await setup()
  assert.deepEqual(await h.fire('ui.key',key),{})
  assert.equal(box.reads,0)
  assert.equal(h.events.length,0)
  timer.advance(1);await tick()
  const page=await render(h)
  assert.equal(page.children[0].children[0],english)
  assert.match(page.children[1].children[0],/未提交/)
  assert.deepEqual(box.fills,[])
  assert.equal(box.text,button)
  assert.equal(h.sent.length,0)
  assert.equal((await h.send(button)).text,english)
  assert.equal(h.sent.length,1)
  assert.deepEqual(h.events.map(x=>x.op),['preview'])
  assert.deepEqual(await render(h),band)
  assert.equal((await h.send('Next.')).text,'Next.')
  await h.fire('session.end',{})
})
test('翻译未完提前按回车不会提交或再译一次，等它显示后再确认',async()=>{
  let respond
  const {h,f9}=await setup({worker:()=>new Promise(r=>{respond=r})})
  await f9()
  assert.match((await h.send(button)).drop,/未提交/)
  assert.equal(h.events.length,1)
  assert.equal(h.sent.length,0)
  respond({text:english});await tick()
  await render(h)
  await h.send(button,{turnId:'running',wait:true})
  assert.deepEqual(h.sent.map(x=>[x.text,x.turnId,x.wait]),[[english,'running',true]])
  assert.equal(h.events.length,1)
  await h.fire('session.end',{})
})
test('按 F9 后临时改口，历史、压缩、退出和迟到结果均不得覆盖或自动提交',async()=>{
  for(const event of ['edit','history','compaction','off','end','silent']){
    let reply
    const {h,box,f9}=await setup({worker:()=>new Promise(r=>{reply=r})})
    await f9()
    if(event==='edit') await h.edit(animation,button)
    if(event==='history') await h.fire('prompt.change',{origin:{kind:'history'},text:animation})
    if(event==='compaction') await h.fire('session.append',{door:'compaction',message:{name:'compact_boundary'}})
    if(event==='off') await h.command('off')
    if(event==='end') await h.fire('session.end',{})
    if(event==='silent') box.text=animation
    reply({text:english});await tick()
    assert.deepEqual(await render(h),band)
    assert.deepEqual(await h.fire('ui.key',tab),tab)
    assert.deepEqual(box.fills,[])
    assert.equal(h.sent.length,0)
    await h.fire('session.end',{})
  }
})
test('F9 不碰命令、多行、占位、英文本身和被绑定的按键，禁用时让行',async()=>{
  for(const text of ['/ask 中文','!echo 中文','中文\n中文','中文 [Image #1]','中文 [Pasted text #1]','English text']){
    const {h,f9}=await setup({text})
    await f9()
    assert.equal(h.events.length+h.sent.length,0)
    await h.fire('session.end',{})
  }
  const {h,box}=await setup()
  for(const prop of ['ctrl','shift','meta','action']){
    const ev={...key,[prop]:true}
    assert.deepEqual(await h.fire('ui.key',ev),ev)
  }
  await h.command('off')
  assert.deepEqual(await h.fire('ui.key',key),key)
  assert.equal(box.reads,0)
  const other=await setup({version:'99'})
  assert.deepEqual(await other.f9(),key)
  assert.equal(other.box.reads,0)
})
test('核对栏没显示、被折叠或被问卷占用时，第一次回车仅展示译文',async()=>{
  for(const props of [null,{hasSurvey:true},{isCollapsed:true},{maxRows:0}]){
    const {h,box,f9}=await setup()
    await f9()
    if(props)await render(h,props)
    assert.deepEqual(await h.fire('ui.key',tab),tab)
    assert.deepEqual(box.fills,[])
    assert.match((await h.send(button)).drop,/未提交/)
    assert.equal(h.sent.length,0)
    await h.fire('session.end',{})
  }
})
test('F9 后 Tab 编辑英文、再按 F9 主动退出或九十秒过期，都不在后台发送',async()=>{
  for(const choice of ['tab','cancel','expired']){
    const {h,box,f9,timer}=await setup()
    await f9();await render(h)
    if(choice==='tab'){
      await h.fire('ui.key',tab)
      assert.deepEqual(box.fills,[english])
      assert.deepEqual(h.sent,[])
      await h.send(english+' Wait.')
      assert.equal(h.sent[0].text,english+' Wait.')
    }else if(choice==='cancel'){
      await f9()
      assert.equal(box.text,button)
      assert.match(h.toasts.at(-1),/已退出核对/)
      assert.deepEqual(h.sent,[])
    }else{
      timer.advance(90001)
      assert.match((await h.send(button)).drop,/未提交/)
      assert.deepEqual(h.sent,[])
    }
    await h.fire('session.end',{})
  }
})
test('已完成的同稿预译可给 F9 和提交共用，空框旧用法仍可用',async()=>{
  const {h,timer,f9}=await setup()
  await h.command('preview')
  await h.edit(button)
  timer.advance(700);await tick()
  await f9();await render(h)
  await h.send(button)
  assert.deepEqual(h.events.map(x=>x.op),['preview'])
  assert.equal(h.sent.length,1)
  await h.fire('session.end',{})
  const empty=await setup({text:''})
  await empty.f9()
  assert.match(empty.h.toasts.at(-1),/下条只核对/)
  assert.match((await empty.h.send(button)).drop,/未提交/)
  await empty.h.fire('session.end',{})
})

test('F7 原样提交混排，不启动预译，回复仍译中文。F8 恢复上次双语',async()=>{
  const {h,timer}=await setup({worker:req=>({text:req.to==='zh'?'中文回复':english})})
  const press=key=>h.fire('ui.key',{component:'Prompt',key})
  await h.command('preview')
  await h.edit(button)
  await press('f7')
  await h.edit(button)
  timer.advance(4000)
  await tick()
  await h.send('Keep 中文')
  assert.equal(h.sent[0].text,'Keep 中文')
  assert.equal(h.sent[0].context,undefined)
  assert.equal(h.events.length,0)
  const answer='Keep the button size.'
  await h.append('reply',answer)
  await h.render('reply',answer)
  await tick()
  assert.equal((await h.render('reply',answer)).text,'中文回复')
  await h.command('both')
  await press('f8')
  assert.equal((await h.render('reply',answer)).text,answer)
  assert.match((await h.command('output')).text,/输入原样.*回复双语/)
  assert.match((await h.command('input')).text,/输入自动.*回复双语/)
  await h.send(button)
  assert.equal(h.sent[1].text,english)
})

test('已有绑定让行，核对中不能误切到原样发送',async()=>{
  const {h,f9}=await setup()
  for(const key of ['f7','f8']) {
    const event={component:'Prompt',key,action:'custom'}
    assert.equal(await h.fire('ui.key',event),event)
  }
  await f9()
  assert.match((await h.command('input')).text,/未切换/)
  await render(h)
  await h.send(button)
  assert.equal(h.sent[0].text,english)
})

test('Alt+Z/X/C 与 F 键共用状态，普通字母、已有绑定和其他修饰键放行',async()=>{
  const {h,box,timer}=await setup()
  const alt=key=>h.fire('ui.key',{component:'Prompt',key,meta:true})
  for (const key of ['z','x','c']) {
    for (const mods of [{},{meta:true,ctrl:true},{meta:true,shift:true},{meta:true,action:'custom'}]) {
      const e={component:'Prompt',key,...mods}
      assert.equal(await h.fire('ui.key',e),e)
    }
  }
  assert.equal(h.events.length+box.reads,0)
  await alt('z')
  assert.match(h.toasts.at(-1),/输入原样.*回复中文/)
  await alt('x')
  assert.match(h.toasts.at(-1),/输入原样.*回复原文/)
  await h.fire('ui.key',{component:'Prompt',key:'f7'})
  await alt('c')
  timer.advance(1);await tick()
  assert.equal((await render(h)).children[0].children[0],english)
  assert.equal(box.text,button)
  assert.equal(h.sent.length,0)
  await h.fire('ui.key',key)
  assert.match(h.toasts.at(-1),/退出核对/)
})
