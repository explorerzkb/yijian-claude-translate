import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {profile} from '../bench/profile.mjs'
import {timings,matchedDelays,utterances,voice} from '../bench/voice.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('只聚合日记中的非空文字，忽略文件链接、凭据、标题和录音',async()=>{
  const rows=await utterances([
    '# 忽略本地标题',
    '[09:10:00](录音名字.mp3) 那个终端呢？',
    '09:10:05 密码=测试内容',
    '09:10:06 用户口述 Cloud Code',
    '09:10:08 ',
    '10:15:18 我刚才说的是中断，不是强制退出。'
  ],{32456:'zhōng',20013:'zhōng',31471:'duān',26029:'duàn'})
  assert.equal(rows.counts.records,5)
  assert.equal(rows.counts.empty,1)
  assert.equal(rows.length.n,3)
  assert.equal(rows.terms.claudeCodePossible,1)
  assert.equal(rows.phonetic['终端'],1)
  assert.equal(rows.phonetic['中断'],1)
  assert.doesNotMatch(JSON.stringify(rows),/录音名字|测试内容|用户口述|强制退出|本地标题|09:10/)
})
test('只用时间相符的完整转写对齐 Codex，结果无原文及绝对时间',async()=>{
  const index=new Map()
  const spoken='这里换成更淡的灰色吧。'
  const data=[
    '23:59:57.000 INFO  [             task.py:79 ] [;] 触发：开始录音',
    '23:59:57.002 DEBUG [         recorder.py:133] 录音开始，时间戳: 1800000000.002',
    '23:59:59.000 INFO  [             task.py:112] [;] 释放：完成录音',
    '00:00:00.000 INFO  [ result_processor.py:194] 收到最终识别结果: '+spoken+', 时延: 1.00s',
    '00:00:00.002 DEBUG [ result_processor.py:262] 当前活动窗口: WindowsTerminal.exe',
    '00:00:00.030 DEBUG [        clipboard.py:134] 已发送粘贴命令 (Ctrl+V)',
    '00:00:00.530 INFO  [             task.py:79 ] [;] 触发：开始录音'
  ]
  const stats=await timings(data,index)
  assert.equal(stats.terminal.releaseToOutputMs.p50,1030)
  assert.equal(stats.terminal.durationsMs.p50,2000)
  assert.equal(stats.terminal.nextPressWithin60sMs.p50,500)
  const message=(t,s)=>JSON.stringify({timestamp:new Date(t).toISOString(),type:'event_msg',payload:{type:'user_message',message:s}})+'\n'
  await profile([Readable.from([message(1800000002930,spoken),message(1800000004030,spoken+'！'),message(1800000005030,spoken)])],index)
  const summary=matchedDelays(index)
  assert.equal(summary.exactOne.n,1)
  assert.equal(summary.paste.p50,2000)
  assert.doesNotMatch(JSON.stringify([summary,stats]),/灰色|1800000|WindowsTerminal|23:59/)
})
test('拒绝越界日记和非指定文件',async()=>{
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'voice-sample-'))
  try {
    const base=path.join(parent,'CapsWriter-Offline')
    const month=path.join(base,'2026','12')
    fs.mkdirSync(month,{recursive:true})
    fs.writeFileSync(path.join(month,'01.md'),'14:44:10 合成用例一。')
    fs.writeFileSync(path.join(parent,'elsewhere'),'14:44:11 不应该读到。')
    fs.symlinkSync(path.join(parent,'elsewhere'),path.join(month,'02.md'))
    fs.writeFileSync(path.join(month,'03.mp3'),'14:44:11 不应该读到。')
    const summary=await voice(base)
    assert.equal(summary.days,1)
    assert.equal(summary.speech.length.n,1)
    await assert.rejects(voice(parent))
  } finally {fs.rmSync(parent,{recursive:true,force:true})}
})
test('整段插入、逐字键入和局部改字使用不同预译延迟',async()=>{
  const {previewDelay}=await import('../mod/hooks/speech.mjs')
  const text='先把折叠按钮移到标题旁边吧。'
  assert.equal(previewDelay({text:'',end:0,inputText:text},{text}),250)
  assert.equal(previewDelay({text:text.slice(0,-1),end:text.length-1,inputText:'。'},{text}),650)
  assert.equal(previewDelay({text:'起草',end:0,inputText:text},{text:text+'起草'}),650)
  assert.equal(previewDelay({text:'',end:0,inputText:text.slice(0,-1)},{text:text.slice(0,-1)}),650)
})
