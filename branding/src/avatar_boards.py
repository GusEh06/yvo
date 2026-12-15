
import sys; sys.path.insert(0,'/workspace/yvo-branding/src')
from avatar_frames import *
import subprocess
from PIL import Image
CAP={'searching':('Buscando repartidor','Mira de lado a lado y se asoma, como quien busca.'),
'enRoute':('En camino','Respira, trota y mira hacia el rumbo.'),
'near':('Llegando','Ojos grandes y brinquitos: ya casi.'),
'delayed':('Retraso','Cejas preocupadas y miradas al camino.'),
'delivered':('Entregado','Salta, se vuelve jade y cierra los ojos de contento.'),
'idle':('Reposo','Cabecea, se le cierran los ojos y se sobresalta.')}
TS={'searching':[0.3,1.0,2.2],'enRoute':[0.2,3.0,4.0],'near':[0.25,1.4,3.0],'delayed':[0.4,1.2,2.2],'delivered':[0.3,0.55,2.0],'idle':[0.5,3.9,4.4]}
def board(theme,out,rows_n=3,w=1680):
    bg='#FFF4F7' if theme=='light' else '#0B1224'; fg='#2A1230' if theme=='light' else '#FFF4F7'; mu='#756176' if theme=='light' else '#A4B0C8'
    cw=w//6; h='<!doctype html><meta charset=utf-8><body style="margin:0;width:%dpx;background:%s;color:%s;font-family:Figtree,sans-serif;padding:44px 0 28px">'%(w,bg,fg)
    h+='<div style="display:flex">'
    for k,s in enumerate(STATES):
        h+='<div style="width:%dpx;display:flex;flex-direction:column;align-items:center">'%cw
        for j in range(rows_n): h+=cell(s,TS[s][j],190,theme,'b%d_%d'%(k,j))
        h+='<div style="font:700 24px Bricolage Grotesque,sans-serif;margin-top:6px">%s</div><div style="font:400 15px/1.35 Figtree;color:%s;text-align:center;padding:4px 18px 0">%s</div></div>'%(CAP[s][0],mu,CAP[s][1])
    h+='</div>'
    H=44+rows_n*210+110
    shot(h,out,w,H)
board('light','/workspace/yvo-branding/boards/avatar-estados.png',3)
board('dark','/workspace/yvo-branding/boards/avatar-estados-dark.png',1)
for n in ('avatar-estados','avatar-estados-dark'):
    im=Image.open('/workspace/yvo-branding/boards/%s.png'%n); print(n,im.size)
