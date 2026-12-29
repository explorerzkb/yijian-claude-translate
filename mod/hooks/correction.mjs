// The editor is a plugin Input in a pane. Never put the text in a command,
// a chat draft, ui.close.value, the worker, an external request or disk.
const id='cct-correction'

export async function correct($,s) {
  if (!s.ready || s.check || s.inflight || s.editor || !['zh','both'].includes(s.mode))
    return {text:'请在中文或双语模式空闲时订正。'}
  const target=s.latest
  const row=target && s.rows.get(target.key)
  if (!row?.editable || !row.done || row.error || !row.text || row.text===target.text || row.text.length>700)
    return {text:'只支持最近已译完的单段短答。代码、路径、数字和排版保持原样。'}
  const editor={target,value:row.local??row.text}
  s.editor=editor
  try {
    const closed=await $.ui.open({id,title:'订正译文',focus:true,rows:12,closeOnEscape:true,wait:true})
    if (!closed?.isPlaced) {
      await $.ui.close({id})
      return {text:'当前终端无法显示订正框。'}
    }
    if (s.editor!==editor || s.latest!==target || s.rows.get(target.key)!==row ||
        closed.origin?.kind!=='plugin' || !editor.accepted) return {}
    const text=editor.value.trim()
    const local=text && text!==row.text?text:undefined
    const delta=(local?.length??0)-(row.local?.length??0)
    row.local=local
    row.units+=delta
    s.units+=delta
    $.ui.invalidate('ui.render')
    $.ui.toast(local?'已订正 · 仅当前会话显示':'已恢复自动译文。')
    return {}
  } catch {return {text:'订正框未完成操作，请核对当前显示。'}}
  finally {if (s.editor===editor) s.editor=null}
}

export function correctionPane($,s,e,next) {
  const editor=s.editor
  if (!editor || e.surface!=='terminal') return next(e)
  const {Box,Text,Input}=$.ui.resolve(e)
  return Box({flexDirection:'column',children:[
    Text({bold:true,children:['本地订正 · 不发送']}),
    Box({overflowY:'scroll',children:[Text({dimColor:true,children:[editor.target.text]})]}),
    Input({key:'wording',autoFocus:true,rows:4,value:editor.value,submitLabel:'保存',
      onInput:value=>{if (s.editor===editor && !editor.accepted) editor.value=value},
      onSubmit:async value=>{
        if (s.editor!==editor || editor.accepted) return
        if (value.length>700 || /[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]|\]\s*\(|https?:\/\//i.test(value)) {
          $.ui.toast('请只填写一段短文字，不含链接或控制字符。')
          return
        }
        editor.accepted=true
        editor.value=value
        try {await $.ui.close({id})}
        catch {editor.accepted=false;$.ui.toast('订正框尚未关闭，按 Esc 可取消。')}
      }}),
    Text({dimColor:true,children:['回车保存 · 清空回车恢复自动译文 · Esc 取消']})
  ]})
}
