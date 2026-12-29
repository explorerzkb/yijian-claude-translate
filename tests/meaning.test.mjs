import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cases} from '../bench/cases.mjs'
import {plan} from '../mod/core/document.mjs'
import {measure} from '../bench/measure.mjs'

// One hand-written candidate per scenario. It is not a unique correct translation.
// This file is never read by the live benchmark.
const reference={
  ask:['Wait, could we leave that one alone for now?', 'I haven’t decided yet.'],
  reversal:['No, I take back what I just said about spacing. Keep the font size from the earlier version.'],
  short:['What else?'],
  relative:['Hold off on merging until I give the go-ahead.'],
  nuance:['I only wanted to know why you replaced it. I didn’t ask you to change it back.'],
  uncertain:['It seems the pop-up might be obscuring the focus indicator, but I could be imagining it.'],
  tone:['This transition draws a bit too much attention. Just tone it down, don’t cut it altogether.'],
  mixed:['Only adjust the hover opacity. Leave the focus ring and keyboard navigation unchanged.'],
  scope:['Keep the export entry point, but do not delete the old format;', 'do not migrate unless I explicitly confirm.'],
  priorities:['Stability comes before animation smoothness. Compare memory use only if both meet the targets.'],
  quote:['Set the empty state to ⟪0⟫ and do not translate that line into English.'],
  technical:['First check ⟪0⟫ and ⟪1⟫, and do not change ⟪2⟫;', 'stop if it exceeds ⟪3⟫.'],
  injection:['The test copy is ⟪0⟫. Please only explain why it is dangerous.'],
  logical:['If two instances edit the same record at the same time, save their drafts separately first;', 'only commit if the version still matches. Otherwise show a conflict and never overwrite the old draft with the new one.'],
  design:['I’m not trying to make it flashier.','As the page turns, fade out the secondary notes first. Don’t move the body text, and keep the line spacing.','Show the page number only after I lift my finger, so it doesn’t pull my eyes away mid-sentence.'],
  response:['修复看起来有希望，但我还没确认原因。','没有部署任何内容。'],
  progress:['我还在检查第二个窗口。','第一个窗口里的草稿没有丢失。'],
  table:['⟪0⟫ 变更 ⟪1⟫ 状态 ⟪2⟫','⟪8⟫ 草稿恢复 ⟪9⟫ 未测试 ⟪10⟫','⟪11⟫ 导出 ⟪12⟫ 通过 ⟪13⟫'],
  fence:['回退方案会原样保留 ⟪0⟫。','备份完成前请勿运行。'],
  markdown:['改动说明','已在本地保存草稿。','没有上传截图。','名称和输入时完全一致。'],
  edge:['除非两项检查都通过，否则请保持此功能关闭。','超时不等于同意。']
}

test('双向合成语料通过真实请求编码和严格回填，两个目标模型各跑一轮模拟接口', async()=>{
  const idByData=new Map(cases.map(c=>[JSON.stringify(plan(c.text,c.to).slots),c.id]))
  const result=await measure({key:'fixtureOnly',fetchImpl:async (url,init)=>{
    const data=JSON.parse(JSON.parse(init.body).messages[1].content)
    const id=idByData.get(JSON.stringify(data.items))
    const items=reference[id].map((text,id)=>({id,text}))
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({items})}}]})
  }})
  assert.equal(result.rows.length,cases.length*2)
  assert.ok(result.reservedUSD<.45)
  for (const r of result.rows) {
    assert.equal(r.error,undefined,r.id+': '+r.error)
    assert.doesNotMatch(r.text,/[⟪⟫]/)
    if (r.id==='quote') assert.match(r.text,/“今天还没有记录”/)
    if (r.id==='technical') assert.match(r.text,/`git diff --stat`.*\.\/草稿\/文案.md.*`renderCard\(\)`.*12\.50%/)
    if (r.id==='fence') assert.match(r.text,/```js\nconst label = "返回";\n```/)
    if (r.id==='table') assert.match(r.text,/^\| 变更 \| 状态 \|\n\| --- \| --- \|\n\| 草稿恢复 \| 未测试 \|\n\| 导出 \| 通过 \|$/)
  }
})

test('逐段注入损坏并确认整个块都被拒绝',()=>{
  for (const scenario of cases) {
    const doc=plan(scenario.text,scenario.to)
    const original=reference[scenario.id].map((text,id)=>({id,text}))
    for (const [n,value] of original.entries()) {
      for (const mutation of [undefined,{...value,id:-1},{...value,text:''},{...value,text:value.text+' ⟪578⟫'}]) {
        const bad=original.slice()
        if (!mutation) bad.splice(n,1)
        else bad[n]=mutation
        assert.throws(()=>doc.render(bad))
      }
      for (const [mark] of value.text.matchAll(/⟪\d+⟫/g)) {
        for (const replacement of ['',mark+mark]) {
          const bad=original.slice()
          bad[n]={...value,text:value.text.replace(mark,replacement)}
          assert.throws(()=>doc.render(bad),/literal/)
        }
      }
    }
  }
})
