"""Re-anchor ticket evidence lines to rebuilt evidence packs. Usage: python3 tools/remap.py tickets/tickets.json ../identity-lab/evidence-packs"""
import json,re,sys,difflib
import pathlib
P=str(pathlib.Path(sys.argv[2])/'packs')+'/'
d=json.load(open(sys.argv[1]))
norm=lambda s: re.sub(r'\d+','#',s)
low=[];changed=0;cache={}
def pack(i):
    if i not in cache: cache[i]=json.load(open(P+i+'.json'))
    return cache[i]
for t in d['tickets']:
    p=pack(t['pack'])
    for e in t['evidence']:
        lines=[l['text'] for x in p['tools'] if x['tool']==e['tool'] for l in x['lines']]
        if e['text'] in lines: continue
        best=max(lines,key=lambda s: difflib.SequenceMatcher(None,norm(e['text']),norm(s)).ratio(),default=None)
        r=difflib.SequenceMatcher(None,norm(e['text']),norm(best or '')).ratio()
        if r<0.9: low.append((t['id'],e['tool'],round(r,2),e['text'][:90],(best or '')[:90]))
        e['text']=best;changed+=1
    alltext='\n'.join(l['text'] for x in p['tools'] for l in x['lines'])
    for h in t['hints']:
        for frag in re.findall(r'“(.+?)”',h):
            f=frag.replace('\\"','"')
            if f not in alltext: low.append((t['id'],'hint fragment',0,f[:90],''))
json.dump(d,open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
print('re-anchored',changed); [print(x) for x in low]
