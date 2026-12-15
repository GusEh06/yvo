
s=open('build_logo_d.py').read()
s=s.replace("lockup('w3',body='#fff',pupil=M,ink='#fff',eye=M)","lockup('w3',body='#fff',pupil='#fff',ink='#fff',eye=M)").replace("lockup('w4',body=A,pupil='#fff',ink=A,eye='#fff')","lockup('w4',body=A,pupil=A,ink=A,eye='#fff')")
open('build_logo_d.py','w').write(s)
b=open('boards4.py').read()
b=b.replace("page('concepts',1680,900","page('concepts',1680,800").replace("page('logo-system',1680,1000","page('logo-system',1680,790").replace("page('expresiones',1680,640","page('expresiones',1680,420")
b=b.replace("cards=''.join(","for k,bd,*_ in items: open('/workspace/yvo-branding/logo/yvo-d-expr-%s.svg'%k,'w').write(D.svg(D.VB,D.char(k,body=bd,uid='x'+k),w=400))\ncards=''.join(",1)
open('boards4.py','w').write(b)
