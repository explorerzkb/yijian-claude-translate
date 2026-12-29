import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {plan} from '../mod/core/document.mjs'
import {translate} from '../mod/core/provider.mjs'
import {lab,host,completion} from './lab.mjs'
import {children} from './pipe.mjs'

const first='I checked the entire project.'
const translated='我检查了整个项目。'
const last='The rest of the tests passed.'
const body=first+'\n\n'+last
const items=[{id:0,text:translated},{id:1,text:'其余测试全部通过了。'}]
const result=items.map(v=>v.text).join('\n\n')
test('只在完整段落间停顿，不拆一行、表格、围栏和引用字面量',()=>{
  for(const gap of ['\n',' ','\n> ','\n- '])
    assert.equal(plan(first+gap+last,'zh').head(items.slice(0,1)),undefined)
  for(const gap of ['\n\n','\r\n\r\n','\n   \n']){
    const doc=plan(first+gap+last,'zh')
    assert.equal(doc.head(items.slice(0,1)),translated)
    assert.equal(doc.render(items),translated+gap+items[1].text)
    assert.throws(()=>doc.render(items.slice(0,1)),/structure/)
  }
  const fence='\n```js\n// example\n\nconst x="示例";\n```'
  assert.equal(plan(first+fence+'\n'+last,'zh').head(items.slice(0,1)),undefined)
  assert.equal(plan(first+fence+'\n\n'+last,'zh').head(items.slice(0,1)),translated+fence)
  const mixed=plan(first+'\n\n| Name | Value |\n| --- | --- |\n| page | pairs |\n\n'+last,'zh')
  assert.equal(mixed.head([...items]),translated)
  const bad=plan('Do not remove `item`.\n\n'+last,'zh')
  assert.throws(()=>bad.head([{id:0,text:'请不要删除这个项目。'}]),/literal/)
  assert.throws(()=>bad.head([{id:0,text:'请立即删除⟪0⟫。'}]),/negation/)
  assert.equal(plan('请查项目。\n\n继续测试。','en').head([{id:0,text:'Test the first sentence.'}]),undefined)
})

test('先完成尾批不会越序展示。中译英和单批不发中间事件',async()=>{
  for(const [text,to,source,batchSize,count] of [
    [body,'zh',items,25,1],[body,'zh',items,200,0],
    [result,'en',[{id:0,text:first},{id:1,text:last}],5,0]
  ]){
    const seen=[]
    const config={endpoint:'http://127.0.0.1:1/mock',model:'fake',batchSize}
    const answer=await translate({text,to,config,onHead:t=>seen.push(t),fetcher:async(_,req)=>{
      const group=JSON.parse(JSON.parse(req.body).messages[1].content).items
      if (group[0].id===0) await pause(50)
      else assert.equal(seen.length,0)
      return Response.json(completion(group.map(({id})=>source[id])))
    }})
    assert.equal(answer.text,to==='zh'?result:body)
    assert.deepEqual(seen,count?[translated]:[])
  }
})
test('后半段破损时完整回退。重试仅刷新显示，成功后才写入完整译文',async t=>{
  const l=await lab(),pipe=children(l,{fragment:2})
  let release,calls=0,fault=true
  const server=createServer(async(req,res)=>{
    calls++
    let payload=''
    for await(const part of req) payload+=part
    const id=JSON.parse(JSON.parse(payload).messages[1].content).items[0].id
    if(id===1 && fault) await new Promise(go=>{release=go})
    res.end(JSON.stringify(completion(id===1 && fault?[]:[items[id]])))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  l.configure({endpoint:'http://127.0.0.1:'+server.address().port+'/mock',batchSize:25})
  t.after(async()=>{release?.();await pipe.closeAll();server.closeAllConnections();server.close();await l.close()})
  const h=await host(l,{processApi:pipe.api})
  const row='pending-paragraph'
  const read=async()=>(await h.render(row,body)).text
  const wait=async f=>{
    for (let n=0;n<300;n++){if(await f())return;await pause(10)}
    assert.fail('render timeout')
  }
  const other=async()=>{
    const copy=await host(l,{processApi:pipe.api})
    await copy.render(row,body)
    await wait(()=>pipe.all.size===2)
    // A session restored in another terminal must see either the full
    // original or the full translation. The checked prefix is memory only.
    return copy
  }
  await h.append(row,body)
  assert.equal(await read(),'…')
  await wait(async()=>(await read()).includes('后文翻译中'))
  assert.ok((await read()).startsWith(translated))
  assert.equal(calls,2)
  const copy=await other()
  await pause(180)
  assert.equal((await copy.render(row,body)).text,body)
  await copy.fire('session.end',{})
  await wait(()=>pipe.all.size===1)
  release()
  await wait(async()=>(await read()).startsWith('〔原文 · '))
  assert.ok((await read()).endsWith(body))
  assert.ok(!(await read()).includes(translated))
  fault=false
  await h.command('retry')
  await wait(async()=>await read()===result)
  assert.equal(h.sent.length,0)
  assert.equal(calls,4)
  const restored=await other()
  await wait(async()=>(await restored.render(row,body)).text===result)
  assert.equal(calls,4)
  await h.fire('session.end',{})
  await restored.fire('session.end',{})
})
