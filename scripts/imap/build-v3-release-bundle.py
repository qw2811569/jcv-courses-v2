#!/usr/bin/env python3
"""Produce an IMAP-only code closure from an accepted runtime template.
No dependency install occurs here or on production. Template manifest/hash is
pinned; code and adopted research references come from the candidate checkout.
"""
import argparse,hashlib,json,pathlib,shutil,subprocess,tarfile
from release_bundle_dependencies import adoption_dependencies

base='lecture/新手投資講座/industry-map/'

def template_source_paths(root,manifest):
 replace=[row['path'] for row in manifest['files'] if row['path'].startswith(base) or row['path'].startswith('docs/specs/imap/reviews/')]
 replace += [base+p for p in ['engine/score-engine-v2.mjs','schema/rubric-v2.schema.json','research/rubric/2026-10-09-negval.json','research/judgment/2026-10-09-c.json','research/approvals/2026-10-09-c.json','research/proposals/2026-10-09-negval-adopted.json','research/reviews/2026-10-09-rubric-v2-codex-review-r2.md']]
 # Complete runtime closure including CSS/client/font assets; keep authorized research unchanged.
 for directory in ['pipeline', 'lib', 'engine', 'render', 'schema']:
  for p in sorted((root/base/directory).rglob('*')):
   if p.is_file() and p.name not in ['build-page-v2-preview.mjs', 'verify-page-v2-preview.mjs', 'serve-page-v2-preview.mjs', 'verify-page-v3-preview.mjs', 'fixture-adapter.mjs', 'run-core.mjs', 'run-sandbox.mjs'] and not p.name.endswith('.test.mjs') and '/test/' not in str(p) and p.suffix in ['.mjs', '.js', '.cjs', '.css', '.json', '.woff2', '.txt']:
    replace.append(str(p.relative_to(root)))
 replace += ['docs/specs/imap/reviews/2026-10-09-page-v2-r3-claude-review.md', 'docs/specs/imap/reviews/2026-10-09-early-run-claude-review.md', 'docs/specs/imap/reviews/2026-10-09-page-v3-claude-review.md']
 replace = sorted(set(replace))
 return replace

def source_paths(root,manifest):
 return sorted(set(template_source_paths(root,manifest)) | set(adoption_dependencies(root)['files']))

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--template',required=True);parser.add_argument('--out',required=True);parser.add_argument('--template-manifest-sha256',default='0fb5ca5c7449c112eff020389cf3c63973b6a431e075e88c238c8cc5bcca17e1');parser.add_argument('--base-program-bundle-sha256',default='efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996');args=parser.parse_args()
 accepted_templates={
  ('0fb5ca5c7449c112eff020389cf3c63973b6a431e075e88c238c8cc5bcca17e1','efe32531f98e5b1357e794932d748780e420fcdfb354844ce474fa9bc22ba996'),
  ('c9aba62793a96d4e5aed1c82eacb5bd92d24667fcef3ba81f855575eaa130e9e','956a5f3c336932d9196a132eeb355b984a0c093eb2307bd2e0289333a7ffeb18')}
 if (args.template_manifest_sha256,args.base_program_bundle_sha256) not in accepted_templates:raise RuntimeError('unaccepted template identity')
 root=pathlib.Path(__file__).resolve().parents[2];template=pathlib.Path(args.template);out=pathlib.Path(args.out);out.mkdir(parents=True,exist_ok=True);stage=out/'payload'
 def h(p):return hashlib.sha256(p.read_bytes()).hexdigest()
 manifest=json.loads((template/'bundle-manifest.json').read_text())
 if h(template/'bundle-manifest.json')!=args.template_manifest_sha256:raise RuntimeError('template manifest drift')
 for row in manifest['files']:
  if h(template/row['path'])!=row['sha256']:raise RuntimeError('template file drift: '+row['path'])
 if stage.exists():raise RuntimeError('output already exists')
 shutil.copytree(template,stage,symlinks=True)
 replace=source_paths(root,manifest)
 for path in replace:
  if not (root/path).is_file():raise RuntimeError('source unavailable: '+path)
  (stage/path).parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(root/path,stage/path)
 shutil.copyfile(root/'scripts/imap/units/jcv-imap.timer', stage/'ops/jcv-imap.timer')
 commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip();manifest['sourceCommit']=commit
 manifest['o1Extension']={'purpose':'IMAP v3.4 candidate; evidence copy and scheduling reliability; staging only; no production authorization; judgment/rubric/schema unchanged','baseProgramBundleSha256':args.base_program_bundle_sha256,'sourceCommit':commit}
 manifest['files']=[{'path':str(p.relative_to(stage)),'bytes':p.stat().st_size,'sha256':h(p)} for p in sorted(stage.rglob('*')) if p.is_file() and not p.is_symlink() and p.name!='bundle-manifest.json']
 (stage/'bundle-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
 # Deterministic uncompressed archive; never include .git, secrets or archive.
 def bundle(paths,name):
  with tarfile.open(out/name,'w',format=tarfile.PAX_FORMAT) as t:
   for path in sorted(paths):
    p=stage/path;info=t.gettarinfo(str(p),arcname=path);info.uid=info.gid=0;info.uname=info.gname='';info.mtime=0;info.mode=0o777 if p.is_symlink() else 0o644
    if p.is_symlink():t.addfile(info)
    else:
     with p.open('rb') as f:t.addfile(info,f)
  bundlepath=out/name;return {'path':str(bundlepath),'sha256':h(bundlepath),'bytes':bundlepath.stat().st_size}
 code=bundle([str(p.relative_to(stage)) for p in stage.rglob('*') if p.is_file() or p.is_symlink()],'code.tar')
 data=None
 receipt={'sourceCommit':commit,'templateManifestSha256':h(template/'bundle-manifest.json'),'manifestSha256':h(stage/'bundle-manifest.json'),'code':code,'judgment':data,'timerSha256':h(stage/'ops/jcv-imap.timer'),'files':len(manifest['files'])};(out/'bundle-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n');print(json.dumps(receipt,indent=2))

if __name__ == '__main__':main()
