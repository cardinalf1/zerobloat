import os,sys
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'ix')
def ix(name):
    head=open(os.path.join(D,'_head.html')).read(); lib=open(os.path.join(D,'_lib.js')).read()
    body=open(os.path.join(D,name+'.html')).read()
    return head+'<script>'+lib+'</script>\n'+body+'\n</body></html>'
if __name__=='__main__':
    out=sys.argv[1]
    for f in sorted(os.listdir(D)):
        if f.startswith('_') or not f.endswith('.html'): continue
        open(os.path.join(out,f),'w').write(ix(f[:-5]))
