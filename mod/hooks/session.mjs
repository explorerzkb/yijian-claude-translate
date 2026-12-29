import {channel} from './channel.mjs'
import {nodePath} from '../runtime.mjs'

export const reasons = {
  private:'可能含凭据、控制符或保留符号', literal:'字面量校验失败', size:'段落太长，请拆分',
  structure:'译文不完整或格式异常', language:'目标语言校验失败', intent:'问句可能被译成了指令', negation:'请核对否定条件',
  approval:'同意的条件或授权人可能有变', retraction:'译文可能把撤回要求说成了已回退操作',
  direction:'新旧、左右或数量界限可能相反', condition:'译文可能遗漏执行前提', status:'通过和失败可能被颠倒',
  command:'译文意外引入命令', auth:'请检查翻译密钥', permissions:'请检查本地文件权限',
  config:'翻译配置不可用', network:'翻译服务不可用', timeout:'翻译超时', limit:'翻译服务限流',
  cancel:'已经取消', version:'尚未核对这个 CC 版本或接口', busy:'待处理消息过多',queue:'前一条消息仍在提交',
  predecessor:'前一条未确认送达，请先核对两条的顺序'
}
export function drop(code) { return {drop:'未提交 · '+(reasons[code] || reasons.network)+'。检查后重新回车。'} }

export function worker($,s) {
  return s.worker??=channel($,nodePath,s.id,s.held)
}
export function run($,s,request,control) {
  return worker($,s).request(request,control)
}
export function cancelDraft(s,submitting=false) {
  s.revision=(s.revision??0)+1
  s.timer?.cancel()
  s.timer=null
  // Enter can raise 'clear' before prompt.submit. The submit hook checks
  // equality of the expanded final text before consuming any started job.
  if (!submitting || !s.draft?.promise) {
    s.draft?.cancel?.()
    s.draft=null
  }
}
export function clearProposal(s) {
  s.proposal?.timer?.cancel()
  s.proposal=null
  const peek=s.peek
  s.peek=null
  if (peek) {peek.timer?.cancel();peek.refresh()}
}
export function stopReview(s) {
  s.review?.cancel?.()
  s.review=null
}

export function reset(s) {
  s.epoch++
  stopReview(s)
  clearProposal(s)
  s.worker?.close()
  s.worker=null
  cancelDraft(s)
  s.check=false
  s.latest=null
  s.editor=null
  s.input=true
  s.lastView='zh'
  s.preview=false
  s.recent=[]
  s.pending=[]
  s.submitted=undefined
  s.delivered=undefined
  s.rows=new Map()
  s.units=0
  s.sourceUnits=0
  s.cold=new Set()
  s.fresh=new Map()
  s.currentReplies=new Map()
  s.queue=[]
  s.active=0
  s.inflight=0
  s.tail=Promise.resolve()
}
