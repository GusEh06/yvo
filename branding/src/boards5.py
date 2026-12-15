
import subprocess, sys
sys.path.insert(0,'/workspace/yvo-branding/src')
from PIL import Image
import build_logo_d as D
BASE='''<style>
*{box-sizing:border-box;margin:0}
html{background:#FFF4F7}
body{font-family:"Figtree",sans-serif;color:#2A1230;background:#FFF4F7;padding:40px}
.card{background:#fff;border:1px solid #F3D3E1;border-radius:16px;padding:32px}
h3{font:700 28px/1.05 "Bricolage Grotesque";letter-spacing:-.02em}
p{font:400 17px/1.45 Figtree;color:#756176;margin-top:8px}
</style>'''
def page(name,w,h,body):
    html='<!doctype html><meta charset=utf-8>'+BASE+f'<body style="width:{w}px">'+body
    p=f'/workspace/yvo-branding/boards/{name}.html'; open(p,'w').write(html)
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500',f'--window-size={w},{h+500}',f'--screenshot=/workspace/yvo-branding/boards/{name}.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
    Image.open(f'/workspace/yvo-branding/boards/{name}.png').crop((0,0,w,h)).save(f'/workspace/yvo-branding/boards/{name}.png')
def fgc(h):
    r,g,b=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return '#2A1230' if 0.2126*r+0.7152*g+0.0722*b>0.42 else '#FFFFFF'
LG='../logo/'
# ---- palette
def sw(n,h,role,fg=None,extra=''):
    fg=fg or fgc(h)
    return f'<div style="background:{h};color:{fg};border-radius:14px;padding:22px;height:230px;display:flex;flex-direction:column;justify-content:flex-end;{extra}"><div style="font:700 28px Bricolage Grotesque">{n}</div><div style="font:500 17px DM Mono;margin-top:4px">{h}</div><div style="font:400 15px Figtree;opacity:.92;margin-top:4px">{role}</div></div>'
def tint(hs):
    return '<div style="display:flex;border-radius:10px;overflow:hidden;height:56px">'+''.join(f'<div style="flex:1;background:{h};display:flex;align-items:end;padding:5px 7px;font:500 11.5px DM Mono;color:{fgc(h)}">{h[1:]}</div>' for h in hs)+'</div>'
def cap(t): return f'<div style="font:400 16px Figtree;color:#756176;margin:22px 0 8px">{t}</div>'
def bar(segs): return '<div style="display:flex;height:50px;border-radius:12px;overflow:hidden;border:1px solid #F3D3E1">'+''.join(f'<div style="flex:{f};background:{c};color:{t};display:grid;place-items:center;font:600 13px Figtree;white-space:nowrap;overflow:hidden">{(n+" "+str(f)+"%") if f>=10 else ""}</div>' for n,f,c,t in segs)+'</div>'
body=f'''<div style="display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr 1fr;gap:16px">{sw('Magenta','#E8317F','La marca')}{sw('Naranja','#FF9A3D','Secciones y destacados')}{sw('Jade','#14B8A6','Entregado')}{sw('Blush','#FFF4F7','Fondo claro','#2A1230','border:1px solid #F3D3E1')}{sw('Azul noche','#0B1224','Fondo oscuro','#FFF4F7')}</div>
{cap('Magenta, de más claro a más oscuro. El 500 es la marca; el 600 es el que lleva texto.')}{tint(['#FDEAF2','#FAD6E5','#F6ADCC','#F183B2','#FF5C9E','#E8317F','#CC2C73','#AF2867','#92235B'])}
<div style="display:grid;grid-template-columns:1fr 1fr 1.5fr;gap:24px"><div>{cap('Naranja')}{tint(['#FFEBD8','#FF9A3D','#B55700'])}</div><div>{cap('Jade')}{tint(['#DCF4F2','#14B8A6','#0E7E72','#0A6A60'])}</div><div>{cap('Modo oscuro: noche, tarjeta, tarjeta elevada, borde, texto suave')}{tint(['#0B1224','#121B31','#19243F','#26334F','#6B7DA3','#A4B0C8'])}</div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
<div>{cap('Modo claro: casi todo es blush y texto; el magenta nunca pasa del 10 %')}{bar([('Blush',60,'#FFF4F7','#2A1230'),('Berenjena (texto)',25,'#2A1230','#FFF4F7'),('Magenta',10,'#E8317F','#fff'),('',3,'#FF9A3D','#000'),('',2,'#14B8A6','#000')])}</div>
<div>{cap('Modo oscuro: el azul noche manda y la berenjena ya no aparece')}{bar([('Azul noche',65,'#0B1224','#FFF4F7'),('Texto',20,'#FFF4F7','#0B1224'),('Magenta',10,'#FF5C9E','#0B1224'),('',3,'#FF9A3D','#000'),('',2,'#14B8A6','#000')])}</div></div>'''
page('palette',1680,610,body)
# ---- tipografía
body='''<div style="display:grid;grid-template-columns:1.3fr 1fr;gap:28px">
<div class="card" style="padding:44px"><div style="font:800 92px/0.96 'Bricolage Grotesque';letter-spacing:-.035em;font-variation-settings:'opsz' 96">Tu paquete<br>va en camino</div>
<div style="font:700 38px/1.1 'Bricolage Grotesque';letter-spacing:-.02em;margin-top:26px;color:#CC2C73">Ya casi, Marisol llega</div>
<p style="margin-top:22px">Bricolage Grotesque, para titulares y cifras grandes. Pesos 700 y 800, apretada.</p></div>
<div style="display:grid;gap:28px;grid-template-rows:1fr auto">
<div class="card" style="padding:36px"><div style="font:600 23px 'Figtree'">Marisol ya recogió tu paquete.</div>
<div style="font:400 18px/1.55 'Figtree';margin-top:10px">Va por Vía Brasil y hay un poco de tranque, así que te avisamos si cambia la hora. Puedes cerrar esta pantalla: el enlace sigue vivo.</div>
<p>Figtree, para la interfaz y los párrafos. 14 px como mínimo.</p></div>
<div class="card" style="padding:30px 36px"><div style="display:flex;gap:30px;font:500 25px 'DM Mono'"><span>YV-4F7K2</span><span style="color:#CC2C73">12 min</span><span>B/. 4.50</span></div><p>DM Mono, para códigos, minutos y dinero.</p></div></div></div>'''
page('type',1680,470,body)
# ---- componentes
def panel(dark):
    c='dark' if dark else ''
    return f'<div class="p {c}">'+'''
<div class="g"><div class="k">Botones</div><div class="r"><span class="b pri">Reservar envío</span><span class="b sec">Compartir enlace</span><span class="b ok">Marcar entregado</span><span class="b dis">No disponible</span><span class="lnk">Cancelar</span></div></div>
<div class="g"><div class="k">Estados: una palabra con color, nada de etiquetas</div>
<div class="st"><b class="s0">Reservado</b><span>Estamos buscando quién te lo lleva.</span></div>
<div class="st"><b class="s1">En camino</b><span>Marisol llega en unos 12 min.</span></div>
<div class="st"><b class="s2">Con tranque</b><span>Va 10 min más tarde de lo previsto.</span></div>
<div class="st"><b class="s3">Entregado</b><span>Llegó a las 3:42 p. m.</span></div>
<div class="st"><b class="s4">No se pudo entregar</b><span>Nadie abrió en la dirección.</span></div></div>
<div class="g"><div class="k">Campos</div><div class="r" style="align-items:flex-start;gap:16px"><div class="f"><label>¿A dónde lo llevamos?</label><div class="in">Torre del Mar, Costa del Este</div></div>
<div class="f"><label>Dirección de entrega</label><div class="in err">Casa azul cerca del súper</div><div class="msg">No encontramos esa dirección en el mapa. Prueba con el nombre del edificio o un punto de referencia.</div></div></div></div>
<div class="g"><div class="k">Tarjeta de envío, vista del negocio</div><div class="card2"><div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font:700 34px 'Bricolage Grotesque';letter-spacing:-.02em">B/. 4.50</div><div class="mono mu">YV-4F7K2</div></div>
<div class="mu" style="font-size:14px;margin-top:-6px">Tarifa fija. Siempre la misma.</div>
<div class="rt"><span>Av. Balboa</span><i></i><span>Costa del Este</span></div><div class="mu" style="font-size:14px"><b class="s1">En camino</b> · Marisol llega a las 3:42 p. m.</div></div></div>
<div class="g"><div class="k">Aviso</div><div class="toast"><img src="../logo/yvo-d-icon.svg" width="40" style="border-radius:10px"><div><b>Marisol va en camino con tu paquete</b><span>Llega en unos 12 min. Míralo en vivo.</span></div></div></div>
<div class="g two"><div><div class="k">Estado vacío</div><div class="empty">EMPTYSVG<b>Todavía no has mandado nada hoy</b><span>Cuando mandes el primero, lo verás moverse en el mapa.</span><span class="b pri" style="margin-top:6px">Mandar un envío</span></div></div>
<div><div class="k">App del repartidor</div><div class="card2" style="gap:10px"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">Estoy disponible</b><span class="sw"></span></div><span class="mu" style="font-size:14px;line-height:1.35">Tu ubicación se comparte solo mientras llevas un envío.</span></div></div></div>
</div>'''.replace('EMPTYSVG',D.svg(D.VB,D.char('sleepy',body='#8C97B2' if dark else '#9C8A9B',pupil='#fff',uid='em'+c),w=84))
css='''<style>
html{background:#FFF4F7}body{padding:36px;display:flex;gap:28px;width:1752px;box-sizing:border-box;font-family:Figtree,sans-serif}
.p{flex:1;background:var(--background);color:var(--foreground);border-radius:20px;padding:34px;display:flex;flex-direction:column;gap:24px;border:1px solid var(--border)}
.mu{color:var(--muted-foreground)}
.k{font:400 15px Figtree;color:var(--muted-foreground);margin-bottom:10px}
.r{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.b{border-radius:12px;font:600 15px Figtree;padding:12px 20px;display:inline-block}
.pri{background:var(--primary);color:var(--primary-foreground)}.sec{box-shadow:inset 0 0 0 1.5px var(--input);color:var(--foreground)}
.ok{background:#14B8A6;color:#0B1224}.dis{background:var(--muted);color:var(--muted-foreground);opacity:.7}
.dark .dis{background:#19243F}.lnk{color:var(--primary);font:600 15px Figtree;text-decoration:underline;text-underline-offset:3px;margin-left:6px}
:root .lnk{color:#AF2867}.dark .lnk{color:#FF8DBB}
.st{display:flex;gap:14px;align-items:baseline;padding:8px 0;border-bottom:1px solid var(--border);font-size:15.5px}.st b{width:160px;font-weight:700}.st span{color:var(--muted-foreground)}
.s0{color:var(--muted-foreground)}.s1{color:#AF2867}.dark .s1{color:#FF8DBB}.s2{color:#B55700}.dark .s2{color:#FF9A3D}.s3{color:#0A6A60}.dark .s3{color:#5FD8CB}.s4{color:#B3261E}.dark .s4{color:#FF9B91}
.f{flex:1}.f label{display:block;font:600 14px Figtree;margin-bottom:6px}
.in{background:var(--card);border:1.5px solid var(--input);border-radius:12px;padding:12px 14px;font:400 15px Figtree}
.in.err{border-color:var(--destructive)}.msg{color:var(--destructive);font:500 13.5px/1.35 Figtree;margin-top:6px}
.card2{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:14px;box-shadow:var(--shadow-card)}
.mono{font-family:"DM Mono";font-weight:500}
.rt{display:flex;align-items:center;gap:12px;font-size:15px;font-weight:600}.rt i{flex:1;border-top:3px dotted var(--brand)}
.toast{background:var(--popover);border:1px solid var(--border);border-radius:16px;padding:14px;display:flex;gap:14px;align-items:center;box-shadow:var(--shadow-pop)}
.toast b{display:block;font:600 15px Figtree}.toast span{font-size:14px;color:var(--muted-foreground)}
.two{display:grid;grid-template-columns:1.15fr 1fr;gap:16px}
.empty{background:var(--card);border:1px dashed var(--input);border-radius:16px;padding:20px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;height:calc(100% - 28px)}
.empty b{font:700 18px "Bricolage Grotesque"}.empty span:not(.b){font-size:14px;color:var(--muted-foreground)}
.sw{width:50px;height:30px;border-radius:99px;background:#14B8A6;position:relative}.sw:after{content:"";position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:99px;background:#fff}
</style>'''
html='<!doctype html><meta charset=utf-8><link rel="stylesheet" href="../tokens/yvo-tokens.css">'+css+'<body>'+panel(False)+panel(True)
p='/workspace/yvo-branding/boards/components.html'; open(p,'w').write(html)
subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500','--window-size=1752,1600',f'--screenshot=/workspace/yvo-branding/boards/components.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
Image.open('/workspace/yvo-branding/boards/components.png').convert('RGB').crop((0,0,1752,1245)).save('/workspace/yvo-branding/boards/components.png')
# ---- hero
body='''<div style="display:flex;align-items:center;justify-content:space-between;padding:50px 90px 0 90px;height:560px;overflow:hidden">
<div><img src="../logo/yvo-d-wordmark.svg" width="270" style="display:block;margin-bottom:34px">
<div style="font:800 82px/0.96 'Bricolage Grotesque';letter-spacing:-.035em;font-variation-settings:'opsz' 96">Ya voy.</div>
<div style="font:500 26px/1.35 Figtree;color:#756176;margin-top:20px;max-width:600px">Entregas a precio fijo para tu negocio, con cada envío a la vista.</div>
<div style="display:flex;gap:22px;align-items:center;margin-top:32px"><span style="background:#CC2C73;color:#fff;border-radius:12px;padding:15px 28px;font:600 18px Figtree">Empezar a mandar</span><span style="color:#AF2867;font:600 18px Figtree;text-decoration:underline;text-underline-offset:4px">Ver cuánto pagarías al mes</span></div></div>
<div style="position:relative;width:420px;height:470px;align-self:flex-end"><img src="../ui/track-light-encamino.png" width="330" style="position:absolute;left:60px;top:42px;border-radius:30px 30px 0 0;box-shadow:0 24px 50px -22px rgba(42,18,48,.5)"></div></div>'''
page('hero',1600,560,body)
# ---- tracking board
ph=lambda f,t,s: f'<div><img src="../ui/{f}" width="340" style="border-radius:30px;box-shadow:0 24px 50px -22px rgba(42,18,48,.5);display:block"><div style="font:700 20px Bricolage Grotesque;margin-top:18px">{t}</div><div style="font:400 15.5px Figtree;color:#756176;margin-top:3px;max-width:320px">{s}</div></div>'
body='<div style="display:flex;justify-content:center;gap:48px;padding:40px 30px">'+ph('track-light-encamino.png','En camino','El repartidor es el propio personaje y mira hacia donde va.')+ph('track-dark-yacasi.png','Ya casi, en modo noche','Titular nuevo con un deslizamiento corto.')+ph('track-light-entregado.png','Entregado','El cuerpo vira a jade y los ojos se cierran de contento.')+'</div>'
page('tracking-board',1600,860,body)
# ---- comportamiento (strip)
print('ok')
