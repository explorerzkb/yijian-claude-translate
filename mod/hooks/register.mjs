import {nodePath,versions} from '../runtime.mjs'
import {previewDelay,speechHint} from './speech.mjs'
import {worker,reasons,drop,cancelDraft,stopReview,clearProposal,reset} from './session.mjs'
import {conversational,review,peekDraft,peekRow,submit,forgetRecalled,schedule} from './composer.mjs'
import {forget,rewrite,view,pump,displayedSource,display,rowKey,noteRow} from './transcript.mjs'
import {correct,correctionPane} from './correction.mjs'
import {surfaces} from './surfaces.mjs'
import {recentWords} from './lexicon.mjs'

function directions(s) {
  return (s.input?'输入自动翻译':'输入原样发送（含中文）')+' · 回复'+({en:'原文',zh:'中文',both:'双语'})[s.mode]
}

function toggle($,s,action) {
  if (!s.ready || s.mode==='off') return '翻译未启用，请先查看 /zh。'
  if (s.inflight || s.check || s.editor || s.review || s.peek || s.proposal)
    return '未切换 · 请先完成提交、核对或订正。'
  if (action==='input') {
    cancelDraft(s)
    s.preview=false
    s.input=!s.input
    s.submitted=undefined
  } else {
    if (s.mode==='en') s.mode=s.lastView
    else {s.lastView=s.mode;s.mode='en'}
    pump($,s)
  }
  $.ui.invalidate('ui.render')
  return directions(s)
}

function localCommand($,s,e) {
  const action=e.args.trim()
  if (action==='words' && e.origin?.kind==='composer') return {text:recentWords(s)}
  if (action==='input' || action==='output')
    return {text:e.origin?.kind==='composer'?toggle($,s,action):'请在主输入框切换。'}
  if (!s.input && ['check','preview'].includes(action)) return {text:'输入原样发送 · 按 Alt+Z 恢复输入翻译。'}
  clearProposal(s)
  if (action==='fix' && e.origin?.kind==='composer') return correct($,s)
  if (/^check\s/.test(action)) return {text:'请单独输入 /zh check。不要在命令后写原稿，命令参数可能进入会话。'}
  if (action==='check') {
    if (!s.input || !s.ready || s.mode==='off' || e.origin?.kind!=='composer')
      return {text:'仅在已启用的主终端核对。'}
    if (s.inflight || s.review) return {text:'请等上一条处理完再核对。'}
    cancelDraft(s)
    s.check=!s.check
    return {text:s.check?'下条只核对英文 · 单独输入中文后回车，再次 /zh check 取消。':'已退出核对，下条正常提交。'}
  }
  stopReview(s)
  if (action==='retry') {
    for (const [key,row] of s.rows) if (row.error) {
      const source=s.fresh.get(key)
      if (source) source.attempted=false
      forget(s,key)
    }
  } else if (action==='preview' && s.ready && s.mode!=='off') {
    s.preview=!s.preview
    cancelDraft(s)
    return {text:s.preview?'预译已开启 · 未提交的草稿会发送给翻译服务。':'草稿预译已关闭'}
  } else if (['zh','both','en','off'].includes(action)) {
    if (s.inflight) return {text:'仍有消息等待提交，请稍后切换。'}
    if (action==='off' || s.mode==='off') reset(s)
    if (action==='zh' || action==='both') s.lastView=action
    else if (s.mode==='zh' || s.mode==='both') s.lastView=s.mode
    s.mode=action
    pump($,s)
  } else {
    return {text:(s.ready?'中文实验模式':'版本或安装未核对')+' · '+s.mode+' · 草稿预译'+(s.preview?'开':'关')+(s.check?' · 下条只核对英文':'')+
      (s.mode==='off'?'':'\n'+directions(s))+
      '\nAlt+Z /zh input 切换输入 · Alt+X /zh output 切换回复'+
      '\n/zh zh 中文 · both 双语 · en 原文 · off 全关 · retry 重试显示'+
      '\n写完按 Alt+C 看英文 · /zh check 核对下条输入 · fix 订正短答 · preview 草稿预译'+
      '\n/zh words 回看最近的英文状态词'}
  }
  $.ui.invalidate('ui.render')
  return {text:s.mode==='off'?'翻译已关闭，下次输入将原样提交。':directions(s)}
}

export function register(on,transport='session') {
  const s={held:transport!=='single',epoch:0,mode:'zh',ready:false}
  reset(s)
  surfaces(on,s)
  on('session.start',async ($,e,next)=>{
    reset(s)
    s.mode='zh'
    s.ready=false
    s.terminal=e.surface==='terminal' && e.isInteractive
    if (!s.terminal) return next(e)
    try {
      await $.command.register({name:'zh',description:'中文阅读与输入核对',argumentHint:'[input|output|zh|both|en|off|retry|preview|check|fix|words]'})
      s.id=await $.session.id()
      const {version}=await $.session.version()
      s.ready=!!s.id && !!nodePath && versions.includes(version)
    } catch {}
    $.ui.invalidate('ui.render')
    $.ui.toast(s.ready?'译见 · 写完按 Alt+C 看英文 · /zh 查看状态':'中文转换未就绪 · 普通中文将被拦截')
    return next(e)
  })
  on('session.end',($,e,next)=>{
    if (s.status) $.ui.status(undefined)
    s.status=null
    s.ready=false
    reset(s)
    return next(e)
  })
  on('command.run',{command:'zh'},async ($,e)=>{
    const result=await localCommand($,s,e)
    return {...result,isTextDisplayOnly:true}
  })
  on('ui.render',{component:'Pane',requestId:'cct-correction'},($,e,next)=>correctionPane($,s,e,next))
  on('ui.render',{component:'AbovePrompt'},($,e,next)=>peekRow($,s,e,next))
  // Match Meta at registration so bare letters never need a plugin round trip.
  for (const [key,action] of [['z','input'],['x','output'],['c','check'],
                              ['f7','input'],['f8','output'],['f9','check']]) {
    const alt=key.length===1
    const match=alt?{component:'Prompt',key,meta:true}:{component:'Prompt',key}
    on('ui.key',match,($,e,next)=>{
      if (!s.ready || !s.terminal || s.mode==='off' || e.action || e.ctrl || e.shift || !!e.meta!==alt) return next(e)
      if (action==='check') return peekDraft($,s,e,next)
      $.ui.toast(toggle($,s,action))
      return {}
    })
  }
  on('ui.key',{component:'Prompt',key:'tab'},async ($,e,next)=>{
    const current=s.proposal
    if (e.action || e.ctrl || e.shift || e.meta || !s.check || !current?.shown || !s.ready || s.mode==='off') return next(e)
    try {
      const box=await $.prompt.read()
      if (s.proposal!==current || box.text!==current.source || next.signal.aborted) return next(e)
      const changed=await $.prompt.fill({text:current.text,mode:'replace'})
      if (changed.isFilled) {
        clearProposal(s)
        s.check=false
        $.ui.toast('英文草稿 · 仍未提交')
        return {}
      }
    } catch {}
    $.ui.toast('未能确认英文已填入，请检查输入框。未提交。')
    return {}
  })
  on('prompt.edit',async ($,e,next)=>{
    // A cursor move is also an edit. It must not send a recalled draft,
    // restart the debounce timer, or invalidate a matching preview.
    if (!s.input || !s.ready || s.mode==='off' || e.origin?.kind!=='composer') return next(e)
    const changed=e.start!==e.end || !!e.inputText
    if (changed) {stopReview(s);clearProposal(s)}
    if (s.preview && changed) cancelDraft(s)
    const revision=s.revision
    const box=await next(e)
    if (revision!==s.revision) return box
    if (changed && box.text!==e.text && s.held && /\p{Script=Han}/u.test(box.text) &&
        !/^\s*[!/]/.test(box.text) && !/\[(?:Pasted|Image)/i.test(box.text)) {
      // Load local code only. No stdin, config read or network before a job.
      worker($,s).prepare()
    }
    if (!s.check && s.preview && changed && box.text!==e.text) schedule($,s,box.text,previewDelay(e,box))
    const hint=speechHint(box.text)
    return hint?{...box,decorations:[...(box.decorations??[]),...hint]}:box
  })
  on('prompt.change',($,e,next)=>{
    // Changes without an editor gesture include prefilled drafts, history
    // recall, plugin writes and host restoral after a failed submission.
    const restored=e.origin?.kind==='engine' && s.peek?.pending && s.peek.source===e.text
    if (e.origin?.kind!=='clear' && !restored) {
      stopReview(s)
      if (e.origin?.kind!=='engine' || e.text!==s.proposal?.source) clearProposal(s)
    }
    if (e.origin?.kind==='engine' || e.origin?.kind==='history') forgetRecalled(s,e.text)
    if (s.preview) cancelDraft(s,e.origin?.kind==='clear')
    return next(e)
  })
  on('prompt.submit',($,e,next)=>{
    if (s.terminal===false || !s.input || s.mode==='off' || !conversational(e)) return next(e)
    if (!s.ready) return /\p{Script=Han}/u.test(e.text)?drop('version'):next(e)
    if (s.peek?.pending) return {drop:'未提交 · 还在核对，等英文出现后再按回车。'}
    stopReview(s)
    if (s.check) return review($,s,e,next)
    return submit($,s,e,next)
  }).catch(($,e,next)=>next.called ? next(e) : drop('network'))
  on('session.append',async ($,e,next)=>{
    const epoch=s.epoch
    const stored=await next(e)
    if (epoch===s.epoch && s.ready && s.mode!=='off') noteRow($,s,{...e,message:stored.message??e.message})
    return stored
  })
  on('ui.render',{component:'UserMessage'},($,e,next)=>{
    if (!s.ready || e.surface!=='terminal' || e.props.origin?.kind!=='composer' || e.props.onScreen===null ||
        e.props.isExpanded || s.mode==='off' || s.mode==='en') return next(e)
    const {text}=e.props
    if (e.requestId==='placeholder' || s.pending.some(pair=>pair.source===text && pair.text!==text)) return next(e)
    const job=display($,s,rowKey(e.requestId,'echo',text),{op:'lookup',row:e.requestId,text},e.props.onScreen!==undefined)
    return next(job.text?rewrite(e,view(s.mode,text,job.text)):e)
  })
  on('ui.render',{component:'AssistantMessage'},($,e,next)=>{
    if (!s.ready || e.surface!=='terminal' || e.props.onScreen===null ||
        s.mode==='off'||s.mode==='en'||!/[a-z]{2}/i.test(e.props.text)) return next(e)
    const {text}=e.props
    if (/^\s*(?:API Error:|Error:|Request failed|Unable to connect|Traceback |\w+Error:)/i.test(text)) return next(e)
    const key=rowKey(e.requestId,'zh',text)
    const source=displayedSource(s,e.requestId,text,e.props.isSummary,key)
    const fresh=source && !source.attempted
    const job=display($,s,key,{op:fresh?'display':'read',to:'zh',text,row:e.requestId,topic:source?.topic},e.props.onScreen!==undefined)
    if (job.local) return next(rewrite(e,view(s.mode,text,'〔本地订正〕'+job.local)))
    if (job.error) return next(rewrite(e,'〔原文 · '+(reasons[job.error]||'翻译失败')+' · /zh retry〕\n'+text))
    if (job.text) return next(rewrite(e,view(s.mode,text,job.text)))
    if (job.op==='display' && !job.done && s.mode==='zh')
      return next(rewrite(e,job.head?job.head+'\n\n〔后文翻译中 · /zh en 看原文〕':'…'))
    return next(e)
  })
  on('ui.render',{component:'AskUserQuestion'},async ($,e,next)=>{
    if (!s.ready || e.surface!=='terminal' || e.props.tool!=='AskUserQuestion' ||
        s.mode==='off'||s.mode==='en') return next(e)
    // Keep both the question key and option labels intact. Annotate descriptions only.
    const fields=[]
    if (!Array.isArray(e.props.questions)) return next(e)
    for (const q of e.props.questions) {
      if (typeof q?.question!=='string' || !Array.isArray(q.options)) return next(e)
      fields.push(q.question)
      for (const option of q.options) {
        if (typeof option?.label!=='string' || (option.description!=null && typeof option.description!=='string')) return next(e)
        fields.push(option.label+(option.description?' — '+option.description:''))
      }
    }
    let shown=e, heading='',failed=false
    if (fields.length && fields.every(value=>value.trim())) {
      const text=fields.join('\n')
      const job=display($,s,rowKey(e.requestId,'question',text),{op:'display',row:e.requestId,to:'zh',text})
      const rows=job.text?.split('\n')
      failed=!!job.error
      if (rows && rows.length===text.split('\n').length && job.text!==text) {
        let offset=0
        const translated=fields.map(value=>{
          const first=offset
          offset+=value.split('\n').length
          return rows.slice(first,offset).join('\n')
        })
        // The option description is a single-line field in 2.1.337.
        // Keep line boundaries visible without passing control characters
        // to that renderer. The underlying question and options stay intact.
        const inline=value=>value.replace(/\r\n?|\n/g,' / ')
        let i=0
        const questions=e.props.questions.map(q=>{
          const question=translated[i++]
          if (e.props.questions.length===1) heading=question
          return {...q,options:q.options.map((o,j)=>({...o,description:
            (!heading && j===0?inline(question)+' · ':'')+inline(translated[i++])+(s.mode==='both' && o.description?' · '+inline(o.description):'')}))}
        })
        shown={...e,props:{...e.props,questions}}
      }
    }
    const {Box,Text}=$.ui.resolve(e)
    return Box({flexDirection:'column',children:[
      ...(heading?[Text({bold:true,wrap:'truncate-end',children:[heading]})]:[]),
      Text({dimColor:true,children:[(failed?'译文不可用，保留原选项 · ':'')+'自填内容将原样发送']}),
      await next(shown)
    ]})
  })
}
