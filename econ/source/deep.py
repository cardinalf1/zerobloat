import importlib
def apply(mod, names):
    from helpers import chapter
    for n in names:
        d=importlib.import_module(n)
        for c in mod["chapters"]:
            subs={s["id"]:s for s in c["submodules"]}
            for (cid,sid),blocks in d.ADD.items():
                if cid==c["id"]: subs[sid]["blocks"].extend(blocks)
            for after,s in d.NEWSUB.get(c["id"],[]):
                i=[x["id"] for x in c["submodules"]].index(after); c["submodules"].insert(i+1,s)
            for (cid,sid),lst in getattr(d,"INS",{}).items():
                if cid==c["id"]:
                    for pos,blk in sorted(lst,key=lambda x:-x[0]): subs[sid]["blocks"].insert(pos,blk)
            base=len(c["questions"])
            for i,q in enumerate(d.XQ.get(c["id"],[])):
                q["id"]=f"econ-{c['id']}-q{base+i+1:02d}"; c["questions"].append(q)
            c["mug"]+= [{"q":a,"a":b} for a,b in d.XMUG.get(c["id"],[])]
    return mod
