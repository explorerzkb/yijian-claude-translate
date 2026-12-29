import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'

test('独立安装与更新不启动客户端，缺密钥可续，凭据绑定端点，参数原样转交给假入口',t=>{
  const HOME=fs.mkdtempSync(path.join(os.tmpdir(),'yi jian-'))
  t.after(()=>fs.rmSync(HOME,{recursive:true,force:true}))
  const dir=HOME+'/.local/share/cc-translate/main',app=dir+'/start'
  const stub=HOME+'/fake client'
  fs.writeFileSync(stub,'#!/bin/sh\nprintf "%s\\n" "$@"\n',{mode:0o700})
  function run(file,args,code=0,input=''){
    const r=spawnSync(file,args,{env:{HOME,PATH:path.dirname(process.execPath)+':/usr/bin:/bin'},input,encoding:'utf8'})
    assert.equal(r.status,code,r.stderr)
    return r.stdout
  }
  run('bash',['bin/setup','../unsafe'],2)
  run('bash',['bin/setup'])
  assert.match(run(app,['--doctor'],3),/NEED_KEY/)
  run(app,['--via',stub],3)
  const first=fs.readdirSync(dir).find(x=>x.startsWith('build.'))
  const secret='sk-'+'dummy'
  assert.equal(run(process.execPath,[dir+'/'+first+'/bin/key.mjs',dir],0,secret),'')
  assert.equal(fs.statSync(dir+'/'+fs.readdirSync(dir).find(x=>x.endsWith('.key'))).mode&0o777,0o600)
  run('bash',['bin/setup'])
  assert.match(run(app,['--doctor']),/READY_LOCAL/)
  const args=run(app,['--via',stub,'--resume','a b']).trim().split('\n')
  assert.equal(args[0],'--plugin-dir')
  assert.equal(path.dirname(args[1]),dir)
  assert.notEqual(path.basename(args[1]),first)
  assert.deepEqual(args.slice(2),['--resume','a b'])
  assert.equal(run(args[1]+'/previous-start',['--via',stub]).trim().split('\n')[1],dir+'/'+first)
  const cfg=dir+'/config.json'
  fs.writeFileSync(cfg,JSON.stringify({endpoint:'https://example.invalid/new',model:'test'}))
  assert.match(run(app,['--doctor'],3),/NEED_KEY/)
  fs.writeFileSync(app,'unrelated')
  run('bash',['bin/setup'],1)
  assert.equal(fs.readFileSync(app,'utf8'),'unrelated')
})
