
import sys,re,os,subprocess
A='/workspace/yvo-branding/avatar/'
STATES=['searching','enRoute','near','delayed','delivered','idle']
def svg_of(s,theme,size,uid):
    t=open(A+'svg/yvo-avatar-%s%s.svg'%(s,'-dark' if theme=='dark' else '')).read()
    t=t.replace('width="216" height="216"','width="%d" height="%d"'%(size,size),1)
    return t.replace('id="yv-','id="%s-'%uid).replace('url(#yv-','url(#%s-'%uid)
d=lambda x:'%.3fs'%(-x)
def freeze(T,c):
    return ('<style>#%s .yvo-avatar,#%s .yvo-avatar *{animation-play-state:paused!important;animation-delay:%s!important}#%s .yvo-avatar{animation-delay:%s,%s,%s!important}#%s .av-halo.b{animation-delay:%s!important}</style>'
            %(c,c,d(T),c,d(T),d(T),d(T-.02),c,d(T-.8)))
def cell(s,T,size,theme,cid,bg=None):
    return '<div id="%s" style="width:%dpx;height:%dpx;display:grid;place-items:center;%s">'%(cid,size+20,size+20,('background:%s'%bg) if bg else '')+svg_of(s,theme,size,cid)+freeze(T,cid)+'</div>'
def page(rows,size=200,bg='#FFF4F7',theme='light'):
    h='<!doctype html><meta charset=utf-8><body style="margin:0;background:%s;font-family:Figtree">'%bg
    for ri,row in enumerate(rows):
        h+='<div style="display:flex">'+''.join(cell(s,T,size,theme,'c%d_%d'%(ri,ci)) for ci,(s,T) in enumerate(row))+'</div>'
    return h
def shot(html,out,w,h):
    p=out+'.html'; open(p,'w').write(html)
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--window-size=%d,%d'%(w,h),'--screenshot='+out,'file://'+p],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=90)
