import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {inspect,compare} from '../bench/contract.mjs'
import {versions} from '../mod/runtime.mjs'

const root=new URL('../mod/',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')
test('Mods 宿主方法只用直接调用语法，禁止把 $.process 赋给其他变量',()=>{
  const modules=['core/context.mjs',...readdirSync(new URL('hooks/',root)).filter(name=>name.endsWith('.mjs')).map(name=>'hooks/'+name)]
  const captured=/\$\.(?:process|clock|ui|session|command|prompt)\b(?!\.\w+\s*\()/
  assert.match('const handle=$.process',captured)
  for (const file of modules) {
    const code=read(file).replace(/^\s*\/\/.*$/gm,'')
    assert.doesNotMatch(code,captured,file)
    assert.doesNotMatch(code,/from ['"]node:/,file)
  }
})
test('实验室的副本包含每个插件模块，语料工具和外部评测均不进入插件',()=>{
  const cage=read('../lab/cage.py')
  const files=readdirSync(root,{recursive:true,withFileTypes:true})
  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith('.mjs')) continue
    const src=read(file.parentPath+'/'+file.name)
    assert.doesNotMatch(src,/from ['"][^'"]*(?:bench|tests)\//)
    assert.ok(cage.includes(file.name),file.name+' missing from lab')
  }
})

const evidence=JSON.parse(read('../docs/evidence/types.json'))
test('接口摘要涵盖所有当前渲染点，公开类型不能自行扩大客户端名单',()=>{
  assert.ok(versions.includes(evidence.version))
  assert.deepEqual(versions,[evidence.version,evidence.comparison.version])
  for (const [name,checks] of [
    ['native',['PASS answer value Blue','PASS two English queued_command','PASS native compact','PASS no saved or cancelled edit']],
    ['surfaces',['PASS Alt+Z/X','PASS Alt+C','PASS confirmed F9 follow-up']]
  ]) {
    const log=read('../docs/evidence/'+name+'-v05.txt')
    assert.ok(log.includes('Verified separate client copy b4867406bbf4053e'))
    assert.equal(log.match(/PASS uid=2000 PID=1/g)?.length,2)
    assert.doesNotMatch(log,/FAIL|Traceback/)
    for (const check of checks) assert.ok(log.includes(check),check)
  }
  const modules=read('hooks/register.mjs')+read('hooks/surfaces.mjs')
  const components=[...modules.matchAll(/on\('ui.render',\{component:'(\w+)'/g)].map(m=>'ui.'+m[1])
  assert.deepEqual(components.sort(),Object.keys(evidence.shapes).filter(x=>x.startsWith('ui.')).sort())
  const updated={shapes:{...evidence.shapes,...evidence.comparison.fingerprints}}
  assert.deepEqual(compare(evidence,updated),evidence.comparison.changed)
  for (const sha of [evidence.file,evidence.comparison.file,...Object.values(evidence.shapes)])
    assert.match(sha,/^[a-f0-9]{64}$/)
})
test('静态核对能识别正文、提交拒绝和界面字段的变化，缺失声明报错，不解释源码',()=>{
  const names=Object.keys(evidence.shapes)
  const fields=names.filter(x=>x.startsWith('ui.')).map(k=>'      '+k.slice(3)+': {\n          text: string;\n      };')
  const types=names.filter(x=>!x.startsWith('ui.')).map(k=>'  export type '+k+' = {\n      ok: boolean;\n  };')
  const base=[...types,'  export type RenderPropsOf = {',...fields,'  };'].join('\n')
  const snapshot=inspect(base)
  assert.deepEqual(compare(snapshot,inspect(base.replaceAll('\n','\r\n')+'\n/* harmless */')),[])
  assert.deepEqual(compare(snapshot,inspect(base.replace('Spinner: {','Spinner: { mode: string;'))),['ui.Spinner'])
  assert.deepEqual(compare(snapshot,inspect(base.replace('PromptSubmitResult = {','PromptSubmitResult = { drop: string;'))),
    ['PromptSubmitResult'])
  assert.throws(()=>inspect(base.replace('Ask: {','Other: {')),/missing Ask/)
  assert.throws(()=>inspect('not a declaration'),/missing RenderPropsOf/)
  assert.throws(()=>inspect(base.slice(0,-4)),/unterminated RenderPropsOf/)
})
