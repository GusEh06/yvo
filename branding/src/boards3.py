
import subprocess
def shot(name,w,h,body,extra=''):
    html='<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box;margin:0}html{background:#FFF4F7}body{font-family:Figtree;color:#2A1230;background:#FFF4F7;width:%dpx;padding:0}'%w+extra+'</style><body>'+body
    p=f'/workspace/yvo-branding/boards/{name}.html'; open(p,'w').write(html)
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500',f'--window-size={w},{h+400}',f'--screenshot=/workspace/yvo-branding/boards/{name}.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
    from PIL import Image
    im=Image.open(f'/workspace/yvo-branding/boards/{name}.png'); im.crop((0,0,w,h)).save(f'/workspace/yvo-branding/boards/{name}.png')
U='../ui/'
ph=lambda f,cap,sub: f'<div style="text-align:center"><img src="{U}{f}" width="330" style="border-radius:38px;box-shadow:0 24px 50px -20px rgba(42,18,48,.45);display:block"><div style="font:700 19px Bricolage Grotesque;margin-top:18px">{cap}</div><div style="font:500 15px Figtree;color:#756176;margin-top:3px">{sub}</div></div>'
body='<div style="display:flex;justify-content:center;gap:48px;padding:44px 40px">'+ph('track-light-encamino.png','1 · En camino','Punto que late, ruta que se va pintando')+ph('track-dark-yacasi.png','2 · Ya casi (modo oscuro)','El titular cambia con un deslizamiento corto')+ph('track-light-entregado.png','3 · Entregado','El punto se vuelve jade y hace “pop”')+'</div>'
shot('tracking-board',1600,830,body)

# symbol states
def sym(dx=8,sy=1,halos=False,jade=False,check=False,dotx=None):
    ring='#14B8A6' if jade else '#E8317F'
    s='<svg width="190" height="190" viewBox="0 0 200 200">'
    if halos: s+='<circle cx="100" cy="100" r="92" fill="none" stroke="#E8317F" stroke-width="5" opacity=".18"/><circle cx="100" cy="100" r="76" fill="none" stroke="#E8317F" stroke-width="6" opacity=".34"/>'
    s+=f'<circle cx="100" cy="100" r="50" fill="none" stroke="{ring}" stroke-width="24"/>'
    if check: s+='<path d="M80 102 L96 118 L124 84" fill="none" stroke="#14B8A6" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>'
    else: s+=f'<ellipse cx="{100+dx}" cy="100" rx="22" ry="{22*sy}" fill="#E8317F"/>'
    return s+'</svg>'
tiles=[(sym(8),'Reposo','Mira hacia adelante'),(sym(8,halos=True),'Pulso','Dos ondas, 2,4 s'),(sym(-14),'Mira alrededor','Cada 6 s'),(sym(8,0.12),'Parpadea','0,2 s'),(sym(0,check=True,jade=True),'Entregado','Jade + palomita')]
body='<div style="display:flex;gap:20px;padding:32px 40px;justify-content:center">'+''.join(f'<div style="background:#fff;border:1.5px solid #FBD1E1;border-radius:28px;padding:24px 18px;width:290px;text-align:center">{s}<div style="font:700 20px Bricolage Grotesque;margin-top:8px">{a}</div><div style="font:500 15px Figtree;color:#756176">{b}</div></div>' for s,a,b in tiles)+'</div>'
shot('symbol-states',1700,380,body)

# hero
body='''<div style="display:flex;align-items:center;justify-content:space-between;padding:40px 90px 0 90px;height:560px;overflow:hidden;position:relative">
<div><img src="../logo/yvo-a-wordmark.svg" width="300" style="display:block;margin-bottom:30px">
<div style="font:800 76px/0.98 'Bricolage Grotesque';letter-spacing:-.03em;font-variation-settings:'opsz' 96">Ya voy.</div>
<div style="font:500 26px/1.3 Figtree;color:#756176;margin-top:20px;max-width:560px">Entregas a precio fijo, con tu envío siempre a la vista.</div>
<div style="display:flex;gap:12px;margin-top:30px"><span style="background:#CC2C73;color:#fff;border-radius:99px;padding:14px 26px;font:600 18px Figtree">Reservar un envío</span><span style="background:#FDEAF2;color:#AF2867;border-radius:99px;padding:14px 26px;font:600 18px Figtree;box-shadow:inset 0 0 0 1.5px #FBD1E1">Ver cómo funciona</span></div></div>
<div style="position:relative;width:420px;height:470px;align-self:flex-end"><div style="position:absolute;right:20px;top:-10px;width:420px;height:420px;border-radius:50%;background:#FAD6E5;opacity:.6"></div><div style="position:absolute;left:50px;top:6px;width:150px;height:150px;border-radius:50%;background:#FFEBD8"></div><img src="../ui/track-light-encamino.png" width="330" style="position:absolute;left:60px;top:42px;border-radius:38px 38px 0 0;box-shadow:0 24px 50px -20px rgba(42,18,48,.45)"></div></div>'''
shot('hero',1600,560,body)
