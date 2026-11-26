#!/usr/bin/env python3
"""Deterministic structural discovery ledger. No claim of semantic comprehension."""
import argparse, hashlib, json, os, subprocess, tempfile
from pathlib import Path
SKIP={'.git','.agent-work','.agents','.discovery','node_modules','.venv','venv','dist','build','coverage','__pycache__','.next','.idea','.toolkit-backups'}
DOCS_PREFIX='docs/architecture/'  # generated architecture docs are output, never source
SKIP_SUFFIX={'.pyc','.class','.o','.so','.dll','.exe','.png','.jpg','.jpeg','.gif','.webp','.pdf','.zip','.rar','.lock'}

def git(root,*args):
 try:
  z=subprocess.run(['git','-C',str(root),*args],capture_output=True,check=True)
  return z.stdout.decode('utf-8','replace').strip()
 except (subprocess.CalledProcessError,FileNotFoundError):return ''
def inventory(root):
 tracked=git(root,'ls-files','-z','--cached','--others','--exclude-standard')
 if tracked:
  names=[x for x in tracked.split('\0') if x]
 else:
  names=[str(p.relative_to(root)) for p in root.rglob('*') if p.is_file()]
 src=[];excluded={}
 for rel in sorted(set(names)):
  p=Path(rel)
  if any(part in SKIP or part.startswith('.git') for part in p.parts) or p.suffix.lower() in SKIP_SUFFIX or rel.startswith(DOCS_PREFIX):
   excluded[rel]='generated, dependency, metadata, or non-source artifact';continue
  if (root/p).is_file():src.append(rel)
 return src,excluded

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def write(p,data):
 p.parent.mkdir(parents=True,exist_ok=True)
 fd,tmp=tempfile.mkstemp(prefix='.checkpoint-',dir=str(p.parent))
 try:
  with os.fdopen(fd,'w') as f:json.dump(data,f,indent=2,ensure_ascii=False);f.write('\n')
  os.replace(tmp,p)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
def main():
 ap=argparse.ArgumentParser(description=__doc__)
 ap.add_argument('command',choices=['init','sync','add-unit','assign','mark','status','audit','review-mechanisms'])
 ap.add_argument('--root',default='.')
 ap.add_argument('--unit');ap.add_argument('--status',choices=['pending','in_progress','documented','verified','blocked'])
 ap.add_argument('--files',default='');ap.add_argument('--docs',default='');ap.add_argument('--note',default='')
 a=ap.parse_args();root=Path(a.root).resolve();path=root/'docs/architecture/.discovery/checkpoint.json'
 data=json.loads(path.read_text()) if path.exists() else {'schema_version':1,'revision':'','files':{},'excluded':{},'units':{},'notes':[],'mechanism_reviews':{}}
 data.setdefault('mechanism_reviews',{})
 if a.command in ('init','sync'):
  src,excluded=inventory(root); old=data['files']; rev=git(root,'rev-parse','HEAD') or 'no-git-head'
  data['files']={f:old.get(f,{'units':[],'fingerprint':None}) for f in src}
  for f in src:
   fingerprint=sha(root/f)
   if data['files'][f].get('fingerprint') and data['files'][f]['fingerprint']!=fingerprint:
    for u in data['files'][f]['units']:
     if u in data['units']:
      data['units'][u]['status']='in_progress';data['units'][u]['note']='Source changed; revalidate evidence';data['mechanism_reviews'].pop(u,None)
   data['files'][f]['fingerprint']=fingerprint
  data['revision']=rev;data['excluded']=excluded
  # retain previously referenced missing files as unresolved note
  removed=set(old)-set(src)
  if removed:data['notes'].append('Removed since earlier inventory: '+', '.join(sorted(removed)[:40]))
  write(path,data)
 elif a.command=='add-unit':
  if not a.unit:ap.error('--unit required')
  data['units'].setdefault(a.unit,{'status':'pending','files':[],'docs':[],'note':'','revision':None})
  write(path,data)
 elif a.command=='assign':
  if not a.unit or not a.files:ap.error('--unit and --files required')
  unit=data['units'].setdefault(a.unit,{'status':'pending','files':[],'docs':[],'note':'','revision':None})
  for f in a.files.split(','):
   f=f.strip()
   if f not in data['files']:ap.error(f'file not in inventory: {f}')
   if a.unit not in data['files'][f]['units']:data['files'][f]['units'].append(a.unit)
   if f not in unit['files']:unit['files'].append(f)
  write(path,data)
 elif a.command=='review-mechanisms':
  if not a.unit or not a.files or not a.note.strip():ap.error('review-mechanisms requires --unit, --files, and nonempty --note')
  unit=data['units'].get(a.unit)
  if not unit:ap.error('unknown unit')
  reviewed={x.strip() for x in a.files.split(',') if x.strip()}
  if not reviewed.issubset(set(unit['files'])):ap.error('reviewed files must be assigned to the unit')
  data['mechanism_reviews'][a.unit]={'files':sorted(reviewed),'note':a.note.strip(),'revision':data['revision'],'fingerprints':{f:data['files'][f]['fingerprint'] for f in reviewed}}
  write(path,data)
 elif a.command=='mark':
  if not a.unit or not a.status:ap.error('--unit and --status required')
  unit=data['units'].get(a.unit)
  if unit is None:ap.error('unit does not exist: use add-unit')
  if a.status=='verified' and (not unit['files'] or not (unit['docs'] or a.docs)):
   ap.error('verified requires assigned source files and generated documentation')
  if a.status=='verified':
   review=data['mechanism_reviews'].get(a.unit)
   if not review or set(review['files']) != set(unit['files']) or review['revision'] != data['revision'] or any(data['files'][f]['fingerprint'] != review['fingerprints'].get(f) for f in review['files']):
    ap.error('verified requires current mechanism review of all assigned source files')
  if a.docs:
   docs=[x.strip() for x in a.docs.split(',') if x.strip()]
   for d in docs:
    if not d.startswith('docs/architecture/') or not (root/d).is_file():ap.error('missing architecture document: '+d)
   unit['docs']=sorted(set(unit['docs']+docs))
  unit['status']=a.status;unit['revision']=data['revision'];unit['note']=a.note
  write(path,data)
 unassigned=[f for f,v in data['files'].items() if not v['units']]
 unfinished={k:v['status'] for k,v in data['units'].items() if v['status']!='verified'}
 stale=[k for k,v in data['units'].items() if v['status']=='verified' and v.get('revision')!=data['revision']]
 report={'revision':data['revision'],'in_scope_files':len(data['files']),'excluded_files':len(data['excluded']), 'classified_files':len(data['files'])-len(unassigned),'unassigned_files':unassigned,'unfinished_units':unfinished,'stale_units':stale,'verified_units':sum(v['status']=='verified' for v in data['units'].values()),'mechanism_reviewed_units':len(data['mechanism_reviews']), 'semantic_coverage':'requires human/agent evidence review; not automatically verified'}
 print(json.dumps(report,indent=2,ensure_ascii=False))
 if a.command=='audit' and (unassigned or unfinished or stale):raise SystemExit(2)
if __name__=='__main__':main()
