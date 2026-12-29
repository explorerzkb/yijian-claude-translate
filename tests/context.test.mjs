import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {advance,detectTopic,topicHint,labelFor} from '../mod/core/context.mjs'
import {translate} from '../mod/core/provider.mjs'
import {completion,lab,host} from './lab.mjs'
import {setTimeout as sleep} from 'node:timers/promises'

let l
before(async()=>{l=await lab()})
after(async()=>{await l.close()})
const first='We are migrating a PostgreSQL database for localProjectXYZ.'
const followup='这个库先别动。'
const fixture=({text,topic})=>({text:text===followup?'Leave this '+(topic==='data'?'database':'library')+' alone.':'模拟文本'})

test('同一短句按语境区分，不带上一句话的内容，无关指代和授权不加主题',()=>{
  let data=advance(null,first)
  assert.equal(labelFor(data.id),'SQL databases')
  assert.deepEqual(Object.keys(data).sort(),['id','remaining'])
  assert.equal(topicHint(data.id,followup),'data')
  assert.equal(topicHint(advance(null,'前端依赖库有变化。').id,followup),'package')
  for(const t of ['换个话题，那个库呢？','我同意之后再操作这个库。','这个 Git 仓库呢？','那个呢？','确认授权。','还是我刚刚说的。']) {
    assert.equal(topicHint(data.id,t),undefined,t)
  }
  assert.equal(detectTopic('“数据库”'),undefined)
  assert.equal(detectTopic('检查 `PostgreSQL`。'),undefined)
  assert.equal(detectTopic('界面设计和数据库都重做。'),undefined)
  assert.equal(detectTopic('文件 /local/PostgreSQL/demo.txt。'),undefined)
  assert.equal(advance(data,'换个话题。'),undefined)
  for(let t=0;t<3;t++) data=advance(data,'继续。')
  assert.equal(data,undefined)
})
test('只允许已知固定主题进入请求，无任意历史字段或背景指令',async()=>{
  const config={model:'fixture',endpoint:'http://localhost/mock'}
  for (const topic of ['data',first,'toString',{},undefined]) {
    let sent
    await translate({text:followup,to:'en',config,topic,fetcher:async(url,{body})=>{
      sent=JSON.parse(body)
      return Response.json(completion([{id:0,text:'Leave this database alone.'}]))
    }})
    const data=JSON.parse(sent.messages[1].content)
    assert.equal(data.background,topic==='data'?'SQL databases':undefined)
    assert.doesNotMatch(JSON.stringify(sent),/localProjectXYZ|PostgreSQL|toString/)
  }
})
test('已确认的输入推进语境，拒绝、草稿和其他会话不能污染下一轮',async()=>{
  let accepted=false
  const h=await host(l,{worker:fixture,dispatch:e=>accepted?{text:e.text}:{drop:'blocked'}})
  await h.send(first)
  accepted=true
  await h.send(followup)
  assert.equal(h.events.at(-1).topic,undefined)
  await h.send(first)
  await h.edit('前端依赖的版本要更新。')
  assert.match((await h.send(followup)).text,/database/)
  assert.equal(h.events.at(-1).topic,'data')
  assert.doesNotMatch(JSON.stringify(h.events),/localProjectXYZ|PostgreSQL/)
  assert.doesNotMatch(JSON.stringify(h.sent.at(-1)),/localProjectXYZ|PostgreSQL|SQL databases/)
  const b=await host(l,{id:'other-profile',worker:fixture})
  await b.send(followup)
  assert.equal(b.events.at(-1).topic,undefined)
  await h.fire('session.end',{reason:'clear'})
  await h.fire('session.start',{surface:'terminal',isInteractive:true})
  await h.send(followup)
  assert.equal(h.events.at(-1).topic,undefined)
})
test('延迟绘制和执行中追加指令使用各自当时已投递的主题',async()=>{
  const h=await host(l,{worker:fixture})
  const a='We are mixing a vocal track.'
  const b='The mechanical design uses a threaded fastener.'
  await h.send(a)
  await h.append('p1',a,'user')
  await h.send(b,{turnId:'active'})
  const line='The pitch is too high.'
  await h.append('r1',line)
  await h.fire('session.append',{door:'delivery',origin:{kind:'composer'},uuid:'queue',
    message:{type:'attachment',name:'queued_command',content:[{type:'text',text:'header\n'+b+'\n\nfooter'}]}})
  await h.append('r2',line)
  await h.render('r2',line)
  await h.render('r1',line)
  assert.deepEqual(h.events.map(e=>[e.row,e.topic]),[['r2','fastener'],['r1','sound']])
})
test('预译完成后，上一条提交才成功，必须按最新有效主题重新翻译',async()=>{
  let accept
  const h=await host(l,{worker:fixture,dispatch:e=>e.text===first?new Promise(r=>{accept=()=>r({text:first})}):{text:e.text}})
  await h.command('preview')
  const p=h.send(first)
  await h.edit(followup)
  await sleep(700)
  assert.equal(h.events[0].topic,undefined)
  const q=h.send(followup,{turnId:'busy'})
  accept()
  await p
  assert.match((await q).text,/database/)
  assert.deepEqual(h.events.map(e=>[e.op,e.topic]),[['preview',undefined],['send','data']])
})
test('真实工作进程对主题开关和恢复缓存分别处理',async()=>{
  const run=async(data)=>{
    const result=await l.execute(['/usr/bin/env','-i','LANG=C.UTF-8',process.execPath,l.plugin+'/core/worker.mjs'],
      {stdin:JSON.stringify({session:'cache-memory',...data}),timeoutMs:2000})
    assert.equal(result.exitCode,0)
    return JSON.parse(result.stdout)
  }
  const send=async(topic)=>run({op:'send',to:'en',text:followup,topic})
  for(const mode of ['none','topic']) {
    l.configure({contextMode:mode})
    await send('data')
    const data=JSON.parse(l.calls.at(-1).messages[1].content)
    assert.equal(data.background,mode==='none'?undefined:'SQL databases')
  }
  await send('untrusted history')
  assert.equal(JSON.parse(l.calls.at(-1).messages[1].content).background,undefined)
  const output={op:'display',row:'fixedid',to:'zh',text:'The pitch is too high.',topic:'sound'}
  assert.equal((await run(output)).text,'音高太高了。')
  const n=l.calls.length
  assert.equal((await run(output)).hit,true)
  assert.equal((await run({...output,topic:undefined,op:'read'})).hit,true)
  assert.equal(l.calls.length,n)
  await run({...output,topic:'fastener'})
  assert.equal(l.calls.length,n+1)
  assert.equal(JSON.parse(l.calls.at(-1).messages[1].content).background,'Mechanical design, threaded fasteners')
})

test('取回排队稿再清空，原稿的临时语境不能污染替换消息',async()=>{
  for(const text of [first,first+'\nother text']) {
    const h=await host(l,{worker:fixture})
    await h.send('Switch topics.')
    await h.append('a','Switch topics.','user')
    await h.send(first,{turnId:'active'})
    await h.fire('prompt.change',{origin:{kind:'engine'},text})
    await h.fire('prompt.edit',{origin:{kind:'composer'},text,start:0,end:text.length,inputText:''})
    await h.send(followup,{turnId:'active'})
    assert.equal(h.events.at(-1).topic,undefined)
  }
})
test('压缩边界中断短期话题，不把摘要或旧会话送往翻译端',async()=>{
  const h=await host(l,{worker:fixture})
  await h.send(first)
  await h.append('p',first,'user')
  const compact={door:'compaction',uuid:'b',message:{type:'system',name:'compact_boundary',
    content:[{type:'text',text:'Private compaction details.'}]}}
  assert.deepEqual(await h.fire('session.append',compact),compact)
  await h.send(followup)
  assert.equal(h.events.at(-1).topic,undefined)
  assert.doesNotMatch(JSON.stringify(h.events),/compaction|Private|localProjectXYZ/)
})

test('取回多条排队稿按整段匹配，保留已送达用户的主题',async()=>{
  const h=await host(l,{worker:fixture})
  const committed='We are upgrading software dependencies.'
  await h.send(committed)
  await h.append('p',committed,'user')
  await h.send(first,{turnId:'t'})
  await h.send('Please check the SQL migration again.',{turnId:'t'})
  await h.fire('prompt.change',{origin:{kind:'history'},text:'Other SQL history.'})
  await h.fire('prompt.change',{origin:{kind:'engine'},text:first+'\nPlease check the SQL migration again.\nDraft'})
  await h.send(followup,{turnId:'t'})
  assert.equal(h.events.at(-1).topic,'package')
})
