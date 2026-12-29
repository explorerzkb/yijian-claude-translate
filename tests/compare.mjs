// Optional. Only reads the four inspected, hash-pinned public sources.
// No provider, plugin dependency, installer, subprocess or CC code runs here.
import fs from 'node:fs'
import vm from 'node:vm'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {plan} from '../mod/core/document.mjs'
const sources={
  'claude-code-fanyi/hooks/register.js':'2b2c77e75b96884731814f464274131136cbbe85ddc33f01509e34fa89cb2836',
  'sermo/claude/sermo-translate/hooks/register.js':'379e91d4b062f120b62555671247e946b4083ed5ba8ad668d5afcd2a7e7efcb6',
  'claude-zh-bridge/hooks/register.js':'ce58187ec6e447d6c1b0e5874bb5e08ba3d033866290e7c103ce334044161c0a',
  'LinguaBridge/plugins/linguabridge/hooks/register.mjs':'d8efce3b2f6757950294e9f70628a7f8a862f2ee3b08c72e5e422b27bbe79b8e'
}
const tests=['ok','down','residual','negation','file']
const table=[]
for(const [file,hash] of [...Object.entries(sources),['prototype',null]]) {
  const src=hash?fs.readFileSync(path.join(process.argv[2],file),'utf8'):''
  if(hash && createHash('sha256').update(src).digest('hex')!==hash) throw Error('Unexpected source: '+file)
  const row={name:file.split('/')[0]}
  for (const kind of tests) {
    const text=kind==='file'?'请检查 `报告.md`。':'不要修改交互逻辑。'
    const out=({ok:'Do not change the interaction logic.',residual:'Do not change 交互逻辑.',negation:'Change the interaction logic.',file:'Check `报告.md`.'})[kind]
    if (!hash) {
      try {
        const result=plan(text,'en').render([{id:0,text:kind==='file'?'Check ⟪0⟫.':out}])
        row[kind]=result===out?'sent':'other'
      } catch {row[kind]='drop'}
      continue
    }
    const register=vm.runInNewContext(src.replaceAll('export function ','function ')+'\nregister',
      {AbortController,URLSearchParams,TextEncoder,URL},{timeout:1000,contextCodeGeneration:{strings:false,wasm:false}})
    let fn
    register((name,...args)=>{
      if (name==='prompt.submit') fn=args.at(-1)
      return {catch(){}}
    },{})
    const $={
      plugin:{root:'mock'},session:{id:async()=>'mock'},env:{get:async()=>''},
      fs:{read:async()=>'',write:async()=>{}},store:{get:async()=>null},clock:{after:()=>({cancel(){}}),sleep:async()=>{}},
      ui:{toast(){},log(){}},
      process:{run:async argv=>({exitCode:out?0:1,stdout:argv[0]==='curl'?JSON.stringify([[[out]]]):out})},
      http:{fetch:async()=>({ok:!!out,status:503,text:[{translations:[{text:out}],detectedLanguage:{language:'zh'}}]})},
      mcp:{connect:async()=>({isConnected:true,server:'mock'}),call:async()=>({isError:!out,content:[{text:JSON.stringify({text:out})}]})}
    }
    const next=Object.assign(e=>e,{signal:new AbortController().signal})
    const result=await fn($,{text,origin:{kind:'composer'},wait:false},next)
    row[kind]=result.drop?'drop':result.text===text?'original':result.text===out?'sent':'other'
  }
  table.push(row)
}
console.table(table)
