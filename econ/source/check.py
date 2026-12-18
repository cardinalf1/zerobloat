import sys,os
lib=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ix','')+'_lib.js').read();head=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ix','')+'_head.html').read()
def build(name):
    body=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ix',name+'.html')).read()
    return head+'<script>'+lib+'</script>'+body+'</body></html>'
if __name__=='__main__':
    pass
    for n in sys.argv[1:]:
        open(n+'.preview.html','w').write(build(n))
