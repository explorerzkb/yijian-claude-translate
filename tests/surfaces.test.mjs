import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {host,lab} from './lab.mjs'
import {view} from '../mod/hooks/transcript.mjs'
import {meaning} from '../mod/hooks/lexicon.mjs'

let l
before(async()=>{l=await lab()})
after(()=>l.close())
const ui={resolve:()=>({Box:p=>p,Text:p=>p})}
const row=(component,props,columns=100)=>Object.freeze({component,props:Object.freeze(props),surface:'terminal',
  requestId:'site:test',viewport:{columns,rows:38}})
const spin=(word,columns,message=null,suffix='…')=>row('Spinner',{word,message,suffix,mode:'thinking'},columns)
const draw=(h,e)=>h.fire('ui.render',e)

test('生词只在原词后加一次短释义，窄窗让位，重绘不触发翻译、计时器或主动刷新',async()=>{
  const h=await host(l,{ui,clock:{after(){throw Error('unexpected timer')}}})
  const before=h.draws()
  const e=spin('Cogitating')
  for (let i=0;i<300;i++) {
    const out=await draw(h,e)
    assert.deepEqual(out,{...e,props:{...e.props,suffix:'…  深思'}})
    assert.equal(await draw(h,out),out)
  }
  const small=spin('Mulling',68)
  assert.equal(await draw(h,small),small)
  assert.equal((await draw(h,spin('Mulling',72))).props.suffix,'…  琢磨')
  assert.equal((await draw(h,spin('Mulling',90,null,'...'))).props.suffix,'...  琢磨')
  assert.equal((await draw(h,spin('Mulling',90,'Compacting conversation'))).props.suffix,'…  压缩上下文')
  for(const event of [spin('Mulling',100,'Reading /private/合同.md'),spin('Reading /private/合同.md'),
      spin('Cogitating',100,null,' ✦'),spin('Cogitating…'),spin('constructor'),spin('__proto__'),
      {...e,viewport:undefined},{...e,surface:'desktop'}]) assert.equal(await draw(h,event),event)
  assert.equal(h.draws(),before)
  const words=await h.command('words')
  assert.equal(words.isTextDisplayOnly,true)
  assert.match(words.text,/^Mulling.*mull over a proposal.*\nCogitating.*深思/u)
  assert.equal(words.text.split('\n').length,2)
  assert.deepEqual(h.events,[])
  assert.deepEqual(h.sent,[])
})
test('只记本会话六个认识的词，原生怪词有标识，换会话或停用即清空',async()=>{
  const h=await host(l,{ui}),other=await host(l,{id:'other',ui})
  for (const w of ['Baking','Percolating','Pondering','Mulling','Sautéing','Ruminating','Clauding','Pondering'])
    await draw(h,spin(w))
  await draw(h,spin('PrivateWord'))
  await draw(h,spin('Flummoxing',90,'Private override'))
  const list=async h=>(await h.command('words')).text
  const lines=(await list(h)).split('\n')
  assert.deepEqual(lines.map(x=>x.split(' ')[0]),['Pondering','Clauding','Ruminating','Sautéing','Mulling','Percolating'])
  assert.match(lines[1],/俏皮造词/)
  assert.doesNotMatch(await list(h),/Private|Flummoxing/)
  assert.match(await list(other),/还没/)
  await h.command('off')
  assert.match(await list(h),/还没/)
  await h.command('zh')
  await draw(h,spin('Mulling'))
  await h.fire('session.end',{})
  await h.fire('session.start',{surface:'terminal',isInteractive:true})
  assert.match(await list(h),/还没/)
  assert.equal(meaning('Sauteing'),meaning('Sautéing'))
  assert.equal(meaning("Beboppin'"),'摇摆起舞')
  assert.equal(meaning('Zigzagging'),'曲折前进')
  assert.equal(h.events.length,0)
})
test('原生耗时、提示按钮和状态不丢失，未知状态和用户自己的状态栏原样返回',async()=>{
  const h=await host(l,{ui})
  const d={word:'Baked',durationMs:65432}
  const duration=await draw(h,row('TurnDuration',d))
  assert.deepEqual(duration.props,{...d,word:'Baked（烤好了）'})
  for (const props of [{...d,isExpanded:true},{...d,waitingFor:{workflows:1}},{...d,onScreen:null}]) {
    const event=row('TurnDuration',props)
    assert.equal(await draw(h,event),event)
  }
  assert.match((await h.command('words')).text,/还没/)
  const keys={isDraft:true,isWorking:true,hint:'esc to interrupt'}
  assert.deepEqual((await draw(h,row('PromptHint',keys))).props,{...keys,tail:'中断'})
  assert.deepEqual((await draw(h,row('SessionMode',{modes:['focus','plugin-mode','memory paused']}))).props.modes,
    ['专注','plugin-mode','记忆已暂停'])
  const warning={text:'Auto-update failed',command:'/doctor'}
  assert.deepEqual((await draw(h,row('InfoNotice',warning))).props,{...warning,text:'自动更新失败 · Auto-update failed'})
  for(const event of [row('PromptHint',{...keys,tail:'other plugin'}),row('PromptHint',{...keys,hint:'other'}),
    row('PromptHint',{...keys,isShellMode:true}),
    row('SessionMode',{modes:['focus']},42),row('SessionMode',{modes:['unknown']}),row('InfoNotice',{...warning,onScreen:null}),
    row('InfoNotice',{...warning,text:'Update available in /private/path'}),
    row('StatusLine',{text:'\u001b[31m/private/path\u001b[0m'}),row('ToolUse',{tool:'Bash'}),
    row('CommandOutput',{text:'Auto-update failed'}),row('ToolResult',{output:'unknown'}),
    row('CodeBlock',{source:'Cogitating',language:'yaml',isClosed:true})])
    assert.equal(await draw(h,event),event)
  assert.equal(h.events.length,0)
})
test('权限仅给原生框加一行说明，不读取参数或原因，不接管按键、确认或选择',async()=>{
  const h=await host(l,{ui})
  for(const [tool,word] of [['Bash','运行命令'],['Write','可能覆盖'],['Read','读取'],['Edit','修改'],
      ['WebFetch','外发'],['WebSearch','搜索词'],['Grep','搜索范围'],['Glob','目录']]) {
    const e=row('Ask',{tool,tool_use_id:'real-id',get input(){throw Error('input read')},
      get reason(){throw Error('reason read')}})
    const result=await draw(h,e)
    assert.deepEqual(Object.keys(result),['flexDirection','children'])
    assert.equal(result.flexDirection,'column')
    assert.equal(result.children.length,2)
    assert.equal(result.children.at(-1),e)
    const label=result.children[0]
    assert.deepEqual(Object.keys(label),['children'])
    assert.ok(label.children[0].includes(word))
  }
  const mcp=row('Ask',{tool:'mcp__custom__Bash',input:{content:'private'}})
  assert.equal(await draw(h,mcp),mcp)
  assert.deepEqual(h.sent,[])
  assert.deepEqual(h.events,[])
})
test('只给常用内置命令加侧注，插件、罕用命令、窄窗保持原生顺序和英文名',async()=>{
  const h=await host(l,{ui})
  for(const [name,zh] of [['model','模型'],['config','设置'],['resume','恢复会话'],['permissions','权限'],
                        ['clear','新会话'],['compact','压缩上下文'],['rename','会话改名']]){
    const original=row('CommandRow',{name,source:'builtin',description:'original'})
    const out=await draw(h,original)
    assert.deepEqual(out.children[0],{dimColor:true,children:[zh+' · ']})
    assert.equal(out.children.length,2)
    assert.equal(out.children.at(-1),original)
    assert.deepEqual(Object.keys(out),['children'])
  }
  for(const [name,source,width] of [['model','plugin'],['config','user'],['resume','mcp'],
    ['doctor','builtin'],['model','builtin',54],['/model','builtin']]){
    const e=row('CommandRow',{name,source},width)
    assert.equal(await draw(h,e),e)
  }
  assert.equal(h.events.length,0)
})
test('原文模式、禁用、未知版本、非终端不接管任何界面',async()=>{
  const h=await host(l,{ui})
  const v=await host(l,{ui,version:'99.99.99'})
  const items=[spin('Cogitating'),row('TurnDuration',{word:'Baked'}),row('SessionMode',{modes:['focus']}),
    row('PromptHint',{hint:'? for shortcuts'}),row('CommandRow',{name:'model',source:'builtin'}),
    row('Ask',{tool:'Bash'}),row('InfoNotice',{text:'Update available'})]
  for (const action of ['both','en','off','zh']) {
    await h.command(action)
    for (const e of items) {
      const desktop={...e,surface:'desktop'}
      assert.equal(await draw(h,desktop),desktop)
      assert.equal(await draw(v,e),e)
      const out=await draw(h,e)
      if(action==='both' || action==='zh') assert.notEqual(out,e)
      else assert.equal(out,e)
    }
  }
  assert.equal(h.events.length+v.events.length,0)
})
test('段落对照拉近原文，完整保留列表、Markdown 表格，代码和 diff 不重复',()=>{
  const code='~~~js\nconst path = "示例.md";\n\nconst n = 8|2;\n~~~'
  const patch='diff --git a/test.js b/test.js\n@@ -1 +1 @@\n- old\n+ new'
  const shared=[code,patch,'./附件/草图.md','> 原文保留']
  const en=['This is the first design.','- Keep the title.\n- Change the size.','| Unit | Result |\n|:---|---:|\n| Title | Pass |\n| Size | Fail |','Next steps.']
  const zh=['这是第一稿。','- 保留标题。\n- 更改大小。','| 项目 | 结果 |\n|:---|---:|\n| 标题 | 通过 |\n| 大小 | 失败 |','后续步骤。']
  const pack=xs=>xs.flatMap((x,i)=>[x,shared[i]]).join('\n\n')
  const source=pack(en),translation=pack(zh)
  const expected=pack(zh.map((x,i)=>x+'\n\n'+en[i]))
  assert.equal(view('both',source,translation),expected)
  assert.equal(view('zh',source,translation),translation)
  assert.equal(view('both',source,source),source)
  const cr=s=>s.replaceAll('\n','\r\n')
  assert.equal(view('both',cr(source),cr(translation)),cr(expected))
  assert.equal(view('both','First\nNext','第一段。'),'第一段。\n\nFirst\nNext')
  assert.equal(view('both','A\n\nB\n\nC\n','甲\n\n乙\n\n丙\n'),'甲\n\nA\n\n乙\n\nB\n\n丙\n\nC\n')
  const single='| Field |\n|---|\n| Name |'
  const translated='| 字段 |\n|---|\n| 名称 |'
  assert.equal(view('both',single,translated),translated+'\n\n'+single)
  const padding=' '.repeat(97000)+'untouched'
  assert.equal(view('both','Keep | this\n'+padding,'保留 | 这里\n'+padding),'保留 | 这里\n\nKeep | this\n'+padding)
})
test('长回复切换双语时原文按段就近出现，不需要第二轮翻译或重新提交',async()=>{
  const repeat=Array.from({length:80},(_,i)=>i+1)
  const en=repeat.map(n=>'Checkpoint '+n+'.')
  const zh=repeat.map(n=>'第 '+n+' 个检查点。')
  const h=await host(l,{worker:()=>({text:zh.join('\n\n')})})
  const answer=en.join('\n\n')
  await h.append('a',answer)
  await h.render('a',answer)
  await tick()
  for(const mode of ['zh','both','en','both','zh']){
    await h.command(mode)
    const {text}=await h.render('a',answer)
    assert.equal(text,mode==='zh'?zh.join('\n\n'):mode==='en'?answer:zh.flatMap((s,i)=>[s,en[i]]).join('\n\n'))
  }
  assert.equal(h.events.length,1)
  assert.equal(h.sent.length,0)
})
