// Disposable PTY harness. The renderer here is deliberately a small synthetic
// host. Only the plugin callbacks, line wrapping and terminal are real.
import {register} from '/profile/mod/hooks/register.mjs'
import {versions} from '/profile/mod/runtime.mjs'
if (!process.stdout.isTTY || process.getuid()!==2000 || process.cwd()!=='/work') process.exit(2)
const events=[]
let paints=0
const $={
  command:{register(){}},session:{id:()=>'fixture',version:()=>({version:versions[0]})},
  ui:{toast(){},invalidate(){},resolve:()=>({Box:p=>p.children.join(''),Text:p=>p.children.join('')})}
}
register((type,match,handler)=>{
  if(!handler) {handler=match;match={}}
  events.push({type,match,handler})
  return {catch(){}}
})
async function invoke(type,e,original=e) {
  const found=events.find(x=>x.type===type && Object.entries(x.match).every(([k,v])=>e[k]===v))
  if (!found) throw Error(type)
  return found.handler($,e,()=>original)
}
const input=()=>invoke('command.run',{command:'zh',args:'words',origin:{kind:'composer'}})
await invoke('session.start',{surface:'terminal',isInteractive:true})
async function redraw(){
  const id=++paints
  const columns=process.stdout.columns
  const render=(component,props,raw)=>{
    const event={component,surface:'terminal',props,viewport:{columns,rows:process.stdout.rows},requestId:'fixture'}
    const hook=events.find(x=>x.type==='ui.render' && x.match.component===component)
    return hook.handler($,event,original=>raw??original.props)
  }
  const word='Cogitating'
  const spinner=await render('Spinner',{word,message:null,suffix:'…',mode:'thinking'})
  const hint=await render('PromptHint',{hint:'esc to interrupt',isDraft:false,isWorking:true})
  const command=await render('CommandRow',{name:'model',source:'builtin'},'/model')
  const ask=await render('Ask',{tool:'Bash'},'\n  touch /work/示例.md\n  Do you want to proceed?')
  const gloss=(await input()).text
  // The fixture is a read-only illustration. No command or tool is executed.
  const lines=['MOCK '+columns,word+spinner.suffix+' (12s · 300 tokens)',hint.hint+(hint.tail?' · '+hint.tail:''),
    command,ask,'/zh words',gloss,'END '+columns]
  if (paints===id) process.stdout.write('\x1b[2J\x1b[H'+lines.join('\n'))
}
process.stdout.on('resize',redraw)
process.stdin.resume()
await redraw()
