
import subprocess, sys
sys.path.insert(0,'/workspace/yvo-branding/src')
import build_logo_d as D
from PIL import Image
BASE='''<style>
*{box-sizing:border-box;margin:0}
html{background:#FFF4F7}
body{font-family:"Figtree",sans-serif;color:#2A1230;background:#FFF4F7;padding:40px}
.card{background:#fff;border:1px solid #F3D3E1;border-radius:16px;padding:36px}
h3{font:700 30px/1.05 "Bricolage Grotesque";letter-spacing:-.02em;font-variation-settings:"opsz" 48}
p{font:400 17px/1.45 Figtree;color:#756176;margin-top:10px}
p b{color:#2A1230;font-weight:600}.m{color:#CC2C73;font-weight:600}
.navy{background:#0B1224;border-radius:16px}
</style>'''
def page(name,w,h,body,extra=''):
    html='<!doctype html><meta charset=utf-8>'+BASE+extra+f'<body style="width:{w}px">'+body
    p=f'/workspace/yvo-branding/boards/{name}.html'; open(p,'w').write(html)
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500',f'--window-size={w},{h+500}',f'--screenshot=/workspace/yvo-branding/boards/{name}.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
    im=Image.open(f'/workspace/yvo-branding/boards/{name}.png'); im.crop((0,0,w,h)).save(f'/workspace/yvo-branding/boards/{name}.png')
LG='../logo/'
# ---------- 1 conceptos
body=f'''<div style="display:grid;grid-template-columns:1.55fr 1fr;gap:24px">
<div class="card" style="padding:44px"><div style="display:flex;align-items:center;gap:40px"><img src="{LG}yvo-d-symbol.svg" width="230"><img src="{LG}yvo-d-wordmark.svg" width="470"></div>
<div style="display:flex;gap:18px;align-items:center;margin-top:30px"><img src="{LG}yvo-d-icon.svg" width="92" style="border-radius:22px"><div class="navy" style="padding:14px 22px"><img src="{LG}yvo-d-wordmark-dark.svg" width="190" style="display:block"></div><img src="{LG}yvo-d-symbol-solo.svg" width="44"><img src="{LG}yvo-d-symbol-solo.svg" width="24"><img src="{LG}yvo-d-symbol-solo.svg" width="16"></div>
<h3 style="margin-top:36px">D: los ojos que miran el paquete</h3><p><span class="m">Mi recomendación.</span> Tiene la ternura de C, y vive como el punto de A: descansa, late, mira alrededor y parpadea. Cuerpo con punta hacia donde va el envío, así que además es un marcador de mapa que no parece un pin.</p></div>
<div class="card" style="padding:44px"><div style="display:flex;align-items:center;gap:30px"><img src="{LG}yvo-c-symbol.svg" width="150"><img src="{LG}yvo-c-wordmark.svg" width="270"></div>
<div style="display:flex;gap:18px;align-items:center;margin-top:34px"><div style="width:64px;height:64px;border-radius:16px;background:#fff;border:1px solid #F3D3E1;display:grid;place-items:center"><img src="{LG}yvo-c-symbol.svg" width="40"></div><div class="navy" style="width:64px;height:64px;display:grid;place-items:center"><img src="{LG}yvo-c-symbol.svg" width="40"></div><img src="{LG}yvo-c-symbol.svg" width="20"></div>
<h3 style="margin-top:36px">C: el pin con ojitos</h3><p>La alternativa si D no te convence. Es el más cercano de los dos, pero es estático y se parece a un pin de mapa corriente.</p></div></div>
<div style="display:flex;gap:40px;align-items:center;margin-top:28px;padding:0 6px;opacity:.9">
<img src="{LG}yvo-a-wordmark.svg" width="190"><img src="{LG}yvo-b-wordmark.svg" width="200"><p style="margin:0;max-width:640px">A (punto vivo) y B (ruta) quedan archivados. De A nos quedamos con el ícono que te gusta y con el ritmo de reposo, pulso y mirada.</p></div>'''
page('concepts',1680,800,body)

# ---------- 2 sistema del logo D
def tile(inner,cap,bg='#fff',h=250,cls='card',extra=''):
    return f'<div><div class="{cls}" style="height:{h}px;display:grid;place-items:center;padding:20px;background:{bg};{extra}">{inner}</div><p style="font-size:15px;margin-top:8px">{cap}</p></div>'
clear=f'<div style="position:relative;padding:58px;border:1.5px dashed #F183B2"><img src="{LG}yvo-d-wordmark.svg" width="440" style="display:block"><div style="position:absolute;left:0;top:0;width:58px;height:58px;background:rgba(246,173,204,.3)"></div><div style="position:absolute;right:0;bottom:0;width:58px;height:58px;background:rgba(246,173,204,.3)"></div></div>'
body=f'''<div style="display:grid;grid-template-columns:1.35fr 1fr 1fr;gap:20px 20px">
<div style="grid-row:span 2">{tile(clear,"Espacio libre: el ancho de un ojo por cada lado. Nada de texto ni bordes dentro de esa zona.",h=540)}</div>
{tile(f'<img src="{LG}yvo-d-wordmark-dark.svg" width="300">',"Sobre azul noche el cuerpo sube a #FF5C9E y la pupila toma el fondo.",bg="#0B1224",cls="")}
{tile(f'<img src="{LG}yvo-d-wordmark-onmagenta.svg" width="300">',"Sobre magenta, todo blanco: cuerpo, letras y ojos del color del fondo.",bg="#E8317F",cls="")}
{tile(f'<img src="{LG}yvo-d-wordmark-mono.svg" width="300">',"Una sola tinta: facturas, sellos y grabado.")}
{tile(f'<div style="display:flex;gap:22px;align-items:end"><img src="{LG}yvo-d-icon.svg" width="120" style="border-radius:28px"><img src="{LG}yvo-d-icon.svg" width="72"><img src="{LG}yvo-d-icon.svg" width="40"><img src="{LG}yvo-d-icon.svg" width="24"><img src="{LG}yvo-d-icon.svg" width="16"></div>',"Ícono de app y favicon. Se lee hasta 16 px porque son solo dos ojos.")}
</div>
<div class="card" style="margin-top:22px;display:flex;align-items:center;justify-content:space-around;padding:26px"><div style="text-align:center"><img src="{LG}yvo-d-wordmark.svg" width="110"><p style="font-size:15px">Wordmark: mínimo 80 px de ancho</p></div>
<div style="text-align:center"><img src="{LG}yvo-d-symbol-solo.svg" width="28"><p style="font-size:15px">Símbolo: mínimo 20 px</p></div>
<div style="text-align:center"><img src="{LG}yvo-d-symbol.svg" width="120"><p style="font-size:15px">Con ondas, desde 64 px</p></div>
<div style="text-align:center"><img src="{LG}yvo-d-symbol-solo.svg" width="120"><p style="font-size:15px">Por debajo de 64 px, solo el cuerpo</p></div></div>'''
page('logo-system',1680,900,body)

# ---------- 3 expresiones
def ex(kind,body,pupil='#2A1230',eye='#fff',theta=-45):
    return D.svg(D.VB,D.char(kind,body=body,pupil=pupil,eye=eye,uid='e'+kind+body[1:],theta=theta),w=170)
items=[('neutral','#E8317F','En reposo','Mira hacia donde irá el paquete.','“Todo tranquilo por ahora.”'),
('search','#E8317F','Buscando','Mira alrededor mientras asignamos a alguien.','“Estamos buscando quién te lo lleva.”'),
('right','#E8317F','En ruta','Con la vista al frente, en el mapa y en la app.','“Marisol llega en unos 12 min.”'),
('worried','#E8317F','Con tranque','Ojos bien abiertos, cejas torcidas. Ni drama ni humor.','“Hay tranque en Vía Brasil.”'),
('happy','#14B8A6','Entregado','Ojos cerrados de contento y el cuerpo vira a jade.','“¡Entregado!”'),
('sleepy','#9C8A9B','Sin señal','Se duerme cuando no hay envíos o se cae la conexión.','“Se fue la señal.”')]
for k,bd,*_ in items: open('/workspace/yvo-branding/logo/yvo-d-expr-%s.svg'%k,'w').write(D.svg(D.VB,D.char(k,body=bd,uid='x'+k),w=400))
cards=''.join(f'<div class="card" style="padding:26px 28px;display:flex;gap:24px;align-items:center">{ex(k,b)}<div><h3 style="font-size:24px">{t}</h3><p style="margin-top:6px;font-size:16px">{d}</p><p style="margin-top:8px;font-size:16px;color:#2A1230;font-style:italic">{q}</p></div></div>' for k,b,t,d,q in items)
page('expresiones',1680,420,f'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px">{cards}</div>')
print('ok1')
