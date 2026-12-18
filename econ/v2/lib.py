# v2 lesson helpers (study-lesson-architect). Block types per v2/NEW_BLOCKS_SPEC.md
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from ixbuild import ix as _ix
def S(title): return {"type":"screen","title":title}
def M(md): return {"type":"md","md":md}
def R(md,label=None):
    b={"type":"callout","tone":"rule","md":md}
    if label: b["label"]=label
    return b
def DEF(md,label="Exam definition · write it word for word"): return {"type":"callout","tone":"def","label":label,"md":md}
def TRAP(md,label="Examiner trap"): return {"type":"callout","tone":"trap","label":label,"md":md}
def P(stem,options,answer,feedback,reveal=""): return {"type":"predict","stem":stem,"options":options,"answer":answer,"feedback":feedback,"reveal":reveal}
def CK(stem,options,answer,feedback,solution=""): return {"type":"mcq","stem":stem,"options":options,"answer":answer,"feedback":feedback,"solution":solution}
def IX(name,title,height=560): return {"type":"interactive","title":title,"height":height,"html":_ix(name)}
def T(head,rows,title=None):
    b={"type":"table","head":head,"rows":rows}
    if title: b["title"]=title
    return b
def CLOZE(term,text): return {"type":"cloze","term":term,"text":text}
def FADED(title,steps):
    out=[]
    for s in steps:
        if isinstance(s,str): out.append({"md":s})
        else: out.append({"md":s[0],"blank":True,"options":s[1],"answer":s[2]})
    return {"type":"faded","title":title,"steps":out}
def SORT(title,buckets,items): return {"type":"sort","title":title,"buckets":buckets,"items":[{"text":t,"bucket":b,"why":w} for t,b,w in items]}
def CHAIN(stem,slots,feedback): return {"type":"chain","stem":stem,"slots":[{"label":l,"options":o,"answer":a} for l,o,a in slots],"feedback":feedback}
def ANAT(title,parts): return {"type":"anatomy","title":title,"parts":[{"label":l,"md":m} for l,m in parts]}
def BASIS(title,head,rows): return {"type":"basis","title":title,"head":head,"rows":rows}
def STEPS(title,steps): return {"type":"steps","title":title,"steps":steps}
def sub(id,title,*blocks): return {"id":id,"title":title,"blocks":list(blocks)}
