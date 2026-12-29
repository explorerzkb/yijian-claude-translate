import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {lab,host,button} from './lab.mjs'

async function service(t){
  const l=await lab()
  t.after(()=>l.close())
  async function request(input) {
    const call=await l.execute(['/usr/bin/env','-i','LANG=C.UTF-8',process.execPath,l.plugin+'/core/worker.mjs'],
      {stdin:JSON.stringify({session:'test',row:'row',...input}),timeoutMs:5000})
    assert.equal(call.exitCode,0)
    return JSON.parse(call.stdout)
  }
  const dir=l.profile+'/cache'
  return {l,request,dir}
}
const pair={text:'Synthetic phrase.',source:'一条合成消息。'}
test('占位符数目相同但边界改变，恢复时不把旧译文套到新布局上',async t=>{
  const {l,request,dir}=await service(t)
  const row={text:'Please wait.',to:'zh'}
  await request({...row,op:'display'})
  const [file]=fs.readdirSync(dir)
  const path=dir+'/'+file
  const data=JSON.parse(fs.readFileSync(path,'utf8'))
  assert.match(data.data.layout,/^[a-f0-9]{64}$/)
  data.data.layout='f'.repeat(64)
  data.check=createHash('sha256').update(JSON.stringify([file.slice(0,-5),data.data])).digest('hex')
  fs.writeFileSync(path,JSON.stringify(data))
  assert.ok((await request({...row,op:'read'})).miss)
  assert.equal(l.calls.length,1)
  assert.equal((await request({...row,op:'display'})).text,'请稍候。')
  assert.equal((await request({...row,op:'read'})).text,'请稍候。')
  assert.equal(l.calls.length,2)
})
test('不通过符号链接或权限宽松的目录读取、写入或清理翻译缓存',async t=>{
  const {l,request,dir}=await service(t)
  const other=l.profile+'/unrelated'
  fs.mkdirSync(other,{mode:0o700})
  fs.symlinkSync(other,dir)
  await request({...pair,op:'echo'})
  assert.deepEqual(fs.readdirSync(other),[])
  assert.ok((await request({...pair,op:'lookup'})).miss)
  fs.unlinkSync(dir)
  fs.mkdirSync(dir,{mode:0o755})
  fs.chmodSync(dir,0o755)
  await request({...pair,op:'echo'})
  assert.deepEqual(fs.readdirSync(dir),[])
  fs.chmodSync(dir,0o700)
  await request({...pair,op:'echo'})
  const file=dir+'/'+fs.readdirSync(dir)[0]
  assert.equal((await request({...pair,op:'lookup'})).text,pair.source)
  fs.renameSync(file,other+'/outside')
  fs.symlinkSync(other+'/outside',file)
  assert.ok((await request({...pair,op:'lookup'})).miss)
  fs.unlinkSync(file)
  fs.writeFileSync(file,'{"invalid":true}',{mode:0o600})
  assert.ok((await request({...pair,op:'lookup'})).miss)
  assert.equal(JSON.parse(fs.readFileSync(other+'/outside','utf8')).data,pair.source)
  assert.equal(l.calls.length,0)
})
test('手写配置出错时不意外落盘，也不请求翻译服务',async t=>{
  const {l,request,dir}=await service(t)
  for (const malformed of [{saveEcho:'false'},{saveEcho:1},{cacheHours:null},{batchSize:'1'},
      {jsonMode:0},{glossary:[]},{contextMode:'full'},{timeoutMs:-5}]) {
    l.configure(malformed)
    assert.equal((await request({...pair,op:'echo'})).error,'config')
    assert.equal((await request({text:button,to:'en',op:'send'})).error,'config')
  }
  assert.equal(fs.existsSync(dir),false)
  assert.equal(l.calls.length,0)
})
test('交换缓存或改写合法 JSON 中的译文后，只读恢复不显示错行、不补发请求',async t=>{
  const {l,request,dir}=await service(t)
  const get=(row,op)=>request({row,op,to:'zh',text:'Please wait.'})
  await get('one','display')
  const one=fs.readdirSync(dir)[0]
  await get('two','display')
  const two=fs.readdirSync(dir).find(name=>name!==one)
  const path=name=>dir+'/'+name
  const data=JSON.parse(fs.readFileSync(path(one)))
  fs.copyFileSync(path(one),path(two))
  assert.ok((await get('two','read')).miss)
  assert.equal((await get('one','read')).text,'请稍候。')
  data.data.items[0].text='请立即执行。'
  fs.writeFileSync(path(one),JSON.stringify(data))
  assert.ok((await get('one','read')).miss)
  assert.equal(l.calls.length,2)
})
test('过期、损坏、关闭保存后的历史回显都不触发重新外发',async t=>{
  const {l,request,dir}=await service(t)
  await request({...pair,op:'echo'})
  const file=dir+'/'+fs.readdirSync(dir)[0]
  fs.writeFileSync(file,'{')
  assert.ok((await request({...pair,op:'lookup'})).miss)
  fs.utimesSync(file,1,1)
  assert.ok((await request({...pair,op:'lookup'})).miss)
  assert.equal(fs.existsSync(file),false)
  for(const config of [{saveEcho:false},{cacheHours:0}]) {
    l.configure(config)
    await request({...pair,op:'echo'})
    assert.ok((await request({...pair,op:'lookup'})).miss)
    assert.deepEqual(fs.readdirSync(dir),[])
  }
  assert.equal(l.calls.length,0)
})
test('配置权限过宽或链接越界时拒绝输入，不读取配置外的内容',async t=>{
  const {l}=await service(t)
  const h=await host(l)
  const config=l.profile+'/config.json'
  fs.chmodSync(config,0o644)
  assert.match((await h.send(button)).drop,/权限/)
  fs.chmodSync(config,0o600)
  fs.renameSync(config,config+'.unrelated')
  fs.symlinkSync(config+'.unrelated',config)
  assert.match((await h.send(button)).drop,/权限/)
  assert.deepEqual(h.sent,[])
  assert.equal(l.calls.length,0)
})

test('安装重建有独立目录，旧版配置保留，清理时不影响另一份副本',async t=>{
  const {l}=await service(t)
  const before=fs.readFileSync(l.profile+'/config.json','utf8')
  l.stage('prepare')
  const builds=fs.readdirSync(l.profile).filter(v=>v.startsWith('build.'))
  assert.equal(builds.length,2)
  for(const build of builds) {
    const path=l.profile+'/'+build
    const names=fs.readdirSync(path,{recursive:true})
    for(const entry of ['core/worker.mjs','hooks/channel.mjs','hooks/register.mjs','hooks/speech.mjs',
      'hooks/transcript.mjs','hooks/session.mjs','hooks/composer.mjs','.claude-plugin/plugin.json']) assert.ok(names.includes(entry))
    assert.ok(names.every(n=>!n.endsWith('.key') && !n.includes('cache') && !n.endsWith('config.json')))
    assert.ok(fs.readFileSync(path+'/runtime.mjs','utf8').includes(JSON.stringify(process.execPath)))
  }
  l.stage('prepare','second')
  l.stage('remove','second')
  assert.equal(fs.readFileSync(l.profile+'/config.json','utf8'),before)
  assert.equal(fs.statSync(l.profile).mode&0o777,0o700)
  assert.equal(fs.statSync(l.profile+'/config.json').mode&0o777,0o600)
})
