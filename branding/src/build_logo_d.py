
import os, math
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
OUT='/workspace/yvo-branding/logo'
M='#E8317F'; M4='#FF5C9E'; O='#FF9A3D'; J='#14B8A6'; B='#FFF4F7'; A='#2A1230'; N='#0B1224'
BR='/usr/share/fonts/truetype/sand-box/google/Bricolage Grotesque/BricolageGrotesque-VariableFont_opsz,wdth,wght.ttf'
_f={}

# y redibujada: brazo izquierdo igual al de la v; cola recta que sigue la diagonal derecha, con corte plano
CLEAN_Y=True
_top=525; _desc=-175
_a=.3223; _b=.28; _c=.318   # pendientes: borde exterior izq., interior derecha, exterior derecha
_dv=(384.8-161.6)/(_a*0+0.2683+_b)  # (no se usa)
_d_in=(384.8-161.6)/(.2683+_b)       # profundidad del vértice interior
_vy=_top-_d_in
_d_cr=(384.8-6.3)/(_a+_b)            # profundidad del cruce exterior
Y_PTS=[(6.3,_top),(161.6,_top),(161.6+.2683*_d_in,_vy),(384.8,_top),(532.4,_top),
       (532.4-_c*(_top-_desc),_desc),(384.8-_b*(_top-_desc),_desc),
       (384.8-_b*_d_cr,_top-_d_cr)]
Y_ADV=565
def text_path(txt,size,x0=0,base=0,wght=800,opsz=96):
    k=(wght,opsz)
    if k not in _f: _f[k]=instancer.instantiateVariableFont(TTFont(BR),{"wght":wght,"opsz":opsz,"wdth":100})
    f=_f[k]; gs=f.getGlyphSet(); cm=f.getBestCmap(); upm=f['head'].unitsPerEm; s=size/upm
    x=x0; d=[]
    for ch in txt:
        if ch=='y' and CLEAN_Y:
            pts=Y_PTS; d.append('M'+' L'.join(f'{x+px*s:.2f} {base-py*s:.2f}' for px,py in pts)+' Z'); x+=Y_ADV*s; continue
        g=cm[ord(ch)]; pen=SVGPathPen(gs); gs[g].draw(TransformPen(pen,(s,0,0,-s,x,base))); d.append(pen.getCommands()); x+=f['hmtx'][g][0]*s
    return ' '.join(d), x-x0

C=(100,100)
def body_path(theta=-45,r=54,d=104):
    t=math.radians(theta); a=math.acos(r/d)
    T=(C[0]+d*math.cos(t),C[1]+d*math.sin(t))
    P1=(C[0]+r*math.cos(t+a),C[1]+r*math.sin(t+a)); P2=(C[0]+r*math.cos(t-a),C[1]+r*math.sin(t-a))
    return f'M{T[0]:.1f} {T[1]:.1f} L{P1[0]:.1f} {P1[1]:.1f} A{r} {r} 0 1 1 {P2[0]:.1f} {P2[1]:.1f} Z'

def char(kind='neutral',body=M,pupil=A,eye='#fff',theta=-45,uid='x',animated=False,halos=0,halo_c=None):
    """grupo SVG del personaje (viewBox 200x200). kind: neutral|right|happy|worried|sleepy|search"""
    t=math.radians(theta); sx,sy=6*math.cos(t),6*math.sin(t)
    ex=C[0]+sx; ey=C[1]+sy-2
    L=(ex-20,ey); R=(ex+20,ey)
    s=''
    hc=halo_c or body
    if halos:
        cls=' class="halo"' if animated else ''
        s+=f'<circle{cls} cx="100" cy="100" r="86" fill="none" stroke="{hc}" stroke-width="5" opacity="{0 if animated else .2}"/>'
        if animated: s+=f'<circle class="halo b" cx="100" cy="100" r="86" fill="none" stroke="{hc}" stroke-width="5" opacity="0"/>'
        else: s+=f'<circle cx="100" cy="100" r="98" fill="none" stroke="{hc}" stroke-width="4" opacity=".1"/>'
    cb=' class="body"' if animated else ''
    s+=f'<g{cb}><path d="{body_path(theta)}" fill="{body}" stroke="{body}" stroke-width="16" stroke-linejoin="round"/>'
    gaze=(4*math.cos(t),4*math.sin(t))
    def eye_open(c,pid,gz=gaze,rx=15,ry=20,pr=8.5):
        cl=f'clip{uid}{pid}'
        pc=' class="pupil"' if animated else ''
        ec=' class="eye"' if animated else ''
        return (f'<defs><clipPath id="{cl}"><ellipse cx="{c[0]:.1f}" cy="{c[1]:.1f}" rx="{rx}" ry="{ry}"/></clipPath></defs>'
                f'<g{ec}><ellipse cx="{c[0]:.1f}" cy="{c[1]:.1f}" rx="{rx}" ry="{ry}" fill="{eye}"/>'
                f'<g clip-path="url(#{cl})"><circle{pc} cx="{c[0]+gz[0]:.1f}" cy="{c[1]+gz[1]:.1f}" r="{pr}" fill="{pupil}"/></g></g>')
    if kind=='neutral': s+=eye_open(L,'l')+eye_open(R,'r')
    elif kind=='right':
        g=(7,1); s+=eye_open(L,'l',g)+eye_open(R,'r',g)
    elif kind=='worried':
        g=(-3,-6); s+=eye_open(L,'l',g,pr=7)+eye_open(R,'r',g,pr=7)
        s+=f'<path d="M{L[0]-16:.1f} {L[1]-30:.1f} L{L[0]+12:.1f} {L[1]-24:.1f}" stroke="{pupil}" stroke-width="6" stroke-linecap="round"/><path d="M{R[0]+16:.1f} {R[1]-30:.1f} L{R[0]-12:.1f} {R[1]-24:.1f}" stroke="{pupil}" stroke-width="6" stroke-linecap="round"/>'
    elif kind=='search':
        s+=eye_open(L,'l',(-6,5))+eye_open(R,'r',(-6,5))
    elif kind=='happy':
        for c in (L,R): s+=f'<path d="M{c[0]-14:.1f} {c[1]+6:.1f} Q{c[0]:.1f} {c[1]-16:.1f} {c[0]+14:.1f} {c[1]+6:.1f}" fill="none" stroke="{eye}" stroke-width="8" stroke-linecap="round"/>'
    elif kind=='sleepy':
        for c in (L,R): s+=f'<path d="M{c[0]-14:.1f} {c[1]-2:.1f} Q{c[0]:.1f} {c[1]+14:.1f} {c[1]-c[1]+c[0]+14:.1f} {c[1]-2:.1f}" fill="none" stroke="{eye}" stroke-width="8" stroke-linecap="round"/>'
    return s+'</g>'

def svg(vb,body,w=None,extra='',label='Yvo'):
    w=w or vb[2]; h=w*vb[3]/vb[2]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]} {vb[1]} {vb[2]} {vb[3]}" width="{w:.0f}" height="{h:.0f}" role="img" aria-label="{label}">{extra}{body}</svg>'
def save(n,s): open(f'{OUT}/{n}.svg','w').write(s)
VB=(-8,-8,216,216)
CSS='''<style>
.halo{transform-box:fill-box;transform-origin:center;animation:pulse 2.4s cubic-bezier(.22,1,.36,1) infinite}
.halo.b{animation-delay:.8s}
.body{transform-box:fill-box;transform-origin:center;animation:lean 6s cubic-bezier(.77,0,.175,1) infinite}
.eye{transform-box:fill-box;transform-origin:center;animation:blink 6s cubic-bezier(.77,0,.175,1) infinite}
.pupil{animation:look 6s cubic-bezier(.77,0,.175,1) infinite}
@keyframes pulse{0%{transform:scale(.62);opacity:.55}80%,100%{transform:scale(1.14);opacity:0}}
@keyframes lean{0%,36%{transform:rotate(0)}44%,60%{transform:rotate(-5deg)}70%,100%{transform:rotate(0)}}
@keyframes look{0%,36%{transform:translate(0,0)}42%,48%{transform:translate(-11px,2px)}54%,58%{transform:translate(2px,-10px)}64%,68%{transform:translate(10px,3px)}76%,100%{transform:translate(0,0)}}
@keyframes blink{0%,82%,92%,100%{transform:scaleY(1)}86%{transform:scaleY(.08)}}
@media (prefers-reduced-motion:reduce){.halo,.body,.eye,.pupil{animation:none}.halo{opacity:.2}}
</style>'''
# --- símbolo estático (con ondas) y solo
save('yvo-d-symbol',svg(VB,char('neutral',uid='a',halos=1),label='Yvo'))
save('yvo-d-symbol-solo',svg(VB,char('neutral',uid='b'),label='Yvo'))
save('yvo-d-symbol-dark',svg(VB,char('neutral',body=M4,pupil=N,uid='c',halos=1),label='Yvo'))
# animado (reposo, pulso, parpadeo, mirada)
def anim(uid,body=M,pupil=A,eye='#fff'):
    return char('neutral',body=body,pupil=pupil,eye=eye,uid=uid,animated=True,halos=1)
save('yvo-d-symbol-animated',svg(VB,anim('d'),extra=CSS))
save('yvo-d-symbol-animated-dark',svg(VB,anim('e',M4,N),extra=CSS))
# --- icono de app
ic=f'<rect width="200" height="200" rx="46" fill="{M}"/><circle cx="100" cy="100" r="74" fill="none" stroke="#fff" stroke-width="4" opacity=".22"/>'
def icon_eyes(uid,pupil=A,animated=False):
    s=''
    for pid,cx in (('l',68),('r',132)):
        cl=f'ic{uid}{pid}'
        ec=' class="eye"' if animated else ''; pc=' class="pupil"' if animated else ''
        s+=f'<defs><clipPath id="{cl}"><ellipse cx="{cx}" cy="96" rx="23" ry="31"/></clipPath></defs><g{ec}><ellipse cx="{cx}" cy="96" rx="23" ry="31" fill="#fff"/><g clip-path="url(#{cl})"><circle{pc} cx="{cx+7}" cy="92" r="13" fill="{pupil}"/></g></g>'
    return s
save('yvo-d-icon',svg((0,0,200,200),ic+icon_eyes('a')))
save('yvo-d-icon-animated',svg((0,0,200,200),ic.replace('<circle','<circle class="halo"',1)+icon_eyes('b',animated=True),extra=CSS))
# --- wordmark
def lockup(uid,body=M,pupil=A,ink=A,eye='#fff',animated=False,halos=0,bg=None,wght=700,txt='yvo'):
    d,wd=text_path(txt,168,0,0,wght=wght,opsz=72)
    sym=char('neutral',body=body,pupil=pupil,eye=eye,uid=uid,animated=animated,halos=halos)
    W=196+wd+12
    b=f'<g transform="translate(-10,-4) scale(.94)">{sym}</g><path transform="translate(196,152)" d="{d}" fill="{ink}"/>'
    return svg((-12,-12,W+12,216),b,extra=CSS if animated else '')
save('yvo-d-wordmark',lockup('w1'))
save('yvo-d-wordmark-dark',lockup('w2',body=M4,pupil=N,ink=B))
save('yvo-d-wordmark-onmagenta',lockup('w3',body='#fff',pupil='#fff',ink='#fff',eye=M))
save('yvo-d-wordmark-mono',lockup('w4',body=A,pupil=A,ink=A,eye='#fff'))
save('yvo-d-wordmark-animated',lockup('w5',animated=True,halos=1))
print('ok')
