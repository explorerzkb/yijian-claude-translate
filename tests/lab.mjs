import {spawn,execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'node:http'
import {setTimeout as sleep} from 'node:timers/promises'

export const animation='把刚才那个动画再做轻盈一点，别改变交互逻辑。还有之前的配色不要动。'
export const button='等等，那个按钮可以保留原来的大小。'
export const response='I will keep the button size.\n\n```js\nconst title = "确定";\n```'
const phrases=new Map([
  ['把刚才那个动画再做轻盈一点，别改变交互逻辑。','Make that animation feel a bit lighter without changing the interaction logic.'],
  ['还有之前的配色不要动。','And keep the previous colors unchanged.'],
  [button,'Wait, the button can stay at its original size.'],
  ['I will keep the button size.','我会保留按钮原来的大小。'],
  ['Which color?','用哪种颜色？'],
  ['Blue — Keep current','蓝色，保留当前颜色'],
  ['Teal — Change','青色，换个颜色'],
  ['Please wait.','请稍候。'],
  ['The pitch is too high.','音高太高了。'],
  ['先核对第 ⟪0⟫ 项，别修改。','Check item ⟪0⟫ first, without making changes.'],
  ['I checked item ⟪0⟫.','已核对第 ⟪0⟫ 项。'],
  ['这个库先别动。','Leave the library alone.'],
  ['请稍候。','Please wait.']
])
export function fixture(text) {
  if (phrases.has(text)) return phrases.get(text)
  throw new Error('No fixture for '+text)
}
export function completion(items) {
  return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({items})}}]}
}
export async function lab({delayMs=15}={}) {
  const home=fs.mkdtempSync(path.join(tmpdir(),'cct-'))
  const root=path.resolve(import.meta.dirname,'..')
  const stage=(cmd,name='lab')=>execFileSync('/bin/bash',[path.join(root,'bin/stage'),cmd,name],
    {env:{HOME:home,PATH:path.dirname(process.execPath)+':/usr/bin:/bin'}})
  stage('prepare')
  const profile=path.join(home,'.local/share/cc-translate/lab')
  const plugin=path.join(profile,fs.readdirSync(profile).find(x=>x.startsWith('build.')))
  const {register}=await import(pathToFileURL(path.join(plugin,'hooks/register.mjs')))
  const calls=[]
  let sockets=0
  const server=createServer(async(req,res)=>{
    let raw=''
    for await (const c of req) raw+=c
    const payload=JSON.parse(raw)
    calls.push(payload)
    const {items}=JSON.parse(payload.messages[1].content)
    await sleep(delayMs)
    try {res.end(JSON.stringify(completion(items.map(({id,text})=>({id,text:fixture(text)})))))}
    catch {res.writeHead(400);res.end()}
  })
  server.on('connection',()=>sockets++)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const config={endpoint:'http://127.0.0.1:'+server.address().port+'/v1/chat/completions',model:'fixture',saveEcho:true}
  function configure(value) {fs.writeFileSync(path.join(profile,'config.json'),JSON.stringify({...config,...value}))}
  configure()
  const workers=new Set()
  function execute(argv,init) {
    const allowed=['/usr/bin/env','-i','LANG=C.UTF-8',process.execPath,path.join(plugin,'core/worker.mjs')]
    if (JSON.stringify(argv)!==JSON.stringify(allowed)) throw Error('unexpected subprocess')
    // Node would abort at startup if it inherited this synthetic host setting.
    const child=spawn(argv[0],argv.slice(1),{env:{HOME:home,NODE_OPTIONS:'--invalid-test-option'},cwd:plugin,timeout:init.timeoutMs})
    let stdout=''
    child.stdout.on('data',chunk=>stdout+=chunk)
    child.stdin.end(init.stdin)
    const result=once(child,'close').then(([exitCode])=>({exitCode,stdout}))
    workers.add(result)
    return result.finally(()=>workers.delete(result))
  }
  async function idle() {do {await Promise.all([...workers]); await sleep(0)} while (workers.size)}
  async function close() {
    await idle()
    server.close()
    fs.rmSync(home,{recursive:true,force:true})
  }
  return {plugin,execute,profile,stage,register,configure,calls,close,idle,sockets:()=>sockets}
}

export async function host(lab,{version='2.1.337',id='session',worker,dispatch,editor,processApi,clock,prompt,ui}={}) {
  const hooks=[],sent=[],events=[],toasts=[]
  let draws=0
  const $={plugin:{root:lab.plugin},command:{register(){}},prompt:prompt??{},session:{id:()=>id,version:()=>({version})},
    ui:{resolve:()=>({Box:({children})=>({...children.at(-1),hint:children[1]}),Text:props=>props}),status:()=>{},toast:t=>toasts.push(t),invalidate:()=>draws++,...ui},
    process:processApi??{run:(argv,init)=>{
      const request=JSON.parse(init.stdin)
      events.push(request)
      return worker?Promise.resolve(worker(request)).then(r=>({exitCode:0,stdout:JSON.stringify(r)})):lab.execute(argv,init)
    }},
    clock:clock??{after(ms,f){const timer=setTimeout(f,ms);return {cancel:()=>clearTimeout(timer)}}}}
  lab.register((name,match,fn)=>{
    if (!fn) {fn=match;match={}}
    const hook={name,match,fn}
    hooks.push(hook)
    return {catch:fn=>hook.recover=fn}
  },processApi?'session':'single')
  async function fire(name,event,signal=new AbortController().signal) {
    const hook=hooks.find(h=>h.name===name && Object.keys(h.match).every(k=>h.match[k]===event[k]))
    if (!hook) return event
    let value
    function next(e) {
      if (next.called) throw Error('double dispatch')
      next.called=true
      if (name==='prompt.submit') {
        sent.push(e)
        value=dispatch?dispatch(e):{text:e.text}
      } else if (name==='prompt.edit') {
        value=editor?editor(e):{text:e.text.slice(0,e.start)+e.inputText+e.text.slice(e.end),cursor:e.start+e.inputText.length}
      } else value=e
      return value
    }
    next.signal=signal
    try {return await hook.fn($,event,next)}
    catch(err) {
      if (!hook.recover || next.called) throw err
      return hook.recover($,event,next)
    }
  }
  await fire('session.start',{surface:'terminal',isInteractive:true})
  return {fire,sent,events,toasts,draws:()=>draws,
    send:(text,props={},signal)=>fire('prompt.submit',{origin:{kind:'composer'},text,wait:false,...props},signal),
    edit:(inputText,text='')=>fire('prompt.edit',{origin:{kind:'composer'},text,start:0,end:text.length,inputText}),
    command:args=>fire('command.run',{command:'zh',args,origin:{kind:'composer'}}),
    render:(requestId,text,component='AssistantMessage',props={})=>fire('ui.render',
      {component,surface:'terminal',requestId,props:{text,origin:{kind:'composer'},...props}}).then(e=>e.props),
    append:(uuid,text,type='assistant')=>fire('session.append',{uuid,door:type==='assistant'?'response':'prompt',
      origin:{kind:type==='assistant'?'model':'composer'},message:{type,content:[{type:'text',text}]}})}
}
