
import subprocess
from PIL import Image
import shutil
for k in range(5): shutil.copy(f'/tmp/bout/s{k}.png',f'/workspace/yvo-branding/boards/beh-s{k}.png')
cap=[('Reposo','Mira al frente, hacia donde irá el paquete.'),('Pulso','Dos ondas desfasadas cada 2,4 s.'),('Mira a un lado','Como si siguiera algo que pasa.'),('Mira arriba','Y vuelve al frente.'),('Parpadea','En 0,2 s, cerca del final de cada ciclo de 6 s.')]
cells=''.join(f'<div><img src="beh-s{k}.png" width="300" style="display:block;border-radius:14px"><div style="font:700 20px Bricolage Grotesque;margin-top:10px">{a}</div><div style="font:400 15px/1.4 Figtree;color:#756176;margin-top:2px">{b}</div></div>' for k,(a,b) in enumerate(cap))
cells+='<div><img src="../logo/yvo-d-expr-happy.svg" width="300" style="display:block;border-radius:14px;background:#FFF4F7"><div style="font:700 20px Bricolage Grotesque;margin-top:10px">Entregado</div><div style="font:400 15px/1.4 Figtree;color:#756176;margin-top:2px">Ojos cerrados de contento y el cuerpo vira a jade.</div></div>'
html='<!doctype html><meta charset=utf-8><body style="margin:0;padding:34px;width:2000px;background:#FFF4F7;font-family:Figtree;color:#2A1230"><div style="display:flex;gap:26px">'+cells+'</div>'
p='/workspace/yvo-branding/boards/comportamiento.html'; open(p,'w').write(html)
subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500','--window-size=2000,800','--screenshot=/workspace/yvo-branding/boards/comportamiento.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
Image.open('/workspace/yvo-branding/boards/comportamiento.png').crop((0,0,2000,440)).save('/workspace/yvo-branding/boards/comportamiento.png')
