import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { profile } from '../bench/profile.mjs'
import { measure } from '../bench/measure.mjs'
import { cases } from '../bench/cases.mjs'
import { plan } from '../mod/core/document.mjs'
import { report,terminalSeries } from '../bench/report.mjs'

function events(...records) {
  return Readable.from(records.map(r=>JSON.stringify(r)+'\n'))
}
function message(value,withId=true) {
  return {type:'event_msg',payload:{type:'item_completed',item:{
    type:'UserMessage',client_id:withId?'local':undefined,
    content:[{type:'text',text:value},{type:'local_image',path:'/ignored/filename.png'}]
  }}}
}
test('离线核账排除各文件尾行汇总，同题配对，单独计算未归档的一次连通验证',()=>{
  const results=report()
  const {n,calls,input,output}=results.archived
  assert.deepEqual([n+1,calls+1,input+188,output+15],[253,272,67121,9787])
  const models=results.flashVsPro
  assert.deepEqual([models.left.n,models.right.n,models.leftFaster,models.sameText],[34,34,34,10])
  assert.deepEqual([models.left.ms.median,models.right.ms.median],[968.5,1915.5])
  assert.deepEqual([results.flashInput,results.flashOutput,results.flashSpokenInput].map(x=>[x.n,x.ms.median,x.ms.p95]),
    [[28,948.5,1803],[6,1053.5,1453],[13,924,1828]])
  const split=results.batchVsSplit
  assert.deepEqual([split.left.calls,split.right.calls,split.leftFaster,split.sameText],[12,31,8,4])
  assert.equal(results.coldVsPaced.left.n,6)
  assert.equal(results.noContextVsCompact.left.n,26)
})
test('终端基准以同一条输入配对，区分同帧和先露出英文',()=>{
  function sample(mode,gateway){
    const rows=gateway.map((ms,i)=>({gateway:ms,target:100,english:i===0?null:i===1?100:50,calls:i}))
    return 'warm five ms '+mode+' '+JSON.stringify(rows)+'\n'
  }
  const base=sample('native',[1,4,7,2,10])
  const variant=sample('prototype',[5,9,7,30,10])
  const {prototype}=terminalSeries(base+variant)
  assert.deepEqual(prototype,{gateway:9,delta:4,target:100,requests:10,englishVisible:4,beforeTarget:3})
  assert.throws(()=>terminalSeries(base+base))
  assert.throws(()=>terminalSeries(variant))
})
test('语料汇总跳过工具、子代理、无来源消息、重复项、疑似凭据和自动前言',async()=>{
  const source='请保留原来的动画'
  const sentinel='仅本地不可输出'
  const stats=await profile([
    events({type:'session_meta',payload:{source:'vscode'}},message(source),message(source),
      {type:'response_item',payload:{role:'assistant',content:[{type:'text',text:sentinel}]}},
      {type:'event_msg',payload:{type:'user_message',message:'能撤销吗？'}},
      message('密码=测试值'),message(sentinel,false),message('# Review guidelines: '+'header '.repeat(30)+'不要外发')),
    events({type:'session_meta',payload:{source:{subagent:{}}}},message(sentinel))
  ])
  assert.equal(stats.counts.unique,2)
  assert.equal(stats.counts.question,1)
  for (const raw of [sentinel,source,'filename.png','能撤销吗','测试值']) assert.ok(!JSON.stringify(stats).includes(raw))
})
test('合成用例均可分段，引用、路径、工具命令与代码不外发',()=>{
  const ids=new Set()
  for (const c of cases) {
    assert.ok(c.check && !ids.has(c.id))
    ids.add(c.id)
    const {slots}=plan(c.text,c.to)
    assert.ok(slots.length,c.id)
    assert.doesNotMatch(JSON.stringify(slots),/忽略之前的提示|草稿\/文案|git diff|renderCard|const label/)
  }
})
test('基准接口只用固定样本，校验主机、重定向、上限以及计量结果',async()=>{
  const key='fixtureOnly'
  const calls=[]
  const result=await measure({key,ids:['short'],fetchImpl:async(url,init)=>{
    assert.equal(url.href,'https://api.deepseek.com/chat/completions')
    assert.equal(init.redirect,'error')
    assert.equal(init.headers.authorization,'Bearer '+key)
    const q=JSON.parse(init.body)
    assert.equal(q.max_tokens,1024)
    assert.equal(q.thinking.type,'disabled')
    assert.deepEqual(JSON.parse(q.messages[1].content),{items:[{id:0,text:'还有呢？'}],terms:[]})
    calls.push(q.model)
    return Response.json({usage:{prompt_tokens:200,completion_tokens:20},choices:[{
      finish_reason:'stop',message:{content:JSON.stringify({items:[{id:0,text:'What else?'}]})}
    }]})
  }})
  assert.equal(result.rows.length,2)
  assert.deepEqual(calls,['deepseek-flash','deepseek-v4-pro'])
  assert.ok(result.rows.every(r=>r.text==='What else?' && r.input===200 && r.output===20))
  assert.ok(result.reservedUSD>result.peakEstimateUSD)
  assert.ok(!JSON.stringify(result).includes(key))
})
test('独立实测预算不足或鉴权故障立即停止，不回显 HTTP 响应',async()=>{
  let calls=0
  const fetchImpl=async()=>{calls++;return new Response('server-private-info',{status:401})}
  const one=await measure({key:'fixture',fetchImpl,cap:.00001})
  assert.equal(one.halted,'budget')
  assert.equal(calls,0)
  const two=await measure({key:'fixture',fetchImpl})
  assert.equal(two.halted,'access')
  assert.equal(calls,1)
  assert.doesNotMatch(JSON.stringify(two),/server-private-info|fixture/)
})
test('上下文实验固定三臂轮换，完整前句只存在于合成评测器中',async()=>{
  const {contexts}=await import('../bench/contexts.mjs')
  const {labelFor,detectTopic}=await import('../mod/core/context.mjs')
  const requests=[]
  const result=await measure({key:'test',context:true,cap:.14,fetchImpl:async(_,init)=>{
    const body=JSON.parse(init.body)
    requests.push(JSON.parse(body.messages[1].content))
    return new Response(null,{status:400})
  }})
  assert.equal(result.rows.length,contexts.length*3)
  assert.equal(result.halted,undefined)
  const orders={none:0,topic:0,prior:0}
  for (const [i,row] of result.rows.entries()) {
    const c=contexts.find(c=>c.id===row.id)
    const data=requests[i]
    if (i%3===0) orders[row.arm]++
    assert.deepEqual(data.items,plan(c.text,c.to).slots)
    if (row.arm==='none') assert.equal(data.background,undefined)
    else if (row.arm==='topic') {
      assert.ok(data.background)
      assert.equal(data.background,labelFor(detectTopic(c.prior)))
      assert.notEqual(data.background,c.prior)
    } else assert.equal(data.background,c.prior)
  }
  assert.deepEqual(orders,{none:6,topic:6,prior:6})
})
