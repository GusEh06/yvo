
import sys,os; sys.path.insert(0,'/workspace/yvo-branding/src')
from avatar_frames import *
CAP={'searching':('Buscando repartidor','Mira de lado a lado, como quien busca.'),
'enRoute':('En camino','Respira, trota y mira hacia el rumbo.'),
'near':('Llegando','Ojos grandes y brinquitos: ya casi.'),
'delayed':('Retraso','Cejas preocupadas y miradas al camino.'),
'delivered':('Entregado','Salta, se vuelve jade y cierra los ojos de contento.'),
'idle':('Reposo','Cabecea, se le cierran los ojos y se sobresalta.')}
THEME=sys.argv[1]; FPS=24; DUR=float(sys.argv[2]); OUTD=sys.argv[3]
bg='#FFF4F7' if THEME=='light' else '#0B1224'; fg='#2A1230' if THEME=='light' else '#FFF4F7'; mu='#756176' if THEME=='light' else '#A4B0C8'
os.makedirs(OUTD,exist_ok=True)
for i in range(int(FPS*DUR)):
    T=i/FPS
    h='<!doctype html><meta charset=utf-8><body style="margin:0;width:1280px;height:720px;background:%s;color:%s;font-family:Figtree,sans-serif;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr)">'%(bg,fg)
    for k,s in enumerate(STATES):
        h+='<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">'+cell(s,T,230,THEME,'c%d'%k)
        h+='<div style="font:700 26px Bricolage Grotesque,sans-serif;letter-spacing:-.01em">%s</div><div style="font:400 16px Figtree;color:%s">%s</div></div>'%(CAP[s][0],mu,CAP[s][1])
    open('%s/f%03d.html'%(OUTD,i),'w').write(h)
print(int(FPS*DUR))
