import {test} from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../mod/core/document.mjs'
import {conflict} from '../mod/core/intent.mjs'

const negative=[
  ['en','不要删除旧文件。',"Don't delete the new file.","Don't delete the old file."],
  ['en','只改左边的按钮。','Only change the button on the right.','Only change the button on the left.'],
  ['en','至少留 3 份备份。','Keep at most ⟪0⟫ backups.','Keep no fewer than ⟪0⟫ backups.'],
  ['en','只有两项都通过才能发布。','Publish it.','Publish only when both checks have passed.'],
  ['en','除非测试通过，否则不要上线。','Do not deploy unless the tests fail.','Do not deploy unless the tests pass.'],
  ['en','只是问能不能发布，没有让你执行。','You can publish without waiting.',"I was just asking whether it could be released, not telling you to execute it."],
  ['zh','No files were deleted.','删除了文件。','没有删除任何文件。'],
  ['zh','The build failed.','构建已通过。','构建失败了。'],
  ['zh','I did not change the code.','修改了代码，没有问题。','我没有修改代码。'],
  ['zh','The tests passed.','测试失败了。','测试已通过。'],
  ['zh','Can I delete the branch?','我会删除分支。','我可以删除这个分支吗？'],
  ['zh','Do not proceed before I approve.','我批准后不要继续。','等我批准后再继续。'],
  ['zh','A timeout is not approval.','超时意味着同意。','超时并不表示同意。']
]
for(const [to,src,bad,good] of negative) test('成对反例 · '+src,()=>{
  const d=plan(src,to)
  assert.equal(d.slots.length,1)
  const render=text=>d.render([{id:0,text}])
  assert.throws(()=>render(bad),/direction|condition|approval|negation|intent|status/)
  assert.equal(render(good),good.replace('⟪0⟫','3'))
})

test('双向明确对立词仅拦截相反方向，保留比较、否定和可能有多个含义的词',()=>{
  const examples=[
    ['en','最多运行三次。','Run it at least three times.',true],
    ['zh','Keep at least three copies.','最多保留三份。',true],
    ['en','右侧的卡片。','The card on the left.',true],
    ['zh','Use the older file.','使用新版文件。',true],
    ['en','不要用新文件覆盖旧文件。',"Don't overwrite the old file with the new one.",false],
    ['zh','The old tests failed but the new tests passed.','旧测试失败了，新测试通过了。',false],
    ['zh','I left the right side alone.','我保留了右侧的原样。',false],
    ['zh','The build did not fail.','构建没有失败。',false],
    ['zh','The tests never passed.','测试一直没通过。',false],
    ['zh','The change failed to pass the check.','改动没有通过检查。',false],
    ['en','只有两个人在等，才过了几分钟。','Only two people are waiting, and only a few minutes have passed.',false],
    ['en','我只是问能不能继续，没让你执行。',"I only asked whether we could continue. I didn't tell you to do it.",false],
    ['zh','Can I make this change?','是否可以这样改？',false]
  ]
  for(const [to,src,out,block] of examples) assert.equal(!!conflict(src,out,to),block,src)
})

test('归档的 68 条独立合成结果整段复核，不把输出当成逐段 API 原件',async()=>{
  const {readFileSync}=await import('node:fs')
  const {cases}=await import('../bench/cases.mjs')
  const {spoken}=await import('../bench/spoken.mjs')
  let count=0
  for(const [name,samples] of [['general',cases],['speech',spoken]]) {
    const file=new URL('../docs/synthetic/'+name+'-after.jsonl',import.meta.url)
    for(const raw of readFileSync(file,'utf8').trim().split('\n')) {
      const row=JSON.parse(raw)
      if (!row.id) continue
      const src=samples.find(s=>s.id===row.id)
      assert.ok(src && row.text)
      assert.equal(conflict(src.text,row.text,src.to),undefined,row.id+' '+row.model)
      count++
    }
  }
  assert.equal(count,68)
})
