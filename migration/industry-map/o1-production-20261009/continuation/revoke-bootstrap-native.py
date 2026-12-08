import pathlib,json,os
from datetime import datetime
from zoneinfo import ZoneInfo
pub=pathlib.Path('/tmp/imap-bootstrap.pub').read_text().split()[1]
p=pathlib.Path('/home/chenkuichen/.ssh/authorized_keys');lines=p.read_text().splitlines();matches=sum(pub in x for x in lines);new='\n'.join(x for x in lines if pub not in x)+'\n';p.write_text(new);os.chmod(p,0o600)
print(json.dumps({'at':datetime.now(ZoneInfo('Asia/Taipei')).strftime('%Y-%m-%d(%a) %H:%M:%S%z'),'bootstrapAuthorizedKeyLinesRemoved':matches,'otherAuthorizedKeyLinesPreserved':len(lines)-matches,'privateKeyRead':False}))
