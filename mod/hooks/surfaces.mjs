import {meaning,remember} from './lexicon.mjs'

// This module lives on the paint path. No worker, timers, disk, network or
// background redraw. Never collect unknown labels, commands or tool arguments.
const commands=new Map([
  ['config','设置'],['settings','设置'],['model','模型'],['resume','恢复会话'],
  ['rename','会话改名'],['compact','压缩上下文'],['clear','新会话'],
  ['permissions','权限'],['status','状态'],['context','上下文']
])
const permissions=new Map([
  ['Bash','运行命令 · 请核对完整命令、目录和授权范围'],
  ['Edit','修改文件 · 请核对路径、改动和授权范围'],
  ['Write','写入文件 · 可能覆盖原内容，请核对路径和范围'],
  ['Read','读取文件 · 请核对路径和可读范围'],
  ['Glob','查找文件 · 请核对目录和匹配范围'],
  ['Grep','搜索内容 · 请核对目录和搜索范围'],
  ['WebFetch','访问网页 · 请核对目标地址和外发内容'],
  ['WebSearch','联网搜索 · 请核对将发送的搜索词']
])
const hints=new Map([
  ['? for shortcuts','快捷键'],['esc to interrupt','中断'],['esc to cancel','取消'],
  ['tab to amend','编辑'],['↑ to edit queued messages','编辑排队消息']
])
const modes=new Map([['focus','专注'],['memory paused','记忆已暂停']])
const notices=new Map([
  ['Auto-update failed','自动更新失败'],['Update available','有可用更新'],
  ['Low context remaining','上下文即将用尽'],['Context limit reached','已达上下文上限']
])
const overrides=new Map([
  ['Compacting conversation','压缩上下文'],['Compacting','压缩中'],['Thinking','思考']
])
const visible=(s,e)=>s.ready && e.surface==='terminal' && (s.mode==='zh' || s.mode==='both')
const wide=e=>e.viewport?.columns>=72

export function surfaces(on,s) {
  on('ui.render',{component:'Spinner'},($,e,next)=>{
    if (!visible(s,e) || !(e.viewport?.columns>0)) return next(e)
    const {word,message,suffix}=e.props
    // message takes precedence over word. Unknown overrides and suffixes
    // belong to the host (or another plugin). Never guess from a substring.
    if (suffix!=='…' && suffix!=='...') return next(e)
    const gloss=message===null?meaning(word):overrides.get(message)
    if (!gloss) return next(e)
    if (message===null) remember(s,word)
    if (!wide(e)) return next(e)
    return next({...e,props:{...e.props,suffix:suffix+'  '+gloss}})
  })
  on('ui.render',{component:'TurnDuration'},($,e,next)=>{
    if (!visible(s,e) || !wide(e) || e.props.isExpanded || e.props.waitingFor || e.props.onScreen===null) return next(e)
    const word=e.props.word
    const gloss=meaning(word)
    if (!gloss) return next(e)
    // Old rows can repaint while scrolling. They never advance recent words.
    return next({...e,props:{...e.props,word:word+'（'+gloss+'）'}})
  })
  on('ui.render',{component:'PromptHint'},($,e,next)=>{
    if (!visible(s,e) || !wide(e) || e.props.isShellMode || e.props.tail!==undefined) return next(e)
    // Replacing hint would remove the native pills and selection hint.
    const gloss=hints.get(e.props.hint)
    // Native 2.1.337 draws the separator before tail itself.
    return next(gloss?{...e,props:{...e.props,tail:gloss}}:e)
  })
  on('ui.render',{component:'SessionMode'},($,e,next)=>{
    if (!visible(s,e) || !wide(e) || !Array.isArray(e.props.modes)) return next(e)
    const labels=e.props.modes
    if (!labels.some(x=>modes.has(x))) return next(e)
    return next({...e,props:{...e.props,modes:labels.map(x=>modes.get(x)??x)}})
  })
  on('ui.render',{component:'InfoNotice'},($,e,next)=>{
    if (!visible(s,e) || !wide(e) || e.props.onScreen===null) return next(e)
    const gloss=notices.get(e.props.text)
    return next(gloss?{...e,props:{...e.props,text:gloss+' · '+e.props.text}}:e)
  })
  on('ui.render',{component:'CommandRow'},async ($,e,next)=>{
    if (!visible(s,e) || !wide(e) || e.props.source!=='builtin') return next(e)
    const gloss=commands.get(e.props.name)
    if (!gloss) return next(e)
    const {Box,Text}=$.ui.resolve(e)
    return Box({children:[Text({dimColor:true,children:[gloss+' · ']}),await next(e)]})
  })
  on('ui.render',{component:'Ask'},async ($,e,next)=>{
    if (!visible(s,e)) return next(e)
    const gloss=permissions.get(e.props.tool)
    if (!gloss) return next(e)
    // The host owns the entire consent dialog. Keep its node once, last,
    // without touching input, reason, keys, choice, scope or tool identity.
    const {Box,Text}=$.ui.resolve(e)
    return Box({flexDirection:'column',children:[Text({children:[gloss]}),await next(e)]})
  })
}
