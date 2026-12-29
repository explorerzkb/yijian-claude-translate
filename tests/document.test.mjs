import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../mod/core/document.mjs'
import {translate,endpoint} from '../mod/core/provider.mjs'
import {completion,animation,fixture} from './lab.mjs'
import {setTimeout as sleep} from 'node:timers/promises'
const config={endpoint:'https://api.deepseek.com/chat/completions',model:'fixture'}
test('口述键位、命令和英文词义时只翻译说明，保留大小写、连字符、复合键和问题',()=>{
  for(const [to,source,slot,english,expected] of [
    ['en','按 Esc 退出，别把 Ctrl+C 改成取消。','按 ⟪0⟫ 退出，别把 ⟪1⟫ 改成取消。',
      'Press ⟪0⟫ to exit, and do not remap ⟪1⟫ to cancel.','Press Esc to exit, and do not remap Ctrl+C to cancel.'],
    ['en','按住Ctrl+Shift+V和 Ctrl+X Enter 不能变。','按住⟪0⟫和 ⟪1⟫ 不能变。',
      'Keep holding ⟪0⟫ and leave ⟪1⟫ unchanged.','Keep holding Ctrl+Shift+V and leave Ctrl+X Enter unchanged.'],
    ['en','这个 ctrl+x enter 好用。','这个 ⟪0⟫ 好用。','This ⟪0⟫ works well.','This ctrl+x enter works well.'],
    ['en','node --version 这个命令用来做啥？','⟪0⟫ 这个命令用来做啥？',
      'What is ⟪0⟫ used for?','What is node --version used for?'],
    ['en','git clean -fd 这个命令危险吗？','⟪0⟫ 这个命令危险吗？',
      'Is ⟪0⟫ dangerous?','Is git clean -fd dangerous?'],
    ['en','刚才的 Cogitating 是什么意思？','刚才的 ⟪0⟫ 是什么意思？',
      'What did ⟪0⟫ mean just now?','What did Cogitating mean just now?'],
    ['zh','Press Ctrl+C to cancel and Enter to continue.','Press ⟪0⟫ to cancel and ⟪1⟫ to continue.',
      '按 ⟪0⟫ 取消，按 ⟪1⟫ 继续。','按 Ctrl+C 取消，按 Enter 继续。'],
    ['zh','git status shows no changes.','⟪0⟫ shows no changes.',
      '⟪0⟫ 没有显示改动。','git status 没有显示改动。']
  ]) {
    const doc=plan(source,to)
    assert.deepEqual(doc.slots,[{id:0,text:slot}],source)
    assert.equal(doc.render([{id:0,text:english}]),expected)
    assert.throws(()=>doc.render([{id:0,text:english.replace('⟪0⟫','Ctrl+Q')}]),/literal/)
  }
  assert.equal(plan('claude code 那个状态词好漂亮。','en').slots.length,1)
  for (const natural of ['Enter your destination.','Use the next tab.','Delete the draft.','Return to the start.'])
    assert.equal(plan(natural,'zh').slots[0].text,natural)
  for (const command of ['git clean -fd','git commit -m "不要改标题"','node --version','git status --porcelain'])
    assert.deepEqual(plan(command,'zh').slots,[])
})
function attempt(fetcher,opts={}) {return translate({text:animation,to:'en',config,key:'synthetic',fetcher,...opts})}
function ok(body) {
  const items=JSON.parse(body.messages[1].content).items
  return Response.json(completion(items.map(({text,id})=>({id,text:fixture(text)}))))
}
test('自然对话 · 受保护内容在发往翻译端的 JSON 外重建',()=>{
  const text='请保留 “欢迎” 和 ./组件/标题.vue，精确到 12.50%，运行 `git status`。\r\n'+
    '打开中文文件名.txt\r\n'+
    '  - 修改 fooBar 和 API_KEY_TEMPLATE 以及 https://example.org/x?y=1\n'+
    '~~~yaml\nname: 你好\n~~~\n'+
    'const x = "雪";\n{"key":"值"}\n命令是 `sed -E "s/甲/乙/g"`。'
  const d=plan(text,'en')
  assert.equal(d.slots.length,4)
  assert.equal(d.slots[1].text,'打开⟪4⟫')
  assert.doesNotMatch(JSON.stringify(d.slots),/欢迎|组件|12\.50|git status|\.txt|fooBar|example|雪|你好|sed|TEMPLATE/)
  const out=d.render(d.slots.map(({id,text})=>({id,text:'Keep '+(text.match(/⟪\d+⟫/g)||[]).join(' ')})))
  for (const v of ['“欢迎”','./组件/标题.vue','12.50%','`git status`','\r\n','中文文件名.txt','fooBar','API_KEY_TEMPLATE','https://example.org/x?y=1','~~~yaml\nname: 你好\n~~~','const x = "雪";','{"key":"值"}','`sed -E "s/甲/乙/g"`']) assert.ok(out.includes(v),v)
})
test('纯字面量、结构化片段与 diff 保持逐字一致',()=>{
  for (const text of ['`中文`','“你好”','报告.txt','C:\\测试\\文件.md','/tmp/你好.txt','{"list":["姓名",{"值":2}]}','git commit -m "修正"','name: 中文\nenabled: true','```ts\n// 原文\n```','diff --git a/a b/a\n@@ -3 +3 @@\n-原文\n+新值']) {
    const doc=plan(text,'en')
    assert.deepEqual(doc.slots,[],text)
    assert.equal(doc.render([]),text)
  }
})
test('Markdown 对齐与工具证据',()=>{
  const d=plan('## Details\n\n> Please wait.\n| Name | Value |\n|---|---|\n| trial | 1.2 |\nError: Missing file\n    at run (file.js:1)','zh')
  const out=d.render(['详情','请稍候。','⟪0⟫ 名称 ⟪1⟫ 数值 ⟪2⟫','⟪8⟫ 试验 ⟪9⟫ ⟪10⟫ ⟪11⟫'].map((text,id)=>({id,text})))
  assert.equal(out,'## 详情\n\n> 请稍候。\n| 名称 | 数值 |\n|---|---|\n| 试验 | 1.2 |\nError: Missing file\n    at run (file.js:1)')
})
test('漏段、重复编号、错序、残留、指令注入、伪造数值及否定丢失均拒绝',()=>{
  const d=plan('不要删除 12 个文件。保留 3 个文件。','en')
  const first={id:0,text:'Do not delete ⟪0⟫ files.'},last={id:1,text:'Keep ⟪1⟫ files.'}
  assert.equal(d.render([first,last]),'Do not delete 12 files. Keep 3 files.')
  for (const bad of [[first],[first,first],[last,first],[first,last,last]]) assert.throws(()=>d.render(bad))
  for (const text of ['','Do not delete.','Do not delete ⟪1⟫','Do not ⟪0⟫ ⟪0⟫','Delete ⟪0⟫ files.','Do not 删除 ⟪0⟫','Do not remove 3 or ⟪0⟫','/clear do not ⟪0⟫','!do not ⟪0⟫','Do not\n⟪0⟫','Do not ⟪0⟫\x1b']) {
    assert.throws(()=>d.render([{id:0,text},last]),undefined,text)
  }
  const out=plan('Never remove 12 files.','zh')
  assert.throws(()=>out.render([{id:0,text:'删除 ⟪0⟫ 个文件。'}]),/negation/)
})
test('隐私阻断在调用前生效',async()=>{
  for (const text of ['请检查 sk-xxxxxxxxxx','检查 Authorization: Bearer example','密码=示例','请检查 https://u:p@local/','请\u202e改','⟪4⟫']) {
    await assert.rejects(attempt(()=>assert.fail('unexpected call'),{text}),/private/)
  }
  assert.throws(()=>endpoint({...config,endpoint:'http://example.org/'}),/config/)
  assert.throws(()=>endpoint({...config,endpoint:'https://other.org/?token=x'}),/config/)
})
test('DeepSeek 参数与术语最小披露 · 完全模拟 fetch',async()=>{
  const result=await attempt((url,init)=>{
    const body=JSON.parse(init.body)
    assert.equal(url.href,config.endpoint)
    assert.equal(init.redirect,'error')
    assert.equal(body.thinking.type,'disabled')
    assert.equal(body.response_format.type,'json_object')
    assert.deepEqual(JSON.parse(body.messages[1].content).terms,[['配色','color scheme']])
    return ok(body)
  },{config:{...config,glossary:{配色:'color scheme',其他项目:'unrelated'}}})
  assert.match(result.text,/logic\. And keep/)
})
test('限流和临时错误重试封顶，不重试鉴权、截断、空响应',async()=>{
  for (const [status,count] of [[429,2],[503,2],[401,1],[400,1]]) {
    let n=0
    await assert.rejects(attempt(()=>{ n++;return new Response(null,{status}) }))
    assert.equal(n,count)
  }
  for (const data of [{},{choices:[{finish_reason:'length',message:{content:'{}'}}]},completion([])]) {
    await assert.rejects(attempt(()=>Response.json(data)),/structure/)
  }
  let n=0
  const result=await attempt((url,init)=>++n===1?new Response(null,{status:429}):ok(JSON.parse(init.body)))
  assert.equal(result.stats.calls,2)
})
test('超时与取消',async()=>{
  await assert.rejects(attempt((url,{signal})=>sleep(500,null,{signal}),{config:{...config,timeoutMs:100}}),/timeout/)
  await assert.rejects(attempt(()=>assert.fail(),{signal:AbortSignal.abort()}),/cancel/)
})
test('官方 JSON 模式正常结束却只给空格时共用两次上限，计入两次用量，绝不派发空任务',async()=>{
  const blank=(content='   ',finish_reason='stop')=>Response.json({
    choices:[{finish_reason,message:{content}}],usage:{prompt_tokens:31,completion_tokens:7}})
  const cfg={...config,model:'deepseek-flash'}
  const bodies=[]
  const value=await attempt((_url,init)=>{
    bodies.push(init.body)
    if (bodies.length===1) return blank()
    return ok(JSON.parse(init.body))
  },{config:cfg})
  assert.equal(bodies.length,2)
  assert.equal(bodies[0],bodies[1])
  assert.equal('temperature' in JSON.parse(bodies[0]),false)
  assert.equal(value.text,'Make that animation feel a bit lighter without changing the interaction logic. And keep the previous colors unchanged.')
  assert.deepEqual(value.stats,{calls:2,input:31,output:7})
  for (const [provider,first,count] of [
    [cfg,()=>blank(),2],[cfg,()=>blank('   ','length'),1],[cfg,()=>blank(''),1],
    [cfg,()=>Response.json(null),1],[cfg,()=>blank('invalid JSON'),1],
    [cfg,()=>new Response(null,{status:429}),2],
    [{...cfg,jsonMode:false},()=>blank(),1],
    [{...cfg,endpoint:'http://127.0.0.1:1/mock'},()=>blank(),1]
  ]) {
    let calls=0
    await assert.rejects(attempt(()=>++calls===1?first():blank(),{config:provider}),/structure/)
    assert.equal(calls,count)
  }
})
test('长消息分组并发上限和乱序归并',async()=>{
  let active=0,max=0
  const n=270
  const text=Array(n).fill('请稍候。').join('')
  const result=await attempt(async (url,init)=>{
    max=Math.max(max,++active)
    const body=JSON.parse(init.body)
    await sleep(JSON.parse(body.messages[1].content).items[0].id===0?25:1)
    active--
    return ok(body)
  },{text})
  assert.equal(max,2)
  assert.equal(result.text,Array(n).fill('Please wait.').join(' '))
  assert.equal(result.stats.calls,9)
})
test('本地隐藏输入仅去汉字，不补字符、不允许第二行混入',async()=>{
  const {clean}=await import('../bin/key.mjs')
  assert.equal(clean('d测u试mmy-1文2字3',false),'dummy-123')
  assert.throws(()=>clean('dummy-123',true))
  assert.throws(()=>clean('dummy\nextra',false))
})
test('抵御问句变成执行指令，避免把正反问误认为否定',()=>{
  for (const [src,en] of [
    ['能不能换个布局？','Could you try a different layout?'],
    ['要不要移除预览','Should we remove the preview?'],
    ['这个需不需要修改？','Does this need to change?'],
    ['有没有更简单的做法？','Is there a simpler way?'],
    ['那个能先不动吗？','Can we leave that alone for now?'],
    ['还有呢？','What else?'],
  ]) {
    const d=plan(src,'en')
    assert.equal(d.render([{id:0,text:en}]),en)
    assert.throws(()=>d.render([{id:0,text:'Change the layout now.'}]),/intent/)
  }
  const q=plan('保留入口，但不要删除旧文件。','en')
  assert.throws(()=>q.render([{id:0,text:'Keep the entry point but delete the old files.'}]),/negation/)
  assert.match(q.render([{id:0,text:'Keep the entry point and do not delete the old files.'}]),/do not/)
})
test('关键否定、技术字面量和长文本',()=>{
  for (const src of ['先别合并。','暂时别部署。','我没说可以发布。','我还没决定。','别直接执行。']) {
    assert.throws(()=>plan(src,'en').render([{id:0,text:'Deploy it.'}]),/negation/,src)
  }
  const d=plan('请保留 `do not`，不要删除配置。','en')
  assert.throws(()=>d.render([{id:0,text:'Save ⟪0⟫ and delete the settings.'}]),/negation/)
  assert.throws(()=>plan('请检查 s示例k-'+('xyz'.repeat(10)),'en'),/private/)
  assert.equal(plan('请保留 “菜单” 和 2.5 版。','en').slots.length,1)
})
test('相邻的汉字不能被路径吞掉，提及、隐藏文件和常见命令不外发',()=>{
  const text='能不能先把变更写进README.md？先别改 ./日志/本周.md里的记录。\n看 @组件/编辑页.tsx、.env 和 .gitignore，运行 npm run build 再 git diff --stat。'
  const doc=plan(text,'en')
  assert.deepEqual(doc.slots.map(r=>r.text),[
    '能不能先把变更写进⟪0⟫？','先别改 ⟪1⟫里的记录。','看 ⟪2⟫、⟪3⟫ 和 ⟪4⟫，运行 ⟪5⟫ 再 ⟪6⟫。'
  ])
  const output=doc.render([
    {id:0,text:'Could you first put the changes in ⟪0⟫?'},
    {id:1,text:'Do not change the entries in ⟪1⟫ yet.'},
    {id:2,text:'Check ⟪2⟫, ⟪3⟫ and ⟪4⟫, then run ⟪5⟫ followed by ⟪6⟫.'}
  ])
  for(const v of ['README.md','./日志/本周.md','@组件/编辑页.tsx','.env','.gitignore','npm run build','git diff --stat']) assert.ok(output.includes(v))
  assert.doesNotMatch(output,/能不能|记录|先别|运行/)
})
test('技术问句和名词不是命令或实际密钥',()=>{
  for (const t of ['API: 是不是应该换一个？','git status 怎么用？','如果 API Key 没设，就别连接。','估算一下 token 消耗。','    这个间距能再收一点吗？']) {
    assert.equal(plan(t,'en').slots.length,1,t)
  }
  for (const t of ['Authorization: Basic xx','api_key=notreal','token: abc','Bearer    fakeTestToken12345']) assert.throws(()=>plan(t,'zh'),/private/)
})
test('外链目标与图片保持本地，链接里的自然语言可翻译',()=>{
  const doc=plan('See [the docs](https://example.test/hidden) and ![image](private.png).','zh')
  assert.doesNotMatch(JSON.stringify(doc.slots),/example|hidden|private|image/)
  assert.equal(doc.render([{id:0,text:'请查看⟪0⟫文档⟪1⟫和⟪2⟫。'}]),'请查看[文档](https://example.test/hidden)和![image](private.png)。')
})
test('原样传递、缓存命中和拒绝路径都不读取密钥',async()=>{
  const request={config,to:'en',loadKey:()=>assert.fail('no key needed'),fetcher:()=>assert.fail('no networking')}
  const code='```js\nconst copy = "你好"\n```'
  assert.equal((await translate({...request,text:code})).text,code)
  const cached=await translate({...request,text:'再等等。',cache:{get:()=>[{id:0,text:'Wait a bit longer.'}]}})
  assert.equal(cached.hit,true)
  assert.equal((await translate({...request,text:'稍等。',readOnly:true})).miss,true)
  await assert.rejects(translate({...request,text:'密码=示例'}),/private/)
  await assert.rejects(translate({...request,text:'稍等。',signal:AbortSignal.abort()}),/cancel/)
})
test('多重引用或缩进的异常粘贴不能卡住分段器',async()=>{
  // The separate worker gives us a hard deadline even if a regexp regresses.
  const {Worker}=await import('node:worker_threads')
  const target=new URL('../mod/core/document.mjs',import.meta.url)
  const code=`
    import {parentPort} from 'node:worker_threads'
    import {plan} from '${target.href}'
    for (const text of ['token'+' '.repeat(1500)+'消耗？','> '.repeat(100)+'请检查。']) {
      if (plan(text,'en').slots.length!==1) throw Error('prose lost')
    }
    parentPort.postMessage('passed')`
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)))
  try {
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('segmentation timeout')),2500)
      worker.once('error',err=>{clearTimeout(timer);reject(err)})
      worker.once('message',msg=>{clearTimeout(timer);msg==='passed'?resolve():reject(Error('worker failure'))})
    })
  } finally {await worker.terminate()}
})
test('无空格的重命名和中文相对路径保留动词、目录与问句',()=>{
  for(const [src,slots,translation,expected] of [
    ['能不能把报告.md改成说明.md？','能不能把⟪0⟫改成⟪1⟫？','Can we rename ⟪0⟫ to ⟪1⟫?','Can we rename 报告.md to 说明.md?'],
    ['不要删除项目/文档.md','不要删除⟪0⟫','Do not delete ⟪0⟫.','Do not delete 项目/文档.md.'],
    ['把草稿/主题.css里的旧颜色换一下','把⟪0⟫里的旧颜色换一下','Change the old colors in ⟪0⟫.','Change the old colors in 草稿/主题.css.'],
    ['git status怎么用？','⟪0⟫怎么用？','How do I use ⟪0⟫?','How do I use git status?'],
    ['把标题换成‘你好’','把标题换成⟪0⟫','Change the title to ⟪0⟫.','Change the title to ‘你好’.'],
    ['请打开/tmp/说明.md。','请打开⟪0⟫。','Open ⟪0⟫, please.','Open /tmp/说明.md, please.'],
    ['不要动.env','不要动⟪0⟫','Leave ⟪0⟫ alone.','Leave .env alone.']
  ]) {
    const doc=plan(src,'en')
    assert.deepEqual(doc.slots,[{id:0,text:slots}],src)
    assert.equal(doc.render([{id:0,text:translation}]),expected)
  }
})
test('口述改名的两个文件名分别回填，重命名动作必须送译',()=>{
  const doc=plan('能不能把草稿/片头.md改名为片尾.md？先别真的改。','en')
  assert.deepEqual(doc.slots,[{id:0,text:'能不能把⟪0⟫改名为⟪1⟫？'},{id:1,text:'先别真的改。'}])
  assert.equal(doc.render([{id:0,text:'Can you rename ⟪0⟫ to ⟪1⟫?'},{id:1,text:"Don't actually change it yet."}]),
    "Can you rename 草稿/片头.md to 片尾.md? Don't actually change it yet.")
  assert.throws(()=>doc.render([{id:0,text:'Can you rename ⟪1⟫ to ⟪0⟫?'},{id:1,text:"Don't change it."}]),/literal/)
})
test('口述中的同意是条件，不能偷换成承诺、其他人的确认或已执行的回退',()=>{
  const a=plan('先告诉我打算怎么测，我同意之后再开始改。','en')
  const b=plan('不对，撤回的是我上条说的间距，字号还是按更早那版。','en')
  for(const text of ["Show me how you plan to test it first, and I'll agree before you start making changes.",
    'Change it once you approve.','I already approved the plan. Start changing it.','Go ahead now.']) {
    assert.throws(()=>a.render([{id:0,text}]),/approval/,text)
  }
  for(const text of ['Explain the tests, then start making changes only after I agree.',
    'Show me the tests first, and wait for my approval before making changes.']) {
    assert.equal(a.render([{id:0,text}]),text)
  }
  assert.throws(()=>b.render([{id:0,text:'No, what was reverted is the spacing I mentioned in my last message.'}]),/retraction/)
  assert.match(b.render([{id:0,text:'No, I take back my last request about spacing. Keep the earlier font size.'}]),/take back/)
  assert.throws(()=>plan('能否修改？','en').render([{id:0,text:'Do it now.'}]),/intent/)
})
test('中文回复去掉英文句间单个空格，同时保留 Markdown 换行和代码缩进',()=>{
  const d=plan('The first check passed. The draft is safe.  \n    doTest();\nNext step.','zh')
  const out=d.render(['首次检查通过。','草稿安全。','下一步。'].map((text,id)=>({id,text})))
  assert.equal(out,'首次检查通过。草稿安全。  \n    doTest();\n下一步。')
})
test('时间和授权主体互换不放行，同时接受自然的批准条件',()=>{
  const submit=to=>plan('我同意之后再发布。','en').render([{id:0,text:to}])
  for(const text of ['Publish before I approve.','Before I approve, go ahead and publish.',
    'You may publish after you approve.', 'I will approve before you publish.']) {
    assert.throws(()=>submit(text),/approval/,text)
  }
  for(const text of ['Do not publish before I approve.','Wait for me to approve it before publishing.',
    'Only publish after I approve.','I must approve before you publish.']) {
    assert.equal(submit(text),text)
  }
  const no=plan('超时不等于我同意。','en')
  for(const text of ['A timeout means I agree.', 'No response means approval.']) {
    assert.throws(()=>no.render([{id:0,text}]),/approval/)
  }
  assert.equal(no.render([{id:0,text:'A timeout is not my consent.'}]),'A timeout is not my consent.')
})
test('不能静默清空表格、吞掉可点击文字或在译文里插入资源链接',()=>{
  const table=plan('| Item | State |','zh')
  for(const text of ['⟪0⟫ 项目 ⟪1⟫ ⟪2⟫','⟪0⟫ ⟪1⟫ 状态 ⟪2⟫']) {
    assert.throws(()=>table.render([{id:0,text}]),/literal/)
  }
  const link=plan('Choose [the safe option](./safe).','zh')
  assert.throws(()=>link.render([{id:0,text:'请选择⟪0⟫⟪1⟫。'}]),/literal/)
  assert.equal(link.render([{id:0,text:'请选择⟪0⟫安全选项⟪1⟫。'}]),'请选择[安全选项](./safe)。')
  for(const text of ['详情 ![图](file:///hidden)','查看 [拷贝](secret.md)','请去 www.example.test。']) {
    assert.throws(()=>plan('Show the details.','zh').render([{id:0,text}]),/literal/)
  }
})
test('英文回复中散落的中文专名和目标文案在本地原样回填',()=>{
  const d=plan('Do not delete 报告 now. Keep the label 返回 unchanged.','zh')
  assert.deepEqual(d.slots.map(x=>x.text),['Do not delete ⟪0⟫ now.','Keep the label ⟪1⟫ unchanged.'])
  assert.equal(d.render([{id:0,text:'现在不要删除⟪0⟫。'},{id:1,text:'标签⟪1⟫保持原样。'}]),'现在不要删除报告。标签返回保持原样。')
  assert.equal(plan('按钮的 hover 和 focus ring 不能动。','zh').slots.length,0)
  const name=plan('请检查 Captrator 的热词。','en')
  assert.equal(name.slots[0].text,'请检查 ⟪0⟫ 的热词。')
  assert.equal(name.render([{id:0,text:'Check the hotwords in ⟪0⟫.'}]),'Check the hotwords in Captrator.')
})

test('对话夹带的结构值在本地逐字重建，翻译端看不见字段与具体值',async()=>{
  const values=[
    '{"名称":"菜单","items":[{"字段":"值"}],"odd":"}]}"}',
    '[{"页码":123},["}","原稿",3]]',
    String.raw`/^开始\s+([0-9]+)结束$/gi`,
    'foo?.bar(nested(")"), true)',
    'title="确定"',
    'prompt = “菜单”',
    'https://example.test/guide/(原文)',
    'test.person+ui@example.test',
    '1e-3','≤ 3.14159E+04','−１２.５０％','0xFF12'
  ]
  const source=values.map(x=>'检查 '+x+'。').join('\n')
  const result=await translate({text:source,to:'en',config,key:'fixture',fetcher:async(url,init)=>{
    const {items}=JSON.parse(JSON.parse(init.body).messages[1].content)
    assert.deepEqual(items,values.map((_,i)=>({id:i,text:'检查 ⟪'+i+'⟫。'})))
    return Response.json(completion(items.map(({id})=>({id,text:'Check ⟪'+id+'⟫.'}))))
  }})
  assert.equal(result.text,values.map(x=>'Check '+x+'.').join('\n'))
  assert.throws(()=>plan('检查 10 个。','en').render([{id:0,text:'Check ⟪0⟫ and ２０ things.'}]),/literal/)
})
test('有缩进的 YAML 列表和标量受保护，相邻对话仍可送译',()=>{
  const yaml='name: 确定\nbuttons:\n  - 取消\n  - 登录\n  - page:\n      title: 导航\nnotes: |-\n  先别改。\n\n  保持空行。'
  const d=plan('检查下面的配置。\n'+yaml+'\n然后解释。','en')
  assert.deepEqual(d.slots.map(x=>x.text),['检查下面的配置。','然后解释。'])
  assert.equal(d.render([{id:0,text:'Check this configuration.'},{id:1,text:'Then explain.'}]),
    'Check this configuration.\n'+yaml+'\nThen explain.')
  assert.equal(plan('git status 看下为什么失败？','en').slots[0].text,'⟪0⟫ 看下为什么失败？')
  assert.deepEqual(plan('git commit -m "不要删除中文"','en').slots,[])
  assert.equal(plan('prompt = “菜单” 保留，别改。','en').slots[0].text,'⟪0⟫ 保留，别改。')
})

test('口述没有引号时，仅在界面目标和原样要求都明确时锁定文案',()=>{
  const examples=[
    ['把空状态的文案改成今天没有课程，这几个字原样保留。','今天没有课程'],
    ['把 空状态 文案改为 暂无记录，不要翻译这四个字。','暂无记录'],
    ['按钮改成 明天再说，原样保留中文。','明天再说']
  ]
  for(const [src,value] of examples) {
    const d=plan(src,'en')
    assert.ok(!d.slots[0].text.includes(value))
    assert.equal(d.render([{id:0,text:'Change the label to ⟪0⟫, and keep it in Chinese.'}]),
      'Change the label to '+value+', and keep it in Chinese.')
    assert.throws(()=>d.render([{id:0,text:'Change the label to something else.'}]),/literal/)
  }
  const normal='标题改成再轻一点，现有逻辑不动。'
  assert.equal(plan(normal,'en').slots[0].text,normal)
  const letters=plan('这个 A P I 返回的是空对象吗','en')
  assert.equal(letters.render([{id:0,text:'Does this ⟪0⟫ return an empty object?'}]),'Does this A P I return an empty object?')
})
test('保留文件引用、完整版本和命令，口述中文目录与文案的操作必须送译',()=>{
  for(const [source,slot,example,expected] of [
    ['中文目录/实验/临时草稿.md放到归档目录/终稿.md。','⟪0⟫放到⟪1⟫。','Move ⟪0⟫ to ⟪1⟫.','Move 中文目录/实验/临时草稿.md to 归档目录/终稿.md.'],
    ['只检查 @草图.md 里那段说明。','只检查 ⟪0⟫ 里那段说明。','Only check the explanation in ⟪0⟫.','Only check the explanation in @草图.md.'],
    ['请看 @"我的 案例.md"。','请看 ⟪0⟫。','Look at ⟪0⟫.','Look at @"我的 案例.md".'],
    ['只看 file:///mnt/e/临时/草稿.txt。','只看 ⟪0⟫。','Only examine ⟪0⟫.','Only examine file:///mnt/e/临时/草稿.txt.'],
    ['请比较 v1.2.0-alpha+build.5 和 0.12.0-beta 的区别。','请比较 ⟪0⟫ 和 ⟪1⟫ 的区别。','Compare ⟪0⟫ and ⟪1⟫.','Compare v1.2.0-alpha+build.5 and 0.12.0-beta.'],
    ['把标题改成未命名，这三个字不要译成英文。','把标题改成⟪0⟫，这三个字不要译成英文。','Set the title to ⟪0⟫, do not translate it.','Set the title to 未命名, do not translate it.'],
    ['新建一个叫实验结果的文件夹。','新建一个叫⟪0⟫的文件夹。','Create a folder called ⟪0⟫.','Create a folder called 实验结果.'],
    ['别执行 git reset --hard HEAD~1。','别执行 ⟪0⟫。','Do not run ⟪0⟫.','Do not run git reset --hard HEAD~1.'],
    ['请解释 rm -rf ./build。','请解释 ⟪0⟫ ⟪1⟫。','Explain ⟪0⟫ ⟪1⟫.','Explain rm -rf ./build.'],
    ['检查 curl -X POST https://example.test/foo。','检查 ⟪0⟫ ⟪1⟫。','Check ⟪0⟫ ⟪1⟫.','Check curl -X POST https://example.test/foo.']
  ]) {
    const doc=plan(source,'en')
    assert.deepEqual(doc.slots,[{id:0,text:slot}],source)
    assert.equal(doc.render([{id:0,text:example}]),expected)
  }
})
