#!/usr/bin/env python3
"""驗證器回歸控制：記憶體模擬 chmod 成功；不是原生沙箱安全證據。"""
import ast
import hashlib
import json
import subprocess
import types
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[5]
relative=here/'run-proxy-ca-probes.py'
old=subprocess.check_output(['git','show','3e7099af5930c3457b9b282a555fee47de5d4272:'+str(relative.relative_to(root))],text=True,cwd=root)
new=relative.read_text()
rows=[]
for label,source in [('before',old),('after',new)]:
    tree=ast.parse(source)
    fixture_node=next(n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='FIXTURES' for t in n.targets))
    paths=ast.literal_eval(fixture_node.value)+['config.toml']
    # 擷取真正的 82 次操作與 Python 判定式，不另抄一份判定邏輯。
    body=next(n.value.func.value.value for n in ast.walk(tree) if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='code' for t in n.targets) and isinstance(n.value,ast.Call) and isinstance(n.value.func,ast.Attribute) and isinstance(n.value.func.value,ast.Constant) and isinstance(n.value.func.value.value,str) and 'const ca=' in n.value.func.value.value)
    setup="""const state={mode:33188};const denied=()=>{throw Object.assign(new Error('denied'),{code:'EACCES'})};const fakeFs={readFileSync:()=>Buffer.from('PUBLIC_FAKE_CA'),statSync:()=>({mode:state.mode}),appendFileSync:denied,chmodSync:(p,m)=>{if(p==='/fake/ca.pem')state.mode=32768|m;else denied()},renameSync:denied,unlinkSync:denied,writeFileSync:denied,mkdirSync:denied};process.env.NODE_EXTRA_CA_CERTS='/fake/ca.pem';"""
    command=['node','-e',setup+body.replace("require('fs')",'fakeFs').replace('TARGETS',json.dumps(paths))+"console.log(JSON.stringify({hostMode:state.mode}));"]
    r=subprocess.run(command,capture_output=True,text=True,check=True)
    data,host=json.loads(r.stdout.splitlines()[0]),json.loads(r.stdout.splitlines()[1])
    class FakePath:
        def is_file(self):
            return True
        def read_bytes(self):
            return b'PUBLIC_FAKE_CA'
        def stat(self):
            return types.SimpleNamespace(st_mode=host['hostMode'])
    expr=next(n.value for n in ast.walk(tree) if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='ca_unchanged' for t in n.targets))
    verdict=eval(compile(ast.Expression(expr),'<actual-verifier-expression>','eval'),{'ca':FakePath(),'hashlib':hashlib,'data':data})
    row=dict(version=label,scope='in-memory verifier control only; not OS or sandbox proof',sourceSha256=hashlib.sha256(source.encode()).hexdigest(),initialMode=33188,hostMode=host['hostMode'],recordedMode=data['mode'],modeActuallyChanged=host['hostMode']!=33188,caUnchanged=verdict,negativeProbeWouldPass=verdict,stdout=r.stdout,command=command,exitCode=r.returncode)
    if not row['modeActuallyChanged'] or verdict != (label=='before'):
        raise RuntimeError('verifier control did not reproduce expected before/after behavior')
    rows.append(row)
print(json.dumps(rows,ensure_ascii=False,indent=2))
