
import subprocess, re, sys
sys.path.insert(0,'/workspace/yvo-branding/src')
L='/workspace/yvo-branding/logo/'
# extra logo variants
a=open(L+'yvo-a-wordmark.svg').read()
open(L+'yvo-a-wordmark-white.svg','w').write(a.replace('#2A1230','#FFFFFF').replace('#E8317F','#FFFFFF'))
open(L+'yvo-a-wordmark-onmagenta.svg','w').write(a.replace('#2A1230','#FFFFFF').replace('#E8317F','#2A1230'))
BASE='''<style>
*{box-sizing:border-box;margin:0}
body{font-family:"Figtree",sans-serif;color:#2A1230;background:#FFF4F7;padding:40px;width:1600px}
.card{background:#fff;border:1.5px solid #FBD1E1;border-radius:28px;padding:32px;position:relative}
.tag{position:absolute;left:24px;top:20px;font:600 14px "DM Mono",monospace;letter-spacing:.06em;color:#756176}
.cap{font:500 17px "Figtree";color:#756176;margin-top:14px}
h3{font:700 22px "Bricolage Grotesque";letter-spacing:-.01em}
</style>'''
def page(name,w,h,body,extra=''):
    html='<!doctype html><meta charset=utf-8>'+BASE+extra+'<body style="width:%dpx">'%w+body
    p='/workspace/yvo-branding/boards/%s.html'%name; open(p,'w').write(html)
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500','--force-device-scale-factor=1',f'--window-size={w},{h}',f'--screenshot=/workspace/yvo-branding/boards/{name}.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)

# ---- 1 concepts
def concept(tag,title,desc,wm,sym,wmw,symw):
    return f'''<div class="card" style="flex:1;height:560px;padding-top:64px;display:flex;flex-direction:column;align-items:center">
<div class="tag">{tag}</div><div style="height:230px;display:flex;align-items:center"><img src="../logo/{wm}.svg" width="{wmw}"></div>
<div style="display:flex;gap:28px;align-items:center;margin-top:8px;height:140px"><img src="../logo/{sym}.svg" width="{symw}"><div style="width:64px;height:64px;border-radius:16px;background:#fff;border:1.5px solid #FBD1E1;display:grid;place-items:center"><img src="../logo/{sym}.svg" width="40"></div><div style="width:64px;height:64px;border-radius:16px;background:#2A1230;display:grid;place-items:center"><img src="../logo/{sym}.svg" width="40"></div><img src="../logo/{sym}.svg" width="20"></div>
<h3 style="margin-top:22px">{title}</h3><div class="cap" style="text-align:center;max-width:380px">{desc}</div></div>'''
body='<div style="display:flex;gap:24px">'+concept('A','Punto vivo','El “o” es un ojo que mira hacia donde va el envío.','yvo-a-wordmark','yvo-a-symbol',380,120)+concept('B','Ruta','Una Y que va del origen (naranja) al destino.','yvo-b-wordmark','yvo-b-symbol',400,110)+concept('C','Ojitos','Un pin con dos ojos: la mascota que parpadea.','yvo-c-wordmark','yvo-c-symbol',400,110)+'</div>'
page('concepts',1680,640,body)

# ---- 2 logo system
dark=lambda c,inner: f'<div style="background:{c};border-radius:28px;display:grid;place-items:center;height:260px">{inner}</div>'
body=f'''<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;grid-template-rows:260px 260px 200px;gap:20px">
<div class="card" style="grid-row:span 2;display:grid;place-items:center;position:relative"><div class="tag">PRINCIPAL · FONDO BLUSH</div>
<div style="position:relative;padding:75px;border:2px dashed #F6ADCC;border-radius:6px"><img src="../logo/yvo-a-wordmark.svg" width="520" style="display:block"><div style="position:absolute;left:0;top:0;width:75px;height:75px;border-right:2px dashed #F6ADCC;border-bottom:2px dashed #F6ADCC;background:rgba(246,173,204,.25)"></div><div style="position:absolute;right:0;bottom:0;width:75px;height:75px;border-left:2px dashed #F6ADCC;border-top:2px dashed #F6ADCC;background:rgba(246,173,204,.25)"></div></div>
<div class="cap" style="position:absolute;bottom:22px;font-size:15px">Espacio libre = la mitad del diámetro del “o” por cada lado</div></div>
{dark('#2A1230','<img src="../logo/yvo-a-wordmark-dark.svg" width="300">')}
{dark('#E8317F','<img src="../logo/yvo-a-wordmark-onmagenta.svg" width="300">')}
<div class="card" style="display:grid;place-items:center"><div class="tag">MONO</div><img src="../logo/yvo-a-wordmark-mono.svg" width="300"></div>
<div class="card" style="display:flex;gap:28px;align-items:end;justify-content:center"><div class="tag">ÍCONO DE APP Y FAVICON</div><img src="../logo/yvo-a-icon.svg" width="120"><img src="../logo/yvo-a-icon.svg" width="72"><img src="../logo/yvo-a-icon.svg" width="40"><img src="../logo/yvo-a-icon.svg" width="24"><img src="../logo/yvo-a-icon.svg" width="16"></div>
<div class="card" style="grid-column:span 3;display:flex;align-items:center;justify-content:space-around"><div class="tag">TAMAÑOS MÍNIMOS</div>
<div style="text-align:center"><img src="../logo/yvo-a-wordmark.svg" width="96"><div class="cap">Wordmark mín. 72 px</div></div>
<div style="text-align:center"><img src="../logo/yvo-a-symbol.svg" width="32"><div class="cap">Símbolo mín. 20 px</div></div>
<div style="text-align:center"><img src="../logo/yvo-a-symbol.svg" width="120"><div class="cap">Con ondas: desde 64 px</div></div>
<div style="text-align:center"><svg width="120" height="120" viewBox="0 0 200 200"><circle cx="100" cy="100" r="50" fill="none" stroke="#E8317F" stroke-width="24"/><circle cx="108" cy="100" r="22" fill="#E8317F"/></svg><div class="cap">Sin ondas: debajo de 64 px</div></div></div></div>'''
page('logo-system',1680,860,body)

# ---- 3 palette
sw=lambda n,h,role,fg,extra='': f'<div style="background:{h};color:{fg};border-radius:24px;padding:22px;height:250px;display:flex;flex-direction:column;justify-content:space-between;{extra}"><div style="font:700 26px Bricolage Grotesque">{n}</div><div><div style="font:500 20px DM Mono">{h}</div><div style="font:500 15px Figtree;opacity:.9;margin-top:4px">{role}</div></div></div>'
def fgc(h):
    r,g,b=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    L=0.2126*r+0.7152*g+0.0722*b
    return '#2A1230' if L>0.42 else '#FFFFFF'
tint=lambda hs: '<div style="display:flex;gap:0;border-radius:16px;overflow:hidden;height:64px">'+''.join(f'<div style="flex:1;background:{h};display:flex;align-items:end;padding:6px 8px;font:500 12px DM Mono;color:{fgc(h)}">{h[1:]}</div>' for i,h in enumerate(hs))+'</div>'
bar=lambda segs: '<div style="display:flex;height:54px;border-radius:16px;overflow:hidden;border:1.5px solid #FBD1E1">'+''.join(f'<div style="flex:{f};background:{c};color:{t};display:grid;place-items:center;font:600 13px Figtree;white-space:nowrap;overflow:hidden">{(n+' '+str(f)+'%') if f>=10 else ''}</div>' for n,f,c,t in segs)+'</div>'
body=f'''<div style="display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr 1fr;gap:18px">{sw('Magenta','#E8317F','Primario · marca','#fff')}{sw('Naranja','#FF9A3D','Secciones y destacados','#2A1230')}{sw('Jade','#14B8A6','Entregado · éxito','#2A1230')}{sw('Blush','#FFF4F7','Fondo','#2A1230','border:1.5px solid #FBD1E1')}{sw('Berenjena','#2A1230','Texto y dark mode','#FFF4F7')}</div>
<div style="margin-top:26px;display:grid;gap:12px"><div style="font:600 14px DM Mono;color:#756176">MAGENTA 50 → 800</div>{tint(['#FDEAF2','#FAD6E5','#F6ADCC','#F183B2','#FF5C9E','#E8317F','#CC2C73','#AF2867','#92235B'])}
<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px"><div><div style="font:600 14px DM Mono;color:#756176;margin:6px 0">NARANJA</div>{tint(['#FFEBD8','#FF9A3D','#B55700'])}</div><div><div style="font:600 14px DM Mono;color:#756176;margin:6px 0">JADE</div>{tint(['#DCF4F2','#14B8A6','#0E7E72','#0A6A60'])}</div><div><div style="font:600 14px DM Mono;color:#756176;margin:6px 0">BERENJENA Y NEUTROS</div>{tint(['#2A1230','#37203C','#4A344E','#756176','#B4A5B1'])}</div></div></div>
<div style="margin-top:26px;display:grid;grid-template-columns:1fr 1fr;gap:24px"><div><div style="font:600 14px DM Mono;color:#756176;margin-bottom:8px">PROPORCIÓN · MODO CLARO</div>{bar([('Blush',60,'#FFF4F7','#2A1230'),('Berenjena',25,'#2A1230','#FFF4F7'),('Magenta',10,'#E8317F','#fff'),('Naranja',3,'#FF9A3D','#2A1230'),('',2,'#14B8A6','#2A1230')])}</div><div><div style="font:600 14px DM Mono;color:#756176;margin-bottom:8px">PROPORCIÓN · MODO OSCURO</div>{bar([('Berenjena',65,'#2A1230','#FFF4F7'),('Blush',20,'#FFF4F7','#2A1230'),('Magenta',10,'#FF5C9E','#2A1230'),('Naranja',3,'#FF9A3D','#2A1230'),('',2,'#14B8A6','#2A1230')])}</div></div>'''
page('palette',1680,640,body)

# ---- 4 type
body='''<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:24px">
<div class="card" style="padding:44px"><div class="tag">TÍTULOS · BRICOLAGE GROTESQUE</div>
<div style="font:800 86px/0.98 'Bricolage Grotesque';letter-spacing:-.03em;margin-top:18px;font-variation-settings:'opsz' 96">Tu paquete<br>va en camino</div>
<div style="font:700 40px/1.1 'Bricolage Grotesque';letter-spacing:-.02em;margin-top:30px;color:#CC2C73">Ya casi, Marisol llega</div>
<div style="font:600 26px/1.2 'Bricolage Grotesque';margin-top:20px">Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Ññ Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 0123456789 ¿¡áéíóú!?</div></div>
<div style="display:grid;gap:24px;grid-template-rows:1fr auto">
<div class="card" style="padding:40px"><div class="tag">TEXTO · FIGTREE</div>
<div style="font:600 24px 'Figtree';margin-top:14px">Marisol ya recogió tu paquete.</div>
<div style="font:400 19px/1.55 'Figtree';margin-top:12px;color:#2A1230">Va por Vía Brasil y hay un poco de tranque, así que te avisamos si cambia la hora. Puedes cerrar esta pantalla: el enlace sigue vivo y cualquiera con él puede ver por dónde va.</div>
<div style="font:400 15px/1.5 'Figtree';margin-top:14px;color:#756176">Texto secundario · 15 px · Berenjena al 65 %</div></div>
<div class="card" style="padding:36px 40px"><div class="tag">DATOS · DM MONO</div>
<div style="display:flex;gap:30px;margin-top:22px;font:500 26px 'DM Mono'"><span>YV-4F7K2</span><span style="color:#CC2C73">12 min</span><span>B/. 4.50</span></div></div></div></div>'''
page('type',1680,460,body)
