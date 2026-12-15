
import os,re
os.makedirs('/tmp/bf',exist_ok=True); os.makedirs('/tmp/bout',exist_ok=True)
L='/workspace/yvo-branding/logo/'
light=open(L+'yvo-d-symbol-animated.svg').read(); dark=open(L+'yvo-d-symbol-animated-dark.svg').read()
def inl(s,t,uid):
    s=re.sub(r'width="\d+" height="\d+"','width="380" height="380"',s,1)
    s=s.replace('id="clip','id="'+uid+'clip').replace('url(#clip','url(#'+uid+'clip')
    return s.replace('</style>','*{animation-play-state:paused!important;animation-delay:-%.3fs!important}.halo.b{animation-delay:-%.3fs!important}</style>'%(t,t+0.8))
for i in range(120):
    t=i/20
    h='<!doctype html><meta charset=utf-8><body style="margin:0;display:flex;width:960px;height:480px"><div style="width:480px;height:480px;background:#FFF4F7;display:grid;place-items:center">'+inl(light,t,'L')+'</div><div style="width:480px;height:480px;background:#0B1224;display:grid;place-items:center">'+inl(dark,t,'D')+'</div>'
    open('/tmp/bf/f%03d.html'%i,'w').write(h)
# stills strip
for k,t in enumerate([0.3,0.9,2.6,3.5,5.16]):
    h='<!doctype html><meta charset=utf-8><body style="margin:0;width:480px;height:480px;background:#FFF4F7;display:grid;place-items:center">'+inl(light,t,'S')
    open('/tmp/bf/s%d.html'%k,'w').write(h)
