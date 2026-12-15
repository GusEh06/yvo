
import os, math
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

OUT='/workspace/yvo-branding/logo'; os.makedirs(OUT,exist_ok=True)
M='#E8317F'; O='#FF9A3D'; J='#14B8A6'; B='#FFF4F7'; A='#2A1230'
BR='/usr/share/fonts/truetype/sand-box/google/Bricolage Grotesque/BricolageGrotesque-VariableFont_opsz,wdth,wght.ttf'

def text_path(txt, size, x0=0, base=0, wght=800):
    f=TTFont(BR); f=instancer.instantiateVariableFont(f,{"wght":wght,"opsz":96,"wdth":100})
    gs=f.getGlyphSet(); cm=f.getBestCmap(); upm=f['head'].unitsPerEm; s=size/upm
    x=x0; d=[]
    for ch in txt:
        g=cm[ord(ch)]; pen=SVGPathPen(gs); tp=TransformPen(pen,(s,0,0,-s,x,base)); gs[g].draw(tp)
        d.append(pen.getCommands()); x+=f['hmtx'][g][0]*s
    return ' '.join(d), x-x0

SW=30
def letters(ink, dotc=M, ringc=M, x=0):
    # stroke-built y v o ; x-height 120, descender to 185
    s=f'<g fill="none" stroke="{ink}" stroke-width="{SW}" stroke-linecap="round" stroke-linejoin="round">'
    s+=f'<path d="M{x+0} 0 L{x+65} 120"/><path d="M{x+120} 0 L{x+35} 185"/>'
    s+=f'<path d="M{x+172} 0 L{x+232} 120 L{x+292} 0"/></g>'
    cx=x+410
    s+=f'<circle class="ring" cx="{cx}" cy="60" r="60" fill="none" stroke="{ringc}" stroke-width="{SW}"/>'
    s+=f'<circle class="dot" cx="{cx+9}" cy="60" r="25" fill="{dotc}"/>'
    return s

def svg(w,h,vb,body,bg=None,extra=''):
    r=f'<rect x="{vb[0]}" y="{vb[1]}" width="{vb[2]}" height="{vb[3]}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]} {vb[1]} {vb[2]} {vb[3]}" width="{w}" height="{h}" role="img" aria-label="Yvo">{extra}{r}{body}</svg>'
def save(name,s): open(f'{OUT}/{name}.svg','w').write(s)

# ---------- Concept A: Punto vivo
vbA=(-24,-24,520,246)
save('yvo-a-wordmark', svg(520,246,vbA,letters(A)))
save('yvo-a-wordmark-dark', svg(520,246,vbA,letters(B,dotc='#FF5C9E',ringc='#FF5C9E')))
save('yvo-a-wordmark-mono', svg(520,246,vbA,letters(A,dotc=A,ringc=A)))
def symbolA(ring=M,dot=M,halo=M,bg=None,pad=0):
    b=f'<circle cx="100" cy="100" r="92" fill="none" stroke="{halo}" stroke-width="5" opacity=".18"/>'
    b+=f'<circle cx="100" cy="100" r="76" fill="none" stroke="{halo}" stroke-width="6" opacity=".32"/>'
    b+=f'<circle cx="100" cy="100" r="50" fill="none" stroke="{ring}" stroke-width="24"/><circle cx="108" cy="100" r="22" fill="{dot}"/>'
    return b
save('yvo-a-symbol', svg(200,200,(0,0,200,200),symbolA()))
# app icon: magenta squircle, white ring + dot, orange tiny highlight
ic=f'<rect width="200" height="200" rx="46" fill="{M}"/>'
ic+=f'<circle cx="100" cy="100" r="74" fill="none" stroke="#fff" stroke-width="5" opacity=".25"/>'
ic+=f'<circle cx="100" cy="100" r="44" fill="none" stroke="#fff" stroke-width="22"/><circle cx="107" cy="100" r="19" fill="#fff"/>'
save('yvo-a-icon', svg(200,200,(0,0,200,200),ic))
# animated
anim='''<style>
.halo{transform-origin:100px 100px;animation:pulse 2.4s cubic-bezier(.22,1,.36,1) infinite}
.halo.b{animation-delay:.8s}
.dot{transform-box:fill-box;transform-origin:center;animation:look 6s cubic-bezier(.77,0,.175,1) infinite}
@keyframes pulse{0%{transform:scale(.55);opacity:.55}80%,100%{transform:scale(1.15);opacity:0}}
@keyframes look{0%,38%{transform:translateX(0) scale(1)}46%,58%{transform:translateX(-16px) scale(1)}66%,100%{transform:translateX(0) scale(1)}84%{transform:translateX(0) scale(1)}87%{transform:translateX(0) scale(1.1,.12)}90%{transform:translateX(0) scale(1)}}
@media (prefers-reduced-motion:reduce){.halo,.dot{animation:none}.halo{opacity:.25}}
</style>'''
b=f'<circle class="halo" cx="100" cy="100" r="90" fill="none" stroke="{M}" stroke-width="6"/><circle class="halo b" cx="100" cy="100" r="90" fill="none" stroke="{M}" stroke-width="6"/>'
b+=f'<circle cx="100" cy="100" r="50" fill="none" stroke="{M}" stroke-width="24"/><circle class="dot" cx="108" cy="100" r="22" fill="{M}"/>'
save('yvo-a-symbol-animated', svg(200,200,(0,0,200,200),b,extra=anim))

# ---------- Concept B: Ruta
def symB(ink=M,start=O):
    b=f'<g fill="none" stroke="{ink}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"><path d="M42 34 L100 112 L158 34"/><path d="M100 112 L100 168"/></g>'
    b+=f'<circle cx="42" cy="34" r="17" fill="{start}"/><circle cx="100" cy="182" r="22" fill="{ink}"/><circle cx="100" cy="182" r="46" fill="none" stroke="{ink}" stroke-width="5" opacity=".22"/>'
    return b
save('yvo-b-symbol', svg(200,230,(0,0,200,230),symB()))
d,wd=text_path('yvo',170,0,150,wght=800)
lock=f'<g transform="translate(0,0)">{symB()}</g><path transform="translate(230,16)" d="{d}" fill="{A}"/>'
save('yvo-b-wordmark', svg(int(230+wd+10),230,(0,0,230+wd+10,230),lock))

# ---------- Concept C: Ojitos
def symC(body=M,pupil=A):
    p=f'<path d="M100 204 C100 204 16 134 16 96 A84 84 0 1 1 184 96 C184 134 100 204 100 204 Z" fill="{body}"/>'
    p+=f'<ellipse cx="70" cy="90" rx="19" ry="25" fill="#fff"/><ellipse cx="130" cy="90" rx="19" ry="25" fill="#fff"/>'
    p+=f'<circle cx="77" cy="95" r="10" fill="{pupil}"/><circle cx="137" cy="95" r="10" fill="{pupil}"/>'
    return p
save('yvo-c-symbol', svg(200,210,(0,0,200,210),symC()))
d,wd=text_path('Yvo',170,0,150,wght=800)
lock=symC()+f'<path transform="translate(230,16)" d="{d}" fill="{A}"/>'
save('yvo-c-wordmark', svg(int(230+wd+10),210,(0,0,230+wd+10,210),lock))
print('ok')
