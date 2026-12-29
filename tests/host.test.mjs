import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {lab,host,animation,button,response} from './lab.mjs'
let l
before(async()=>{l=await lab()})
after(async()=>{await l.close()})

test('原句、否定、追问、附件和实际进入模拟宿主的上下文', async()=>{
  const h=await host(l)
  const attachments=[{type:'image',id:'synthetic'}]
  const first=await h.send(animation,{attachments,context:['unchanged']})
  assert.match(first.text,/lighter without changing.*keep the previous colors unchanged/)
  assert.equal(h.sent[0].attachments,attachments)
  assert.equal(h.sent[0].context[0],'unchanged')
  assert.doesNotMatch(JSON.stringify(h.sent),/动画|配色/)
  await h.append('u1',first.text,'user')
  assert.equal((await h.render('u1',first.text,'UserMessage')).text,animation)
  assert.equal((await h.render('u1',first.text,'UserMessage',{isExpanded:true})).text,first.text)
  assert.doesNotMatch(JSON.stringify(l.calls),/synthetic|unchanged/)
  const follow=await h.send(button,{turnId:'t1',wait:true})
  assert.equal(h.sent[1].turnId,'t1')
  assert.equal(h.sent[1].wait,true)
  assert.equal(follow.text,'Wait, the button can stay at its original size.')
  const e={uuid:'d',door:'delivery',origin:{kind:'composer'},message:{type:'attachment',name:'queued_command',
    content:[{type:'text',text:'synthetic\n'+follow.text+'\n\ntrailer'}]}}
  assert.deepEqual(await h.fire('session.append',structuredClone(e)),e)
  await l.idle()
})
test('已有会话复用、模型与会话隔离；只读缓存不补发历史',async()=>{
  const a=await host(l)
  await a.append('a1',response)
  for (let i=0;i<30;i++) await a.render('a1',response)
  await l.idle()
  assert.equal(a.events.length,1)
  const translated=(await a.render('a1',response)).text
  assert.equal(translated,response.replace('I will keep the button size.','我会保留按钮原来的大小。'))
  assert.equal(a.draws(),2) // initial render + translated block
  const count=l.calls.length
  for (const [id,model,expected] of [['session','fixture',translated],['other','fixture',response],['session','b',response]]) {
    l.configure({model})
    const b=await host(l,{id})
    await b.render('a1',response)
    await l.idle()
    assert.equal((await b.render('a1',response)).text,expected)
    await b.render('history','Unrelated history.')
    await l.idle()
  }
  assert.equal(l.calls.length,count)
  l.configure()
  const b=await host(l)
  const english='Make that animation feel a bit lighter without changing the interaction logic. And keep the previous colors unchanged.'
  await b.render('u1',english,'UserMessage')
  await l.idle()
  assert.equal((await b.render('u1',english,'UserMessage')).text,animation)
  const files=fs.readdirSync(l.profile+'/cache')
  for (const file of files) assert.equal(fs.statSync(l.profile+'/cache/'+file).mode & 0o777,0o600)
})
test('非对话入口不调翻译，英文直接传递，未知版本中文被拦截',async()=>{
  const h=await host(l)
  for (const [text,props] of [['/review 中文',{command:{name:'review'}}],['!ls 中文',{}],['源数据',{isMeta:true}],['请检查',{origin:{kind:'sdk'}}],['纯中文',{origin:{kind:'plugin'}}],['English only',{}]]) {
    assert.equal((await h.send(text,props)).text,text)
  }
  assert.equal(h.events.length,0)
  const newer=await host(l,{version:'2.1.999'})
  assert.match((await newer.send(button)).drop,/版本/)
  assert.equal(newer.sent.length,0)
  await newer.command('off')
  assert.equal((await newer.send(button)).text,button)
})
test('连续追问、英文插队、失败、取消和重试',async()=>{
  const h=await host(l,{worker:async({text})=>{
    await sleep(text==='甲'?50:1)
    return text==='错误'?{error:'limit'}:{text:'ok'+({甲:'A',乙:'B',丙:'C'})[text]}
  }})
  const abort=new AbortController()
  const p=Promise.all([h.send('甲'),h.send('乙',{turnId:'active'}),h.send('English'),h.send('错误'),h.send('丙',{},abort.signal)])
  abort.abort()
  const r=await p
  assert.match(r[3].drop,/限流/)
  assert.match(r[4].drop,/取消/)
  assert.deepEqual(h.sent.map(e=>e.text),['okA','okB','English'])
  await h.send('丙')
  assert.equal(h.sent.at(-1).text,'okC')
})
test('只有交互式主终端的普通输入受版本检查保护，非终端的同名 composer 不被截获',async()=>{
  const h=await host(l)
  for(const session of [{surface:'desktop',isInteractive:true},{surface:'vscode',isInteractive:true},
    {surface:'terminal',isInteractive:false}]){
    await h.fire('session.start',session)
    assert.equal((await h.send(button)).text,button)
    assert.equal(h.sent.at(-1).context,undefined)
  }
  assert.equal(h.events.length,0)
  assert.equal(h.sent.length,3)
  await h.fire('session.start',{surface:'terminal',isInteractive:true})
  assert.match((await h.send(button)).text,/original size/)
})
test('预译默认关闭，开启后防抖、编辑淘汰、最终文本精确匹配',async()=>{
  const h=await host(l,{worker:({text})=>({text:text===animation?'A':'B'})})
  await h.edit(animation)
  assert.equal(h.events.length,0)
  await h.command('preview')
  await h.edit(button)
  await h.edit(animation)
  await sleep(700)
  assert.equal(h.events.length,1)
  assert.equal((await h.send(button)).text,'B')
  await h.edit(animation)
  await sleep(700)
  await h.fire('prompt.change',{origin:{kind:'clear'},text:''})
  assert.equal((await h.send(animation)).text,'A')
  assert.deepEqual(h.events.map(x=>x.op),['preview','send','preview'])
})
test('会话切换丢弃过期译文，旧提交不会进入新会话',async()=>{
  const h=await host(l,{worker:async()=>{await sleep(20);return {text:'stale'}}})
  const sent=h.send(button)
  await h.fire('session.end',{reason:'clear'})
  await h.fire('session.start',{surface:'terminal',isInteractive:true})
  assert.match((await sent).drop,/取消/)
  assert.equal(h.sent.length,0)
})
test('AskUserQuestion 仅注释描述，权限、自由答复与工具结果不接管',async()=>{
  const h=await host(l)
  const q={tool:'AskUserQuestion',questions:[{question:'Which color?',header:'Colors',multiSelect:false,
    options:[{label:'Blue',description:'Keep current',id:'same-id'},{label:'Teal',description:'Change'}]}]}
  const render=()=>h.render('dialog','','AskUserQuestion',structuredClone(q))
  await render()
  await l.idle()
  const shown=(await render()).questions[0]
  assert.equal(shown.question,q.questions[0].question)
  assert.equal(shown.options[0].label,'Blue')
  assert.equal(shown.options[0].id,'same-id')
  assert.match(shown.options[0].description,/蓝色/)
  const before=h.events.length
  for(const component of ['Ask','ToolResult','ToolUse']) assert.equal((await h.render('r','original',component)).text,'original')
  const answer={tool:'AskUserQuestion',result:'自定义'}
  assert.deepEqual(await h.fire('tool.call',answer),answer)
  assert.equal(h.events.length,before)
})
test('输出回退保留证据，重绘不自动重试，手动恢复及双语切换',async()=>{
  let n=0
  const h=await host(l,{worker:()=>++n===1?{error:'structure'}:{text:'请稍候。'}})
  const render=()=>h.render('r','Please wait.').then(x=>x.text)
  await h.append('r','Please wait.')
  await render()
  await sleep(1)
  for(let i=0;i<40;i++) assert.match(await render(),/原文.*retry.*\nPlease wait\./)
  assert.equal(n,1)
  await h.command('retry')
  await render()
  await sleep(1)
  assert.equal(await render(),'请稍候。')
  await h.command('both')
  assert.equal(await render(),'请稍候。\n\nPlease wait.')
  await h.command('en')
  assert.equal(await render(),'Please wait.')
  assert.equal(n,2)
})
test('输入失败与下游异常不触发二次提交',async()=>{
  const h=await host(l,{worker:()=>{throw Error('backend down')}})
  assert.match((await h.send(animation)).drop,/未提交/)
  assert.equal(h.sent.length,0)
  const d=await host(l,{worker:()=>({text:'ok'}),dispatch:()=>{throw Error('downstream')}})
  await assert.rejects(d.send(animation),/downstream/)
  assert.equal(d.sent.length,1)
})
test('两套模拟 profile 独立清理，正式环境无写入',async()=>{
  l.stage('prepare','second')
  assert.ok(fs.existsSync(l.profile+'/../second/config.json'))
  l.stage('clear')
  assert.equal(fs.existsSync(l.profile+'/cache'),false)
  l.stage('remove','second')
  assert.ok(fs.existsSync(l.profile+'/config.json'))
})
test('原文模式暂停未开始的显示任务，恢复后不留下永久占位符',async()=>{
  const releases=[]
  const h=await host(l,{worker:({row})=>new Promise(resolve=>releases.push(()=>resolve({text:'段落'+row})))})
  for (let i=0;i<4;i++) {
    await h.append('r'+i,'Message '+i)
    await h.render('r'+i,'Message '+i)
  }
  assert.equal(releases.length,2)
  await h.command('en')
  for (const release of releases.splice(0)) release()
  await sleep(1)
  assert.equal(releases.length,0)
  await h.command('zh')
  assert.equal(releases.length,2)
  for (const release of releases.splice(0)) release()
  await sleep(1)
  for(let i=0;i<4;i++) assert.equal((await h.render('r'+i,'Message '+i)).text,'段落r'+i)
  assert.equal(h.events.length,4)
})
test('不同原话得到同一英文且还未入库时，不能擅自分配中文回显',async()=>{
  const h=await host(l,{worker:({op})=>op==='send'?{text:'Wait.'}:{miss:true}})
  await h.send('等等',{turnId:'x'})
  await h.send('等一下',{turnId:'x'})
  for(const uuid of ['a','b']) {
    await h.fire('session.append',{door:'delivery',origin:{kind:'composer'},uuid,
      message:{type:'attachment',name:'queued_command',content:[{type:'text',text:'header\nWait.\n\nfooter'}]}})
  }
  for(const id of ['a','b']) assert.equal((await h.render(id,'Wait.','UserMessage')).text,'Wait.')
  assert.equal(h.events.filter(x=>x.op==='echo').length,0)
})
test('取消已发起的翻译，重试不会继承错误的原稿',async()=>{
  let release
  const h=await host(l,{worker:({op})=>op==='echo'?{}:new Promise(resolve=>{release=()=>resolve({text:'Done.'})})})
  const scope=new AbortController()
  const p=h.send('完成',{},scope.signal)
  scope.abort()
  release()
  assert.match((await p).drop,/未提交/)
  assert.equal(h.sent.length,0)
  const retry=h.send('做完了')
  release()
  assert.equal((await retry).text,'Done.')
  await h.append('id','Done.','user')
  assert.equal((await h.render('id','Done.','UserMessage')).text,'做完了')
})
test('未配置密钥时中文代码依然可传递，普通中文不能偷偷放行',async()=>{
  l.configure({endpoint:'https://api.deepseek.com/chat/completions'})
  try {
    const h=await host(l)
    const code='```json\n{"name":"中文"}\n```'
    const direct=await h.send(code)
    assert.equal(direct.text,code)
    const failed=await h.send('普通中文。')
    assert.match(failed.drop,/密钥/)
    assert.equal(h.sent.length,1)
  } finally {l.configure()}
})
test('启用预译也不外发插件填入、历史召回、失败恢复或撤销的文本',async()=>{
  const h=await host(l,{worker:()=>({text:'unused'})})
  await h.command('preview')
  for (const kind of ['plugin','history','engine','undo','app','future-kind']) {
    await h.edit('这段会被换掉。')
    await h.fire('prompt.change',{text:animation,origin:{kind}})
  }
  await sleep(720)
  assert.equal(h.events.length,0)
  await h.edit('请检查这里。')
  await h.fire('prompt.change',{text:'',origin:{kind:'clear'}})
  await sleep(720)
  assert.equal(h.events.length,0)
})
test('已取消的提交不启动进程，不外发草稿',async()=>{
  const h=await host(l)
  const answer=await h.send(animation,{},AbortSignal.abort())
  assert.match(answer.drop,/取消/)
  assert.equal(h.events.length,0)
  assert.equal(h.sent.length,0)
})
test('光标移动和稍后才返回的编辑结果都不能把召回的历史发给预译服务',async()=>{
  let finish
  const h=await host(l,{worker:()=>({text:'unused'}),editor:e=>!e.inputText?{text:e.text,cursor:e.start}:
    new Promise(resolve=>{finish=()=>resolve({text:e.inputText,cursor:e.inputText.length})})})
  await h.command('preview')
  const delayed=h.edit(button)
  await h.fire('prompt.change',{text:animation,origin:{kind:'history'}})
  await h.fire('prompt.edit',{origin:{kind:'composer'},start:5,end:5,inputText:'',text:animation})
  finish()
  await delayed
  await sleep(720)
  assert.equal(h.events.length,0)
})
test('谐音提示只在明确语境下绘制，不写草稿、光标、历史或请求',async()=>{
  const h=await host(l,{worker:()=>({text:'Review the Cloud Code connection to Anthropic.'})})
  const src='看一下🤔 Anthropic 的 Cloud Code 接入情况。'
  const box=await h.edit(src)
  assert.equal(box.text,src)
  assert.equal(box.cursor,src.length)
  const [mark,aside]=box.decorations
  assert.equal(src.slice(mark.start,mark.end),'Cloud Code')
  assert.equal(aside.start,src.length)
  assert.match(aside.virtualText,/Claude Code/)
  const voice=await h.edit('语音输入法 Captrator 的热词要怎么设置？')
  assert.match(voice.decorations[1].virtualText,/CapsWriter/)
  for(const t of ['这个 Cloud Code 按钮要小一点。','Google Cloud Code 和 Anthropic 的接口。',
    '代码写的是 "Cloud Code"，讨论 Anthropic。','Anthropic 对比 Cloud Code。','看一下 Anthropic 目录的 Cloud Code.md。','/review Anthropic 的 Cloud Code']) {
    assert.equal((await h.edit(t)).decorations,undefined,t)
  }
  assert.equal(h.events.length,0)
  await h.send(box.text)
  assert.equal(h.events[0].text,src)
  assert.doesNotMatch(JSON.stringify(h.sent),/Claude Code|听写|decorations/)
  await h.command('off')
  assert.equal((await h.edit(src)).decorations,undefined)
})
test('两次分段粘贴后马上回车，先前在途的预译不能替代完整要求',async()=>{
  let one
  const h=await host(l,{worker:({text})=>text===animation?
    new Promise(resolve=>{one=()=>resolve({text:'stale'})}):{text:'complete'}})
  await h.command('preview')
  await h.edit(animation)
  await sleep(350)
  assert.equal(h.events[0].text,animation)
  const expanded=animation+button
  const box=await h.fire('prompt.edit',{origin:{kind:'composer'},text:animation,start:animation.length,end:animation.length,inputText:button})
  assert.equal(box.text,expanded)
  const done=await h.send(box.text)
  assert.equal(done.text,'complete')
  one()
  await sleep(320)
  assert.deepEqual(h.events.map(r=>[r.op,r.text]),[['preview',animation],['send',expanded]])
  assert.deepEqual(h.sent.map(e=>e.text),['complete'])
})
test('长会话反复滚动，200 条回复始终使用各自译文且不再次外发',async()=>{
  const h=await host(l,{worker:({op,row})=>op==='display'?{text:'段落 '+row}:{miss:true}})
  const read=i=>h.render('a'+i,'Paragraph '+i).then(x=>x.text)
  for(let i=0;i<200;i++) {
    await h.append('a'+i,'Paragraph '+i)
    await read(i)
  }
  await sleep(1)
  for(let pass=1;pass<=4;pass++) {
    for(let i=0;i<200;i++) assert.equal(await read(i),'段落 a'+i)
    assert.equal(h.events.length,200)
  }
})
test('超过内存窗口后，只有明确可见的旧行再查磁盘，绝不重新送译',async()=>{
  const h=await host(l,{worker:({op,row})=>op==='display'?{text:'已翻译 '+row}:{text:'已恢复 '+row}})
  const first='Header'
  await h.append('first',first)
  await h.render('first',first)
  for(let i=0;i<2200;i++) await h.render('h'+i,'Historical line '+i)
  await sleep(1)
  const count=h.events.length
  for(let pass=0;pass<3;pass++) {
    await h.render('first',first)
    for(let i=0;i<2200;i++) await h.render('h'+i,'Historical line '+i)
  }
  assert.equal(h.events.length,count)
  assert.equal(h.events.filter(x=>x.op==='display').length,1)
  const visible=()=>h.render('first',first,'AssistantMessage',{onScreen:{start:0,end:1}})
  await visible()
  await sleep(1)
  assert.equal((await visible()).text,'已恢复 first')
  assert.equal(h.events.length,count+1)
  assert.equal(h.events.at(-1).op,'read')
})
test('恢复大量历史时，新的可见回答不会被缓存查询挤出队列',async()=>{
  const pending=[]
  const h=await host(l,{worker:req=>new Promise(resolve=>pending.push({req,resolve}))})
  for(let i=0;i<90;i++) await h.render('h'+i,'Historical line '+i)
  assert.equal(pending.length,2)
  await h.append('active','Active response.')
  assert.equal((await h.render('active','Active response.')).text,'…')
  pending[0].resolve({miss:true})
  await sleep(1)
  assert.equal(pending[2].req.row,'active')
  pending[2].resolve({text:'最新回复。'})
  await sleep(1)
  assert.equal((await h.render('active','Active response.')).text,'最新回复。')
  await h.fire('session.end',{})
  for(const p of pending) p.resolve({miss:true})
})

test('只在明确要求时生成一条英文建议，手动编辑后按英文路径提交',async()=>{
  const proposed=[]
  const h=await host(l,{prompt:{read:()=>({text:button}),fill:({text})=>{proposed.push(text);return {isFilled:true}}}})
  const armed=await h.command('check')
  assert.equal(armed.isTextDisplayOnly,true)
  assert.match(armed.text,/下条只核对英文/)
  const result=await h.send(button)
  assert.match(result.drop,/original size/)
  assert.equal(proposed.length,0)
  await h.fire('prompt.change',{origin:{kind:'engine'},text:button})
  await h.fire('ui.key',{component:'Prompt',key:'tab'})
  assert.equal(proposed.length,1)
  assert.match(proposed[0],/original size/)
  assert.equal(h.sent.length,0)
  const changed=proposed[0]+' Keep the hover state as well.'
  await h.edit(changed)
  assert.equal((await h.send(changed)).text,changed)
  assert.deepEqual(h.sent.map(m=>m.text),[changed])
  assert.deepEqual(h.events.map(e=>e.op),['preview'])
  await h.command('off')
  await h.command('check')
  assert.equal(proposed.length,1)
})
test('保留原生组合键、其他草稿和压缩后的 Tab 行为，过期的核对结果不能提交',async()=>{
  const fills=[]
  let text=button
  const h=await host(l,{prompt:{read:()=>({text}),fill:p=>{fills.push(p);return {isFilled:true}}}})
  const tab={component:'Prompt',key:'tab'}
  assert.deepEqual(await h.fire('ui.key',tab),tab)
  await h.command('check')
  await h.send(button)
  for(const modifier of ['shift','ctrl','meta']){
    const event={...tab,[modifier]:true}
    assert.deepEqual(await h.fire('ui.key',event),event)
  }
  text=animation
  assert.deepEqual(await h.fire('ui.key',tab),tab)
  text=button
  await h.fire('session.append',{door:'compaction',message:{name:'compact_boundary'}})
  assert.deepEqual(await h.fire('ui.key',tab),tab)
  assert.match((await h.send(button)).drop,/核对英文/)
  assert.equal(h.events.length,2)
  assert.deepEqual(fills,[])
  assert.deepEqual(h.sent,[])
  await h.fire('session.end',{})
})
test('每条本地命令的提示都标记成只供显示',async()=>{
  const h=await host(l)
  for(const action of ['','check 有正文','check','check','preview','retry','en','both','zh','off','check','unknown']){
    assert.equal((await h.command(action)).isTextDisplayOnly,true,action)
  }
  assert.deepEqual(h.events,[])
  assert.deepEqual(h.sent,[])
})
test('输入、历史、关闭和另一次提交都淘汰未返回的核对建议',async()=>{
  for(const kind of ['edit','recall','off','send']) {
    let resume
    const proposed=[]
    const h=await host(l,{worker:()=>new Promise(go=>{resume=go}),prompt:{fill:p=>{proposed.push(p);return {isFilled:true}}}})
    await h.command('check')
    const pending=h.send(button)
    if(kind==='edit') await h.edit('新内容')
    if(kind==='recall') await h.fire('prompt.change',{origin:{kind:'history'},text:'历史'})
    if(kind==='off') await h.command('off')
    if(kind==='send') assert.match((await h.send('Only this.')).drop,/未提交/)
    resume({text:'Stale.'})
    assert.match((await pending).drop,/取消/)
    assert.deepEqual(proposed,[])
    assert.equal(h.sent.length,0)
  }
})
test('拒绝其他来源的核对请求。输入框忙、不支持建议、损坏译文时均不另行提交',async()=>{
  for(const fill of [undefined,()=>({isFilled:false}),()=>{throw Error('unsupported')}]) {
    const h=await host(l,{prompt:{read:()=>({text:button}),fill},worker:()=>({text:'Check the draft.'})})
    for(const command of ['check /review 中文','check !echo 中文','check 这张图 [Image #1]','check 两行\n消息']) {
      assert.match((await h.command(command)).text,/命令参数/)
    }
    await h.fire('command.run',{command:'zh',origin:{kind:'plugin'},args:'check'})
    assert.doesNotMatch((await h.command('')).text,/下条只核对英文/)
    await h.command('check')
    assert.match((await h.send(button,{turnId:'running'})).drop,/未提交/)
    assert.match((await h.send(button,{attachments:[{type:'image'}]})).drop,/未提交/)
    assert.match((await h.send('两行\n原稿')).drop,/未提交/)
    assert.equal(h.events.length,0)
    await h.send(button)
    await h.fire('ui.key',{component:'Prompt',key:'tab'})
    assert.match(h.toasts.at(-1),/检查输入框/)
    await h.fire('session.end',{})
    assert.equal(h.sent.length,0)
    assert.equal(h.events.length,1)
  }
  const bad=await host(l,{worker:()=>({error:'literal'})})
  await bad.command('check')
  assert.match((await bad.send(button)).drop,/字面量/)
  assert.match((await bad.command('')).text,/下条只核对英文/)
  assert.match((await bad.command('check')).text,/退出核对/)
  assert.equal(bad.sent.length,0)
})

test('多问题、换行说明与多选参数各自对齐，保留英文键、ID 和原始选项',async()=>{
  const h=await host(l,{worker:({text})=>({text:text.replaceAll('Which color?','用哪种颜色？')
    .replace('Blue — Keep current','蓝色，保持原样').replace('Keep size','保留尺寸')
    .replace('Green — Use new','绿色，采用新的').replace('Which mode?','哪种模式？')
    .replace('Local — Offline','本地，离线').replace('Cloud — Online','云端，在线')})})
  const questions=[
    {question:'Which color?',multiSelect:true,options:[
      {id:'b',label:'Blue',description:'Keep current\nKeep size',preview:'literal'},
      {id:'g',label:'Green',description:'Use new'}]},
    {question:'Which mode?',multiSelect:false,options:[
      {id:'l',label:'Local',description:'Offline'},{id:'c',label:'Cloud',description:'Online'}]}
  ]
  const original=structuredClone(questions)
  const render=()=>h.render('multi','','AskUserQuestion',{tool:'AskUserQuestion',questions})
  await render()
  await sleep(5)
  const local=(await render()).questions
  assert.deepEqual(questions,original)
  assert.equal(local[0].options[0].description,'用哪种颜色？ · 蓝色，保持原样 / 保留尺寸')
  assert.equal(local[1].options[0].description,'哪种模式？ · 本地，离线')
  const shape=q=>({...q,options:q.options.map(({description,...o})=>o)})
  assert.deepEqual(local.map(shape),original.map(shape))
  assert.equal(h.events.length,1)
  await h.command('both')
  assert.match((await render()).questions[0].options[0].description,/Keep current \/ Keep size/)
  await h.command('en')
  assert.deepEqual((await render()).questions,original)
})

test('仅接受本会话主回复对应的可见摘要，保留宿主标记，不翻历史、工具或其他块',async()=>{
  const h=await host(l,{worker:r=>r.op==='display'?{text:'正在检查。'}:{miss:true}})
  const summary='Checking now.'
  const show=(row,props={})=>h.render(row,summary,'AssistantMessage',{isSummary:true,...props})
  await h.append('current','An unrelated full English paragraph.')
  await h.fire('session.append',{uuid:'tool',door:'response',origin:{kind:'model'},
    message:{type:'assistant',content:[{type:'tool_use',name:'Read',input:'private path'}]}})
  await h.fire('session.append',{uuid:'agent',door:'response',origin:{kind:'model'},agentId:'other',
    message:{type:'assistant',content:[{type:'text',text:'Another reply.'}]}})
  await show('current',{onScreen:null})
  for(const id of ['restored','tool','agent']) await show(id)
  assert.equal(h.events.filter(r=>r.op==='display').length,0)
  assert.equal((await show('current')).text,'…')
  await sleep(5)
  const view=await show('current')
  assert.equal(view.text,'正在检查。')
  assert.equal(view.isSummary,true)
  const jobs=h.events.filter(r=>r.op==='display')
  assert.equal(jobs.length,1)
  assert.equal(jobs[0].text,summary)
  assert.doesNotMatch(JSON.stringify(h.events),/private|unrelated|Another/)
  await h.fire('session.end',{})
  await h.fire('session.start',{surface:'terminal',isInteractive:true})
  await show('current')
  assert.equal(h.events.filter(r=>r.op==='display').length,1)
})
