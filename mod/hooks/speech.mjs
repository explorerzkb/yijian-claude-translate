// Local paint and scheduling only. Never modify a draft, infer a microphone
// state or read CapsWriter's clipboard, hotword dictionary or history.
export function previewDelay(edit,box) {
  // A single completed insertion has a different shape from simulated typing.
  // This is a latency hint only. Pasting manually can look identical.
  const whole=edit.end===edit.text.length && edit.inputText.length>=12 &&
    box.text.endsWith(edit.inputText) && /[。！？?!…][）”」]?\s*$/.test(edit.inputText)
  return whole?250:650
}

export function speechHint(text) {
  if (typeof text!=='string' || text.length>1800 || !/\p{Script=Han}/u.test(text) ||
      /^\s*[\/!#]|[\n\r`"“”‘’「」『』{}<>[\]\\/]|(?:密码|密钥|Bearer|sk-)/i.test(text)) return
  // A cloud product and a coding assistant can be two legitimate subjects.
  // Keep both spellings intact. Suppress hints in comparisons and quotations.
  if (/比较|对比|区别|引用|原样|叫做|拼写|字面|翻译|文件名|听写成|念成|识别成|写成|不要纠正/.test(text)) return
  let match,likely
  if (/\b(?:Anthropic|Sonnet|Opus)\b/i.test(text) &&
      !/\b(?:Google|GCP|Claude\s*Code|Cloud Run|Kubernetes)\b|谷歌|云端|云开发/i.test(text)) {
    match=/\bcloud\s*code\b(?![.\w])/i.exec(text)
    likely='Claude Code'
  } else if (/口述|语音|听写|按住|热词|分号|录音|输入法/.test(text) && !/\bcaps\s*writer\b/i.test(text)) {
    match=/\bcap(?:s?trator|s?riter)\b(?![.\w])/i.exec(text)
    likely='CapsWriter'
  }
  if (!match) return
  return [
    {start:match.index,end:match.index+match[0].length,underline:true},
    {start:text.length,end:text.length,dimColor:true,virtualText:'  〔是 '+likely+' 吗？〕'}
  ]
}
