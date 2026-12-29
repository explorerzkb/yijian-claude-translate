import {advance,topicHint} from '../core/context.mjs'
import {run,drop,cancelDraft,clearProposal,stopReview} from './session.mjs'

export function conversational(e) {
  return e.origin?.kind==='composer' && !e.command && !e.isMeta && e.text.trim() && !/^\s*[!]/.test(e.text) &&
    !/^\s*\/[\w:-]+(?:\s|$)/.test(e.text)
}

function checkable(source) {
  return typeof source==='string' && source.length<=1800 && /\p{Script=Han}/u.test(source) &&
    !/^\s*[!/#]|[\r\n]|\[(?:Pasted|Image)/i.test(source)
}
const guidance='仅核对普通单行中文，不能带附件或折叠粘贴。'
const checked=proposal=>({drop:'核对英文 · 未提交\n'+proposal.text+'\nTab 编辑英文 · 原稿不变时再按回车提交'})

// F9 and /zh check share generation, expiry and validation. This function
// has no dispatch capability. Only an actual prompt.submit can send.
async function propose($,s,source,topic,signal,peek) {
  const draft=s.draft
  const reuse=draft?.text===source && draft.topic===topic && draft.promise
  if (reuse) s.draft=null
  cancelDraft(s)
  const control=reuse?draft:{}
  s.review=control
  let expire
  const timeout=new Promise(resolve=>{
    expire=$.clock.after(7800,()=>{resolve({error:'timeout'});control.cancel?.()})
  })
  const abort=()=>control.cancel?.()
  signal?.addEventListener?.('abort',abort,{once:true})
  try {
    const work=reuse || run($,s,{op:'preview',to:'en',text:source,topic},control)
    const reply=await Promise.race([work,timeout])
    if (s.review!==control || signal?.aborted || (peek && s.peek!==peek)) return drop('cancel')
    if (reply.error) return drop(reply.error)
    if (typeof reply.text!=='string' || !reply.text.trim() || reply.text===source || /^\s*[!/#]|[\r\n]/.test(reply.text)) return drop('structure')
    if (reply.text.length>3000) return drop('size')
    const proposal={source,text:reply.text,topic,shown:!peek}
    s.proposal=proposal
    proposal.timer=$.clock.after(90000,()=>{if(s.proposal===proposal) clearProposal(s)})
    return checked(proposal)
  } catch {return drop('network')}
  finally {
    expire?.cancel()
    signal?.removeEventListener?.('abort',abort)
    if (s.review===control) s.review=null
  }
}

// The key hook has a 50 ms budget. Arm the guard before yielding and
// read/translate in a separate timer event. F9 never synthesizes Enter.
export function peekDraft($,s,e,next) {
  if (!s.input) {$.ui.toast('输入原样发送 · 按 Alt+Z 恢复输入翻译。');return {}}
  if (s.inflight || s.editor) {$.ui.toast('请等上一条处理完再核对。');return {}}
  if (s.peek || s.proposal) {
    stopReview(s)
    clearProposal(s)
    s.check=false
    $.ui.toast('已退出核对 · 原稿没动，下次回车正常提交')
    return {}
  }
  if (s.review) return {}
  const armed=s.check
  s.check=true
  const peek={refresh:()=>$.ui.invalidate('ui.render'),pending:true}
  s.peek=peek
  peek.timer=$.clock.after(1,async()=>{
    try {
      const box=await $.prompt.read()
      if (s.peek!==peek) return
      if (!box.text?.trim()) {
        clearProposal(s)
        s.check=!armed
        $.ui.toast(s.check?'下条只核对英文 · 也可以写完中文再按 Alt+C':'已退出核对，下条正常提交。')
        return
      }
      if (!checkable(box.text)) {
        peek.message=guidance+' Alt+C 退出核对。'
        return
      }
      const source=box.text
      peek.source=source
      const topic=topicHint(s.submitted?.id,source)
      peek.refresh()
      const result=await propose($,s,source,topic,undefined,peek)
      if (s.peek!==peek) return
      const latest=await $.prompt.read()
      if (s.peek!==peek) return
      if (latest.text!==source || topicHint(s.submitted?.id,source)!==topic) {
        clearProposal(s)
        return
      }
      if (!s.proposal) peek.message=result.drop
    } catch {
      if (s.peek===peek) {
        clearProposal(s)
        $.ui.toast('未提交 · 暂时无法读取草稿，回车只核对。')
      }
    } finally {
      if (s.peek===peek) {peek.pending=false;peek.refresh()}
    }
  })
  return {}
}

export function peekRow($,s,e,next) {
  const peek=s.peek
  if (!peek || !s.check || !s.ready || s.mode==='off' || e.surface!=='terminal') return next(e)
  const proposal=s.proposal
  if (proposal && !proposal.fallback) proposal.shown=false
  if (e.props.hasSurvey || e.props.isCollapsed || e.props.maxRows<1) return next(e)
  const {Box,Text}=$.ui.resolve(e)
  if (peek.pending || peek.message || !proposal)
    return Text({dimColor:true,children:[peek.message||'正在核对英文 · 未提交']})
  const row=Box({flexDirection:'column',children:[
    Text({children:[proposal.text]}),
    Text({dimColor:true,children:['未提交 · 回车发送 · Tab 改英文 · Alt+C 退出核对']})
  ]})
  proposal.shown=true
  return row
}

export async function review($,s,e,next) {
  if (next.signal.aborted) return drop('cancel')
  if (s.review || s.inflight) return drop('busy')
  const source=e.text
  if (e.attachments?.length || !checkable(source) || (e.turnId && !s.peek))
    return {drop:'未提交 · '+guidance+' 任务中请先用 Alt+C 看英文。再次 /zh check 退出核对。'}
  const topic=topicHint(s.submitted?.id,source)
  const current=s.proposal
  if (current?.source===source && current.topic===topic) {
    if (!current.shown) {
      // A survey, collapsed band or an early Enter can hide the suggestion.
      // Show the ordinary native rejection instead of dispatching unseen text.
      current.shown=current.fallback=true
      return checked(current)
    }
    clearProposal(s)
    s.draft={text:source,topic,promise:Promise.resolve({text:current.text})}
    s.check=false
    return submit($,s,e,next)
  }
  clearProposal(s)
  return propose($,s,source,topic,next.signal)
}

export async function submit($,s,e,next) {
  const epoch=s.epoch
  if (next.signal.aborted) {
    cancelDraft(s)
    return drop('cancel')
  }
  if (s.inflight>=5) return drop('busy')
  s.inflight++
  const previous=s.tail
  let release,confirmed=false
  const done=new Promise(resolve=>{release=resolve})
  // A cancelled middle waiter cannot let a third prompt jump the first.
  s.tail=previous.then(()=>done)
  const draft=s.draft
  s.draft=null
  cancelDraft(s)
  let control=draft
  let finish,interrupted,queued=s.inflight>1
  const stop=new Promise(resolve=>{finish=resolve})
  const interrupt=code=>{
    if (interrupted) return
    interrupted=code
    finish()
    control?.cancel?.()
  }
  const abort=()=>interrupt('cancel')
  // 2.1.337 can skip a hook over its 10 s execution budget. Bound wall
  // time from Enter even if we're behind another prompt or a lost pipe.
  const deadline=$.clock.after(7800,()=>interrupt(queued?'queue':'timeout'))
  next.signal.addEventListener?.('abort',abort,{once:true})
  const zh=/\p{Script=Han}/u.test(e.text)
  let waiting
  try {
    if (zh) {
      waiting=$.clock.after(450,()=>{
        if (epoch===s.epoch && !next.signal.aborted) {
          s.status=release
          $.ui.status('正在翻译…')
        }
      })
    }
    // The preceding input must actually be accepted before it can influence
    // this one. Opening a second preview does not advance the conversation.
    const preceding=queued?await Promise.race([previous,stop]):true
    if (interrupted) return drop(interrupted)
    if (epoch!==s.epoch || next.signal.aborted) return drop('cancel')
    // A follow-up already waiting at the time of a failure may depend on
    // a constraint that never reached CC. Fail that chain visibly, without
    // latching the error for a later deliberate submission.
    if (!preceding) {
      control?.cancel?.()
      return drop('predecessor')
    }
    queued=false
    const topic=topicHint(s.submitted?.id,e.text)
    const reuse=draft?.text===e.text && draft.topic===topic && draft.promise
    if (!reuse) {
      draft?.cancel?.()
      control={}
    }
    const reply=zh ? await Promise.race([reuse || run($,s,{op:'send',to:'en',text:e.text,topic},control),stop]) : {text:e.text}
    if (interrupted) return drop(interrupted)
    if (epoch!==s.epoch || next.signal.aborted) return drop('cancel')
    if (reply.error || typeof reply.text!=='string' || !reply.text.trim()) return drop(reply.error || 'structure')
    const pair={source:e.text,text:reply.text,ambiguous:false,subject:advance(s.submitted,e.text),
      queued:!!e.turnId || e.wait}
    for (const prior of s.pending) {
      if (prior.text===pair.text && (prior.ambiguous || prior.source!==pair.source)) {
        prior.ambiguous=pair.ambiguous=true
      }
    }
    if (s.pending.length>=128) s.pending.shift()
    s.pending.push(pair)
    const context=[...(e.context??[]),'Use English for conversational replies. Preserve literal text, code, and explicitly requested output languages.']
    // This is the only dispatch. A rejected downstream call is never retried.
    let accepted
    try {
      deadline.cancel()
      waiting?.cancel()
      accepted=await next({...e,text:reply.text,context})
      confirmed=epoch===s.epoch && !pair.recalled && accepted?.text===reply.text && !accepted.drop
      if (confirmed) s.submitted=pair.subject
      return accepted
    } finally {
      if (epoch===s.epoch && (!accepted || accepted.drop || accepted.text!==reply.text)) {
        s.pending=s.pending.filter(x=>x!==pair)
      }
    }
  } finally {
    release(confirmed)
    deadline.cancel()
    next.signal.removeEventListener?.('abort',abort)
    if (epoch===s.epoch) s.inflight--
    waiting?.cancel()
    if (s.status===release) {
      s.status=null
      $.ui.status(undefined)
    }
  }
}

export function forgetRecalled(s,text) {
  // Up can take every queued prompt back into the editor joined by newlines.
  // Don't change the buffer. Only discard our tentative topic and echo links.
  if (!text || !s.pending.some(x=>x.queued)) return
  const queued=s.pending.filter(x=>x.queued)
  for (const form of ['source','text']) {
    const joined=queued.map(x=>x[form]).join('\n')
    if (text!==joined && !text.startsWith(joined+'\n')) continue
    for (const pair of queued) pair.recalled=true
    s.pending=s.pending.filter(x=>!x.recalled)
    s.submitted=s.delivered
    break
  }
}

export function schedule($,s,text,delay) {
  cancelDraft(s)
  if (!s.ready || !s.preview || s.mode==='off' || text.length>1800 ||
      !/\p{Script=Han}/u.test(text) || /^\s*[!/]/.test(text) || /\[(?:Pasted|Image)/i.test(text)) return
  const draft={text,topic:topicHint(s.submitted?.id,text)}
  s.draft=draft
  s.timer=$.clock.after(delay,()=>{
    if (s.draft===draft) draft.promise=run($,s,{op:'preview',to:'en',text,topic:draft.topic},draft)
  })
}
