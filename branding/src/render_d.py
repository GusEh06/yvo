
import sys; sys.path.insert(0,'.')
from render import svg_to_png
import glob,os
L='/workspace/yvo-branding/logo/'
for f in sorted(glob.glob(L+'yvo-d-*.svg')):
    n=os.path.basename(f)[:-4]
    bg={'dark':'#0B1224','onmagenta':'#E8317F'}.get(n.split('-')[-1])
    w=1000 if 'wordmark' in n else 512
    svg_to_png(f,f[:-4]+'.png',w,bg=bg,scale=1)
for sz in (512,192,64,32): svg_to_png(L+'yvo-d-icon.svg',L+f'yvo-d-icon-{sz}.png',sz,scale=1)
for n in ['yvo-d-wordmark-dark','yvo-d-symbol-dark']: svg_to_png(L+n+'.svg',L+n+'-transparent.png',1000 if 'word' in n else 512,scale=1)
print(len([x for x in os.listdir(L) if x.startswith('yvo-d')]))
