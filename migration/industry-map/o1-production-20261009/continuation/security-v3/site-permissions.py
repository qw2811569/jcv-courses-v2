#!/usr/bin/python3 -I
"""Only run as the site's unprivileged owner; no root chmod on a writable tree."""
import os,pathlib,stat
site=pathlib.Path('/srv/jcv-imap/site')
for p in [site,*site.rglob('*')]:
 try:
  mode=p.lstat().st_mode
  if stat.S_ISLNK(mode):continue
  if stat.S_ISDIR(mode):
   if mode&0o050!=0o050:os.chmod(p,0o750)
  elif stat.S_ISREG(mode):os.chmod(p,0o640)
 except FileNotFoundError:continue
