
import subprocess
def panel(cls,title):
    D = cls=='dark'
    logo='yvo-a-wordmark-dark' if D else 'yvo-a-wordmark'
    sym='yvo-a-symbol'
    return f'''<div class="p {cls}"><div class="lab">{title}</div>
<div class="grp"><div class="k">Botones</div><div class="r">
<span class="b pri">Reservar envío</span><span class="b sec">Compartir enlace</span><span class="b gho">Cancelar</span><span class="b dis">No disponible</span><span class="b ok">Marcar entregado</span></div></div>
<div class="grp"><div class="k">Estados del envío</div><div class="r">
<span class="c n">Reservado</span><span class="c m">Recogido</span><span class="c live"><i></i>En camino</span><span class="c j">Entregado</span><span class="c o">Con retraso</span><span class="c e">No se pudo entregar</span></div></div>
<div class="grp"><div class="k">Campo de texto</div><div class="r" style="gap:14px"><div class="f"><label>¿A dónde lo llevamos?</label><div class="in">Torre del mar, Costa del Este</div></div>
<div class="f"><label>Dirección de entrega</label><div class="in err">Casa azul cerca del súper</div><div class="msg">No encontramos esa dirección en el mapa. Prueba con el nombre del edificio o un punto de referencia.</div></div></div></div>
<div class="grp"><div class="k">Tarjeta de envío</div><div class="card2"><div style="display:flex;justify-content:space-between;align-items:center"><span class="mono">YV-4F7K2</span><span class="c live"><i></i>En camino</span></div>
<div class="route"><div><b>Recoge</b><span>Av. Balboa · 3:10 p. m.</span></div><div class="ln"></div><div><b>Entrega</b><span>Costa del Este · ~3:42 p. m.</span></div></div>
<div style="display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid var(--border);padding-top:12px"><span style="color:var(--muted-foreground);font-size:14px">Tarifa fija</span><span class="mono" style="font-size:22px">B/. 4.50</span></div></div></div>
<div class="grp"><div class="k">Notificación</div><div class="toast"><img src="../logo/yvo-a-icon.svg" width="40" style="border-radius:11px"><div><b>Marisol va en camino con tu paquete</b><span>Llega en unos 12 min. Míralo en vivo.</span></div></div></div>
<div class="grp" style="display:grid;grid-template-columns:1.2fr 1fr;gap:16px"><div><div class="k">Estado vacío</div><div class="empty"><img src="../logo/{sym}.svg" width="84"><b>Aquí todavía no hay envíos</b><span>Cuando pidas el primero, lo verás moverse en el mapa.</span><span class="b pri" style="margin-top:6px">Pedir mi primer envío</span></div></div>
<div><div class="k">App del repartidor</div><div class="card2" style="gap:12px"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">Estoy disponible</b><span class="sw"></span></div><span style="color:var(--muted-foreground);font-size:14px;line-height:1.35">Tu ubicación se comparte solo mientras llevas un envío.</span></div></div></div>
</div>'''
css='''<style>
html{background:#FFF4F7}
body{margin:0;padding:36px;width:1680px;background:#FFF4F7;font-family:"Figtree";display:flex;gap:28px}
.p{flex:1;background:var(--background);color:var(--foreground);border-radius:32px;padding:32px;display:flex;flex-direction:column;gap:22px;border:1.5px solid var(--border);position:relative}
.lab{font:600 13px "DM Mono";letter-spacing:.08em;color:var(--muted-foreground);text-transform:uppercase}
.k{font:600 14px Figtree;color:var(--muted-foreground);margin-bottom:10px}
.r{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.b{border-radius:999px;font:600 15px Figtree;padding:12px 20px;display:inline-block}
.pri{background:var(--primary);color:var(--primary-foreground)}.sec{background:var(--secondary);color:var(--secondary-foreground);box-shadow:inset 0 0 0 1.5px var(--border)}
.gho{color:var(--foreground);border:1.5px solid var(--border)}.dis{background:var(--muted);color:var(--muted-foreground);opacity:.7}
.ok{background:#14B8A6;color:#2A1230}
.c{border-radius:999px;font:600 13px Figtree;padding:6px 12px;display:inline-flex;align-items:center;gap:7px}
.n{background:var(--muted);color:var(--muted-foreground)}.m{background:var(--secondary);color:var(--secondary-foreground)}
.live{background:var(--primary);color:var(--primary-foreground)}.live i{width:7px;height:7px;border-radius:9px;background:currentColor;display:block;box-shadow:0 0 0 3px rgba(255,255,255,.3)}
.j{background:var(--success-soft);color:var(--success-text)}.o{background:#FF9A3D;color:#2A1230}.e{background:var(--card);color:var(--destructive);border:1.5px solid var(--destructive)}
.f{flex:1}.f label{display:block;font:600 14px Figtree;margin-bottom:6px}
.in{background:var(--card);border:1.5px solid var(--input);border-radius:14px;padding:12px 14px;font:400 15px Figtree}
.in.err{border-color:var(--destructive);box-shadow:0 0 0 3px color-mix(in srgb,var(--destructive) 18%,transparent)}
.msg{color:var(--destructive);font:500 13px/1.35 Figtree;margin-top:6px}
.card2{background:var(--card);border:1.5px solid var(--border);border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;box-shadow:var(--shadow-card)}
.mono{font-family:"DM Mono";font-weight:500}
.route{display:flex;align-items:center;gap:12px}.route b{display:block;font:600 14px Figtree}.route span{font-size:13px;color:var(--muted-foreground)}
.route .ln{flex:1;border-top:3px dotted var(--brand);height:0}
.toast{background:var(--popover);border:1.5px solid var(--border);border-radius:20px;padding:14px;display:flex;gap:12px;align-items:center;box-shadow:var(--shadow-pop)}
.toast b{display:block;font:600 15px Figtree}.toast span{font-size:14px;color:var(--muted-foreground)}
.empty{background:var(--card);border:1.5px dashed var(--input);border-radius:20px;padding:20px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px}
.empty b{font:700 18px "Bricolage Grotesque"}.empty span:not(.b){font-size:14px;color:var(--muted-foreground)}
.sw{width:50px;height:30px;border-radius:99px;background:#14B8A6;position:relative}.sw:after{content:"";position:absolute;right:3px;top:3px;width:24px;height:24px;border-radius:99px;background:#fff}
</style>'''
html='<!doctype html><meta charset=utf-8><link rel="stylesheet" href="../tokens/yvo-tokens.css">'+css+'<body>'+panel('','Modo claro')+panel('dark','Modo oscuro')
p='/workspace/yvo-branding/boards/components.html'; open(p,'w').write(html)
subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--allow-file-access-from-files','--virtual-time-budget=1500','--window-size=1752,1400','--screenshot=/workspace/yvo-branding/boards/components.png','file://'+p],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
