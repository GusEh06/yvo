
import subprocess, os, sys, re
def chrome(html_path, png, w, h, scale=2, transparent=False):
    cmd=['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files',
         f'--force-device-scale-factor={scale}',f'--window-size={w},{h}',f'--screenshot={png}','--virtual-time-budget=3000']
    if transparent: cmd.append('--default-background-color=00000000')
    cmd.append('file://'+html_path)
    subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=60)
def svg_to_png(svg, png, width, bg=None, scale=2):
    s=open(svg).read(); m=re.search(r'viewBox="([\d\.\- ]+)"',s); vb=[float(x) for x in m.group(1).split()]
    h=round(width*vb[3]/vb[2])
    html=f'<html><body style="margin:0;background:{bg or "transparent"}"><img src="file://{svg}" width="{width}" height="{h}" style="display:block"></body></html>'
    p='/tmp/_r.html'; open(p,'w').write(html)
    chrome(p,png,width,h,scale,transparent=bg is None)
if __name__=='__main__':
    L='/workspace/yvo-branding/logo/'
    for n,w in [('yvo-a-wordmark',900),('yvo-a-wordmark-dark',900),('yvo-a-wordmark-mono',900),('yvo-a-symbol',512),('yvo-a-icon',512),('yvo-b-symbol',512),('yvo-b-wordmark',1000),('yvo-c-symbol',512),('yvo-c-wordmark',1000),('yvo-a-symbol-animated',512)]:
        bg=A='#2A1230' if n.endswith('dark') else None
        svg_to_png(L+n+'.svg',L+n+'.png',w,bg=bg,scale=1)
    print('done')
