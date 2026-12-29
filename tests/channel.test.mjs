import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {channel} from '../mod/hooks/channel.mjs'
import {lab,host,animation,button,completion} from './lab.mjs'
import {children,clock} from './pipe.mjs'

let l
before(async()=>{l=await lab()})
after(async()=>{await l.close()})
const req={op:'send',text:button,to:'en'}
function link(api,timers=clock(),session='lab') {
  return channel({process:api,plugin:{root:l.plugin},clock:timers},process.execPath,session)
}
async function until(condition) {
  for(let i=0;i<200;i++) {if (condition()) return;await pause(10)}
  assert.fail('expected event did not arrive')
}
function fake() {
  const frames=[],waiting=[],tokens=[]
  let replay=0,close=0
  const api={
    async open(){const token={};tokens.push(token);return {token}},
    async send({text}){frames.push(JSON.parse(text))},
    async read({token}){return new Promise(resolve=>waiting.push({token,resolve}))},
    async close({token}){close++;waiting.find(w=>w.token===token)?.resolve({exit:{code:1}})},
    async run(){replay++;throw Error('one-shot fallback was called')}
  }
  async function push(piece) {
    await until(()=>waiting.length)
    waiting.shift().resolve(typeof piece==='string'?{stream:'stdout',text:piece}:piece)
  }
  return {api,push,frames,tokens,replays:()=>replay,closed:()=>close}
}
const line=(id,text)=>JSON.stringify({v:1,id,reply:{text}})+'\n'

test('保持同一子进程 · 真实翻译、插件提交、显示、取消和会话关闭',async t=>{
  const pipe=children(l,{fragment:1}),timers=clock()
  t.after(()=>pipe.closeAll())
  const h=await host(l,{processApi:pipe.api,clock:timers})
  assert.equal(pipe.stats.opens,0)
  assert.equal((await h.send('English')).text,'English')
  assert.equal(pipe.stats.opens,0)
  const a=await h.send(animation)
  assert.match(a.text,/interaction logic/)
  await h.append('user',a.text,'user')
  assert.equal((await h.render('user',a.text,'UserMessage')).text,animation)
  await h.append('m','Please wait.')
  assert.equal((await h.render('m','Please wait.')).text,'…')
  await until(()=>h.draws()>=3)
  assert.equal((await h.render('m','Please wait.')).text,'请稍候。')
  assert.match((await h.send(button)).text,/original size/)
  assert.equal(pipe.stats.opens,1)
  await h.fire('session.end',{reason:'clear'})
  await until(()=>pipe.stats.exited===1)
  assert.equal(timers.count(),0)
  assert.equal(pipe.all.size,0)
})
test('按请求序号收件，处理分帧、合帧、倒序和诊断输出',async()=>{
  const stub=fake(),bus=link(stub.api)
  const first=bus.request(req),second=bus.request(req),third=bus.request(req)
  await until(()=>stub.frames.length===3)
  await stub.push({stream:'stderr',text:'diagnostic, never a reply'})
  const frame=line(2,'乙')
  await stub.push(frame.slice(0,10))
  await stub.push(frame.slice(10)+line(3,'丙')+line(1,'甲'))
  assert.deepEqual((await Promise.all([first,second,third])).map(x=>x.text),['甲','乙','丙'])
  bus.close()
  assert.equal(stub.replays(),0)
  assert.equal(stub.tokens.length,1)
})
test('同一读取中的畸形帧、错号、重复号、未知版本与过长半帧均不会放行',async()=>{
  for (const invalid of ['broken\n',line(999,'x'),line(1,'x')+line(1,'y'),line(1,'x').replace('"v":1','"v":2'),' '.repeat(4*1024*1024+1)]) {
    const stub=fake(),bus=link(stub.api)
    const answer=bus.request(req)
    await until(()=>stub.frames.length)
    await stub.push(invalid)
    assert.deepEqual(await answer,{error:'structure'})
    assert.equal(stub.closed(),1)
    assert.equal(stub.replays(),0)
  }
})
test('启动被拒绝或写入失败，禁止换通路重试',async()=>{
  for(const key of ['open','send','read']) {
    const stub=fake()
    stub.api[key]=async()=>{throw Error('host blocked')}
    const bus=link(stub.api)
    assert.deepEqual(await bus.request(req),{error:'network'})
    assert.equal(stub.replays(),0)
    bus.close()
  }
})
test('计时器覆盖启动和读取，迟到的进程自行关闭，空闲后新开',async()=>{
  const stub=fake(),timers=clock(),bus=link(stub.api,timers)
  const original=stub.api.open
  let resume
  stub.api.open=()=>new Promise(resolve=>{resume=()=>resolve({token:{}})})
  const stalled=bus.request(req)
  timers.advance(22000)
  assert.equal((await stalled).error,'timeout')
  resume()
  await until(()=>stub.closed()===1)
  assert.equal(stub.frames.length,0)
  stub.api.open=original
  const one=bus.request(req)
  await until(()=>stub.frames.length)
  await stub.push(line(1,'first'))
  assert.equal((await one).text,'first')
  timers.advance(30000)
  assert.equal(stub.closed(),2)
  const two=bus.request(req)
  await until(()=>stub.frames.length===2)
  timers.advance(22000)
  assert.equal((await two).error,'timeout')
  assert.equal(stub.closed(),3)
  assert.equal(stub.replays(),0)
  assert.equal(timers.count(),0)
})
test('进程意外退出 · 当前提交拦截，下一次由用户回车恢复',async t=>{
  const pipe=children(l),timers=clock()
  t.after(()=>pipe.closeAll())
  const h=await host(l,{processApi:pipe.api,clock:timers})
  const pending=h.send(button)
  const [token]=pipe.all
  assert.ok(token)
  token.child.kill('SIGKILL')
  assert.match((await pending).drop,/未提交/)
  assert.equal(h.sent.length,0)
  assert.equal(pipe.stats.opens,1)
  assert.match((await h.send(button)).text,/original size/)
  assert.equal(pipe.stats.opens,2)
  assert.equal(h.sent.length,1)
  await h.command('off')
  await until(()=>pipe.all.size===0)
})
test('会话隔离 · 独立子进程，关闭一条通路不影响另一条',async t=>{
  const pipe=children(l)
  const a=link(pipe.api,clock(),'aa'),b=link(pipe.api,clock(),'bb')
  t.after(()=>pipe.closeAll())
  const result=await Promise.all([a.request(req),b.request({...req,text:animation})])
  assert.match(result[0].text,/original size/)
  assert.match(result[1].text,/interaction logic/)
  assert.equal(pipe.all.size,2)
  a.close()
  await until(()=>pipe.all.size===1)
  assert.equal((await a.request(req)).error,'cancel')
  assert.match((await b.request(req)).text,/original size/)
  b.close()
})
test('取消只中止相应 HTTP 流，传输中的预译不会进入下次提交',async t=>{
  const pipe=children(l),timers=clock()
  const server=createServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  let starts=0,cuts=0
  server.on('request',async(req,res)=>{
    const i=++starts
    for await (const chunk of req) void chunk
    if (i===1 || i===3) {res.on('close',()=>cuts++);return}
    res.end(JSON.stringify(completion([{id:0,text:'A complete translation.'}])))
  })
  l.configure({endpoint:'http://127.0.0.1:'+server.address().port+'/v1/chat/completions'})
  t.after(async()=>{l.configure();await pipe.closeAll();server.closeAllConnections();server.close()})
  const h=await host(l,{processApi:pipe.api,clock:timers})
  await h.command('preview')
  await h.edit(button)
  timers.advance(650)
  await until(()=>starts===1)
  await h.edit('新的要求。')
  await until(()=>cuts===1)
  assert.equal((await h.send('新的要求。')).text,'A complete translation.')
  const control=new AbortController()
  const pending=h.send('过期的要求。',{},control.signal)
  await until(()=>starts===3)
  control.abort()
  assert.match((await pending).drop,/取消/)
  await until(()=>cuts===2)
  assert.equal(h.sent.length,1)
  assert.equal(pipe.stats.cancels,2)
  assert.equal(pipe.stats.opens,1)
  await h.fire('session.end',{})
})

test('只预热本地程序，不传草稿。空闲退出，下一条按需重开',async t=>{
  const pipe=children(l),timers=clock(),base=l.calls.length
  t.after(()=>pipe.closeAll())
  const h=await host(l,{processApi:pipe.api,clock:timers})
  for(const text of ['/zh 切换','!echo 测试','Just English','[Image #1] 说明']) await h.edit(text)
  await h.fire('prompt.change',{text:button,origin:{kind:'history'}})
  assert.equal(pipe.stats.opens,0)
  await h.edit(button)
  await h.edit(animation,button)
  assert.equal(pipe.stats.opens,1)
  assert.equal(pipe.stats.requests,0)
  timers.advance(30000)
  await until(()=>pipe.stats.exited===1)
  assert.equal(l.calls.length,base)
  await h.fire('prompt.edit',{origin:{kind:'composer'},text:animation,start:1,end:1,inputText:''})
  assert.equal(pipe.stats.opens,1)
  await h.edit(button,animation)
  assert.equal(pipe.stats.opens,2)
  assert.equal(pipe.stats.requests,0)
  assert.equal(l.calls.length,base)
  assert.equal((await h.send(button)).text,'Wait, the button can stay at its original size.')
  assert.equal(pipe.stats.opens,2)
  assert.equal(l.calls.length,base+1)
  await h.command('off')
  await h.edit(animation)
  await until(()=>pipe.all.size===0)
  assert.equal(pipe.stats.opens,2)
})
test('预热失败不会在每个按键重试，下一次明确提交才允许重新打开',async()=>{
  const stub=fake(),timers=clock()
  let tries=0
  const open=stub.api.open
  stub.api.open=async args=>{
    if (++tries===1) throw Error('blocked')
    return open(args)
  }
  const h=await host(l,{processApi:stub.api,clock:timers})
  for(const word of [...button]) await h.edit(word)
  assert.equal(tries,1)
  assert.equal(stub.frames.length,0)
  assert.equal(timers.count(),0)
  const task=h.send(button)
  await until(()=>stub.frames.length)
  await stub.push(line(1,'Wait.'))
  assert.equal((await task).text,'Wait.')
  assert.equal(tries,2)
  await h.fire('session.end',{})
})
const head=(id,value='这是一条完整的回复。')=>JSON.stringify({v:1,id,head:value})+'\n'
test('局部显示只接受获准的中文输出帧。合帧避免闪一下，重复帧视为故障',async()=>{
  for (const [request,listen,packet,expected] of [
    [req,true,head(1),'structure'],
    [{...req,op:'read',to:'zh'},true,head(1),'structure'],
    [{...req,op:'display',to:'zh'},false,head(1),'structure'],
    [{...req,op:'display',to:'zh'},true,head(1,'   '),'structure'],
    [{...req,op:'display',to:'zh'},true,head(1)+head(1),'structure'],
    [{...req,op:'display',to:'zh'},true,head(1)+line(1,'完整'),undefined],
  ]) {
    const stub=fake(),bus=link(stub.api)
    const observed=[]
    const answer=bus.request(request,listen?{onHead:text=>observed.push(text)}:undefined)
    await until(()=>stub.frames.length)
    await stub.push(packet)
    const result=await answer
    assert.equal(result.error,expected)
    if (!expected) assert.equal(result.text,'完整')
    assert.deepEqual(observed,[])
    bus.close()
  }
})
test('完整译文很快到达时不绘制前缀。关闭会话后延时事件不再刷新',async()=>{
  for (const action of ['done','off','late']) {
    const stub=fake(),timers=clock()
    const h=await host(l,{processApi:stub.api,clock:timers})
    const body='The first sentence.\n\nThe entire work.'
    await h.append('row',body)
    await h.render('row',body)
    const before=h.draws()
    await until(()=>stub.frames.length===1)
    assert.equal(stub.frames[0].input.showHead,true)
    await stub.push(head(1))
    await until(()=>timers.count()===2)
    timers.advance(119)
    assert.equal((await h.render('row',body)).text,'…')
    if(action==='late'){
      timers.advance(1)
      assert.match((await h.render('row',body)).text,/后文翻译中/)
      await h.command('en')
      assert.equal((await h.render('row',body)).text,body)
      await h.command('zh')
    }
    if(action==='off') await h.command('off')
    else await stub.push(line(1,'译文已全部到达。'))
    await until(()=>h.draws()>before)
    await pause(1)
    timers.advance(150)
    if(action!=='late') assert.equal(h.draws(),before+1)
    assert.equal((await h.render('row',body)).text,action==='off'?body:'译文已全部到达。')
    await h.fire('session.end',{})
  }
})

test('提交总等待受限，迟到的翻译不能自己提交或污染下一次重试',async()=>{
  const stub=fake(),timers=clock()
  const h=await host(l,{processApi:stub.api,clock:timers})
  const stalled=h.send(button)
  await until(()=>stub.frames.length===1)
  timers.advance(7800)
  assert.match((await stalled).drop,/超时/)
  assert.deepEqual(stub.frames[1],{v:1,cancel:1})
  const second=h.send(button)
  await until(()=>stub.frames.length===3)
  await stub.push(line(1,'Stale.')+line(2,'Retry accepted.'))
  assert.equal((await second).text,'Retry accepted.')
  assert.deepEqual(h.sent.map(m=>m.text),['Retry accepted.'])
  await h.fire('session.end',{})
  assert.equal(timers.count(),0)
})
test('撤销中间等待者，第三条仍在排队。超时不打断已经交由宿主的第一条',async()=>{
  let release
  const timers=clock()
  const h=await host(l,{clock:timers,dispatch:({text})=>new Promise(go=>{release=()=>go({text})})})
  const first=h.send('One')
  const middle=new AbortController()
  const second=h.send('Two',{},middle.signal)
  const third=h.send('Three')
  middle.abort()
  assert.match((await second).drop,/取消/)
  await pause(1)
  assert.deepEqual(h.sent.map(e=>e.text),['One'])
  timers.advance(7800)
  assert.match((await third).drop,/前一条/)
  release()
  assert.equal((await first).text,'One')
  assert.deepEqual(h.sent.map(e=>e.text),['One'])
  assert.equal(timers.count(),0)
})

test('前一条未确认送达时，已经等待的中英追问不能跳过前提。后续明确操作可以单独重试',async()=>{
  for(const failure of ['limit','cancel','host','replaced','exception']){
    const timers=clock()
    let done
    const h=await host(l,{clock:timers,
      worker:async ({text})=>{
        if (text!=='先别合并，等我确认。') return {text:'Proceed as discussed.'}
        return new Promise(resolve=>{done=()=>resolve(failure==='limit'?{error:'limit'}:{text:'Wait for confirmation.'})})
      },
      dispatch:({text})=>{
        if(text!=='Wait for confirmation.') return {text}
        if(failure==='exception') throw Error('host declined')
        if(failure==='host') return {drop:'host declined'}
        if(failure==='replaced') return {text:'different'}
        return {text}
      }})
    const controller=new AbortController()
    const first=h.send('先别合并，等我确认。',{},controller.signal).catch(e=>({drop:e.message}))
    const second=h.send('就按这个做。',{turnId:'active'})
    const third=h.send('Do it.',{wait:true})
    if(failure==='cancel') controller.abort()
    done()
    const results=await Promise.all([first,second,third])
    assert.match(results[1].drop,/未提交.*前一条未确认送达/)
    assert.match(results[2].drop,/未提交.*前一条未确认送达/)
    assert.equal(h.events.length,1)
    assert.equal(h.sent.length,['limit','cancel'].includes(failure)?0:1)
    assert.equal((await h.send('就按这个做。')).text,'Proceed as discussed.')
    assert.equal(h.sent.filter(e=>e.text==='Proceed as discussed.').length,1)
    assert.equal(timers.count(),0)
  }
})

test('核对后编辑中文，即使按 Tab 也不会插入旧译文',async()=>{
  const timers=clock(),shows=[]
  const h=await host(l,{clock:timers,worker:()=>({text:'Earlier suggestion.'}),
    prompt:{read:()=>({text:button}),fill:s=>{shows.push(s);return {isFilled:true}}}})
  await h.command('check')
  await h.send(button)
  timers.advance(119)
  assert.equal(shows.length,0)
  await h.edit('新的内容。')
  await h.fire('ui.key',{component:'Prompt',key:'tab'})
  timers.advance(200)
  assert.equal(shows.length,0)
  assert.equal(h.sent.length,0)
  assert.equal(timers.count(),0)
})
test('核对第二次回车只提交看过的英文，翻译一次，中文回显仍是原稿',async()=>{
  const timers=clock()
  let count=0
  const h=await host(l,{clock:timers,worker:r=>r.op==='preview'?{text:'Proposal '+(++count)}:{}})
  await h.command('check')
  assert.match((await h.send(button)).drop,/Proposal 1/)
  await h.fire('prompt.change',{origin:{kind:'engine'},text:button})
  assert.equal(h.sent.length,0)
  assert.equal((await h.send(button)).text,'Proposal 1')
  assert.equal(count,1)
  assert.deepEqual(h.sent.map(m=>m.text),['Proposal 1'])
  await h.append('m','Proposal 1','user')
  assert.equal((await h.render('m','Proposal 1','UserMessage')).text,button)
  assert.equal(timers.count(),0)
})
test('核对期间重新编辑、过期或重选历史都需要先看到新翻译',async()=>{
  const timers=clock()
  let count=0
  const h=await host(l,{clock:timers,worker:()=>({text:'Proposal '+(++count)})})
  await h.command('check')
  assert.match((await h.send(button)).drop,/Proposal 1/)
  timers.advance(90000)
  assert.match((await h.send(button)).drop,/Proposal 2/)
  await h.edit('重新编辑')
  assert.match((await h.send(button)).drop,/Proposal 3/)
  await h.fire('prompt.change',{origin:{kind:'history'},text:button})
  assert.match((await h.send(button)).drop,/Proposal 4/)
  await h.command('check')
  assert.equal(h.sent.length,0)
  assert.equal(timers.count(),0)
})
