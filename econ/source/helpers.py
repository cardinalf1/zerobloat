import sys
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from check import build as _ixbuild
def md(s): return {"type":"md","md":s.strip()}
def callout(tone,s): return {"type":"callout","tone":tone,"md":s.strip()}
def table(head,rows): return {"type":"table","head":head,"rows":rows}
def steps(title,st): return {"type":"steps","title":title,"steps":st}
def interactive(title,name,height): return {"type":"interactive","title":title,"height":height,"html":_ixbuild(name)}
def sub(id,title,blocks): return {"id":id,"title":title,"blocks":blocks}
def mcq(stem,options,answer,solution,tags=None,marks=1,source="Original (ISC style)"):
    return {"kind":"mcq","marks":marks,"stem":stem,"options":options,"answer":answer,"solution":solution,"tags":tags or [],"source":source}
def num(stem,answer,tol,solution,marks=2,tags=None):
    return {"kind":"numerical","marks":marks,"stem":stem,"answer":answer,"tolerance":tol,"solution":solution,"tags":tags or ["numerical"],"source":"Original (ISC style)"}
def short(stem,solution,marks=3,tags=None): return {"kind":"short","marks":marks,"stem":stem,"solution":solution.strip(),"tags":tags or [],"source":"Original (ISC style)"}
def long(stem,solution,marks=6,tags=None): return {"kind":"long","marks":marks,"stem":stem,"solution":solution.strip(),"tags":tags or [],"source":"Original (ISC style)"}
def chapter(id,title,syllabus,marks,priority,unit,submodules,mug,questions):
    for i,q in enumerate(questions): q["id"]=f"econ-{id}-q{i+1:02d}"
    d={"id":id,"title":title,"syllabus":syllabus,"marks":marks,"priority":priority,"unit":unit,"submodules":submodules,"mug":[{"q":a,"a":b} for a,b in mug],"questions":questions}
    if marks is None: del d["marks"]
    return d
