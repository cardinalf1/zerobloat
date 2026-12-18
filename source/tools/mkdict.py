# Build a compact WordNet 3.1 dictionary + thesaurus pack for zeroBloat (.zbdict, gzip JSON)
import json, gzip, sys, os, re
D = sys.argv[1]; OUT = sys.argv[2]
POS = {'n':'noun','v':'verb','a':'adj','s':'adj','r':'adv'}
files = {'n':'noun','v':'verb','a':'adj','r':'adv'}
syn = {}   # (pos,offset) -> dict
for p, f in files.items():
    for line in open(os.path.join(D, 'data.'+f), encoding='latin-1'):
        if line.startswith('  '): continue
        head, _, gloss = line.partition(' | ')
        t = head.split()
        off, sstype, wc = t[0], t[2], int(t[3], 16)
        words = [t[4+2*i].replace('_',' ') for i in range(wc)]
        words = [re.sub(r'\((a|p|ip)\)$', '', w) for w in words]
        k = 4+2*wc; pc = int(t[k]); k += 1; ptrs = []
        for i in range(pc):
            sym, poff, ppos, st = t[k:k+4]; k += 4; ptrs.append((sym, ppos, poff, st))
        gloss = gloss.strip()
        ex = re.findall(r'"([^"]+)"', gloss)
        de = re.split(r';\s*"', gloss)[0].strip().rstrip(';').strip()
        syn[(p if sstype!='s' else 'a', off)] = {'p': POS[sstype], 'd': de, 'x': ex[:2], 'w': words, 'ptr': ptrs}
def key(ppos, off): return ('a' if ppos=='s' else ppos, off)
ids = {k:i for i,k in enumerate(syn)}
S = []
for k, s in syn.items():
    sim, ant, hyp = [], [], []
    for sym, ppos, poff, st in s['ptr']:
        kk = key(ppos, poff)
        if kk not in ids: continue
        if sym == '!':
            tw = int(st[2:], 16); tgt = syn[kk]['w']
            ant.append(tgt[tw-1] if tw else tgt[0])
        elif sym == '&' : sim.append(ids[kk])
        elif sym in ('@','@i') and len(hyp) < 2: hyp.append(ids[kk])
    S.append([s['p'][0], s['d'], s['x'], s['w'], sorted(set(ant)), sim[:6], hyp])
W = {}
for p, f in files.items():
    for line in open(os.path.join(D, 'index.'+f), encoding='latin-1'):
        if line.startswith('  '): continue
        t = line.split(); lemma = t[0].replace('_',' '); n = int(t[2]); pc = int(t[3])
        offs = t[6+pc: 6+pc+n]
        W.setdefault(lemma, []).extend(ids[(p, o)] for o in offs if (p,o) in ids)
data = {'zb':1, 'kind':'zerobloat-dictionary', 'name':'WordNet 3.1 (Princeton)', 'license':'WordNet 3.1 license (free use, see wordnet.princeton.edu/license-and-commercial-use)', 'version':'3.1', 'synsets': S, 'words': W}
raw = json.dumps(data, separators=(',',':'), ensure_ascii=False).encode()
open(OUT, 'wb').write(gzip.compress(raw, 9))
print(len(S), 'synsets', len(W), 'words', round(len(raw)/1e6,1), 'MB raw', round(os.path.getsize(OUT)/1e6,1), 'MB gz')
