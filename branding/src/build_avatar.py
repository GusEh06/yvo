
import sys, os, math, json
sys.path.insert(0,'/workspace/yvo-branding/src')
from build_logo_d import body_path, M, M4, A, N
OUT='/workspace/yvo-branding/avatar'
os.makedirs(OUT+'/svg',exist_ok=True)
BT=chr(96); DL=chr(36)+'{'
SAC='cubic-bezier(.12,.9,.2,1)'; DR='cubic-bezier(.45,0,.55,1)'
def kf(name,pts,mk):
    s='@keyframes %s{'%name
    for p in pts:
        pct=p[0]; kind=p[-1] if isinstance(p[-1],str) else 'd'; vals=[v for v in p[1:] if not isinstance(v,str)]
        tf=SAC if kind=='s' else DR
        s+='%s%%{%sanimation-timing-function:%s}'%(('%g'%pct),mk(vals),tf)
    return s+'}\n'
gz=lambda v:'--gx:%g;--gy:%g;'%(v[0],v[1])
G={
'g-en':[(0,0,0),(6,.7,-.5),(12,-.5,.4),(24,.2,.1),(31,0,0,'s'),(33,-8,2.5),(41,-8.5,2.8,'s'),(43,.6,-9),(51,.9,-9.4,'s'),(53,8.5,3),(59,8.8,3.2,'s'),(61.5,0,0),(76,.8,.3),(88,-.6,-.4),(100,0,0)],
'g-search':[(0,-8,3),(15,-8.6,3.4,'s'),(18,8,2),(36,8.6,2.4,'s'),(39,0,-8.5),(50,.4,-9,'s'),(53,-6,6.5),(62,-6.4,6.8,'s'),(65,-8,3),(100,-8,3)],
'g-near':[(0,3,-3),(14,3.8,-3.6),(27,2.4,-2.6,'s'),(29,3.4,-4.4),(52,3.4,-4.4,'s'),(54,-4,0),(60,-4.2,.2,'s'),(62,3,-3),(100,3,-3)],
'g-delayed':[(0,4,-6),(9,4.4,-6.4,'s'),(11,-5,4),(20,-5.3,4.2,'s'),(22,6,-2),(32,6.3,-2,'s'),(34,-3,-7),(44,-3.2,-7.2,'s'),(46,5,5),(56,5.2,5.3,'s'),(58,4,-6),(100,4,-6)],
'g-idle':[(0,0,5),(20,-2,6),(36,.5,7.5),(41,1,8,'s'),(43,0,0),(50,.3,.2),(70,-3,4),(100,0,5)],
}
css=''.join(kf(n,p,gz) for n,p in G.items())
bl=lambda v:'--blink:%g;'%v[0]
blr=lambda v:'--blinkr:%g;'%v[0]
BL={'bl1':[(0,0),(12,0),(12.9,1),(14.4,0),(36,0),(36.9,1),(38.2,0),(40.6,0),(41.5,1),(42.8,0),(71,0),(71.9,1),(73.4,0),(100,0)],
'bl2':[(0,0),(8,0),(9,1),(10.6,0),(30,0),(31,1),(32.6,0),(35,0),(36,1),(37.6,0),(64,0),(65,1),(66.6,0),(82,0),(83,1),(84.6,0),(100,0)],
'bl3':[(0,0),(30,0),(30.8,1),(32.2,0),(78,0),(78.8,1),(80.2,0),(100,0)],
'bl4':[(0,0),(24,0),(24.9,1),(26.4,0),(58,0),(58.9,1),(60.4,0),(63,0),(63.9,1),(65.4,0),(100,0)]}
for n,p in BL.items():
    css+=kf(n,p,bl)+kf(n+'r',p,blr)
css+=kf('lid-idle',[(0,.6),(30,.75),(38,.88),(41,.9,'s'),(42.5,.1),(50,.14),(60,.35),(75,.55),(100,.6)],lambda v:'--lidb:%g;'%v[0])
rot=lambda v:'transform:rotate(%gdeg);'%v[0]
css+=kf('sw-search',[(0,-4),(15,-4.3),(18,4),(36,4.3),(39,0),(50,0),(53,-3),(62,-3.2),(65,-4),(100,-4)],rot)
css+=kf('sw-en',[(0,0),(25,1.4),(50,0),(75,-1.2),(100,0)],rot)
css+=kf('sw-near',[(0,-2),(50,2),(100,-2)],rot)
css+=kf('sw-delayed',[(0,-3),(50,3),(100,-3)],rot)
css+=kf('sw-delivered',[(0,0),(8,-6),(16,6),(24,-5),(32,4),(40,0),(100,0)],rot)
css+=kf('sw-idle',[(0,0),(28,0),(38,5),(41,5,'s'),(42.5,-2),(50,-1),(75,1.5),(100,0)],rot)
ty=lambda v:'transform:translateY(%gpx);'%v[0]
css+=kf('mv-search',[(0,0),(50,-1.2),(100,0)],ty)
css+=kf('mv-en',[(0,0),(50,-2.2),(100,0)],ty)
css+=kf('mv-near',[(0,0),(50,-3.5),(100,0)],ty)
css+=kf('mv-delayed',[(0,0),(50,1.5),(100,0)],ty)
css+=kf('mv-delivered',[(0,0),(6,-5),(12,0),(18,-4),(24,0),(100,0)],ty)
sc=lambda v:'transform:scale(%g,%g);'%(v[0],v[1])
css+=kf('br',[(0,1,1),(50,.99,1.016),(100,1,1)],sc)
css+=kf('br-deep',[(0,1,1),(45,.985,1.032),(100,1,1)],sc)
css+=kf('sq-stride',[(0,1,1),(30,1.025,.97),(60,.99,1.02),(100,1,1)],sc)
css+=kf('sq-near',[(0,1,1),(25,1.05,.94),(55,.97,1.06),(100,1,1)],sc)
css+=kf('sq-delayed',[(0,1,1),(55,1.02,.965),(100,1,1)],sc)
css+=kf('sq-delivered',[(0,1,1),(2,1.08,.9),(6,.94,1.08),(11,.94,1.06),(12,1.1,.88),(15,.98,1.02),(16,1.06,.92),(18,.94,1.08),(23,.94,1.06),(24,1.1,.88),(28,1,1),(100,1,1)],sc)
css+=kf('brow-q',[(0,0),(50,-1.8),(100,0)],ty)
css+='''@keyframes pulse{0%{transform:scale(.62);opacity:.55}80%,100%{transform:scale(1.14);opacity:0}}
@keyframes radar{0%{transform:scale(.55);opacity:.6}85%,100%{transform:scale(1.25);opacity:0}}
@keyframes halo-slow{0%{transform:scale(.8);opacity:.5}100%{transform:scale(1.08);opacity:0}}
@keyframes burst{0%{transform:scale(.5);opacity:.85}100%{transform:scale(1.35);opacity:0}}
@keyframes en-searching{0%{transform:scale(.94)}55%{transform:scale(1.05,1.04)}100%{transform:none}}
@keyframes en-enroute{0%{transform:translate(-6px,6px) scale(1.06,.94)}40%{transform:translate(4px,-4px) scale(.96,1.05)}100%{transform:none}}
@keyframes en-near{0%{transform:none}25%{transform:scale(1.06,.9)}60%{transform:translateY(-6px) scale(.95,1.1)}100%{transform:none}}
@keyframes en-delayed{0%{transform:scale(.94,1.06)}30%{transform:scale(1.04,.96) rotate(-3deg)}60%{transform:scale(.99,1.01) rotate(2deg)}100%{transform:none}}
@keyframes en-delivered{0%{transform:none}14%{transform:scale(1.12,.84)}38%{transform:translateY(-22px) scale(.88,1.16)}58%{transform:scale(1.14,.86)}72%{transform:scale(.96,1.05)}86%{transform:scale(1.02,.98)}100%{transform:none}}
@keyframes en-idle{0%{transform:scale(1.03,.98)}40%{transform:scale(1.04,.9)}100%{transform:none}}
'''
BASE='''/* Yvo · avatar D v2 — SVG + CSS autocontenido.
   Estado con data-state en el <svg class="yvo-avatar">: searching | enRoute | near | delayed | delivered | idle
   Tema con data-theme="dark" (fondos azul noche). Pausa con data-paused="true".
   Usa @property para animar la mirada y los párpados; sin JS. Respeta prefers-reduced-motion. */
@property --gx{syntax:"<number>";inherits:true;initial-value:0}
@property --gy{syntax:"<number>";inherits:true;initial-value:0}
@property --blink{syntax:"<number>";inherits:true;initial-value:0}
@property --blinkr{syntax:"<number>";inherits:true;initial-value:0}
@property --lidb{syntax:"<number>";inherits:true;initial-value:0}
@property --es{syntax:"<number>";inherits:true;initial-value:1}
@property --ps{syntax:"<number>";inherits:true;initial-value:1}
.yvo-avatar{--av-body:#E8317F;--av-ink:#2A1230;--av-eye:#fff;--av-jade:#14B8A6;--av-amber:#FF9A3D;--av-halo:var(--av-body);overflow:visible;display:block;
  transition:--lidb .28s cubic-bezier(.22,1,.36,1),--es .32s cubic-bezier(.32,0,.35,1.28),--ps .3s ease}
.yvo-avatar[data-theme="dark"]{--av-body:#FF5C9E;--av-ink:#0B1224}
.yvo-avatar[data-state="delivered"]{--av-body:var(--av-jade);--av-ink:#0B1224;--av-halo:var(--av-jade)}
.yvo-avatar[data-state="delayed"]{--av-halo:var(--av-amber)}
/* pose estática de cada estado (también la que se ve con reduced-motion) */
.yvo-avatar[data-state="searching"]{--es:1.04;--gx:-8;--gy:3}
.yvo-avatar[data-state="near"]{--es:1.12;--gx:3;--gy:-3}
.yvo-avatar[data-state="delayed"]{--ps:.86;--gx:4;--gy:-6}
.yvo-avatar[data-state="delivered"]{--lidb:1}
.yvo-avatar[data-state="idle"]{--lidb:.6;--gy:5}
.av-enter,.av-sway,.av-move,.av-breath,.av-squash,.av-eye,.av-lid,.av-lid2,.av-pupil,.av-arc,.av-brow,.av-halo{transform-box:fill-box}
.av-enter{transform-origin:50% 92%}.av-sway{transform-origin:50% 70%}.av-move{transform-origin:50% 70%}
.av-breath{transform-origin:50% 90%}.av-squash{transform-origin:50% 90%}
.av-halo{fill:none;stroke:var(--av-halo);stroke-width:5;opacity:0;transform-origin:50% 50%}
.av-body{fill:var(--av-body);stroke:var(--av-body);stroke-width:16;stroke-linejoin:round;transition:fill .32s,stroke .32s}
.av-face{transform:translate(calc(var(--gx)*.35px),calc(var(--gy)*.35px))}
.av-eye{--l:calc(var(--lidb) + var(--b)*(1 - var(--lidb)));transform-origin:50% 50%;transform:scale(var(--es));transition:opacity .14s}
.av-eye.l{--b:var(--blink)}.av-eye.r{--b:var(--blinkr)}
.av-eye .sclera{fill:var(--av-eye)}
.av-pupil{transform-origin:50% 50%;transform:translate(calc((var(--gx) + 2.8)*1px),calc((var(--gy) - 2.8)*1px)) scale(var(--ps))}
.av-pupil .p{fill:var(--av-ink)}.av-pupil .c{fill:#fff;opacity:.95}
.av-lid{transform-origin:50% 0;transform:scaleY(calc(var(--l)*.57))}
.av-lid2{transform-origin:50% 100%;transform:scaleY(calc(var(--l)*var(--l)*.45))}
.av-lid rect,.av-lid2 rect{fill:var(--av-body);transition:fill .32s}
.av-lid .edge{stroke:var(--av-ink);stroke-width:3.6;stroke-linecap:round;vector-effect:non-scaling-stroke;opacity:max(0,min(1,calc((var(--l) - .06)*12)))}
.av-arc{fill:none;stroke:var(--av-eye);stroke-width:8;stroke-linecap:round;opacity:0;transform-origin:50% 100%;transform:scale(.6)}
.yvo-avatar[data-state="delivered"] .av-arc{opacity:1;transform:none;transition:opacity .12s .1s,transform .4s cubic-bezier(.32,0,.35,1.28) .1s}
.yvo-avatar[data-state="delivered"] .av-eye{opacity:0}
.av-brow{fill:none;stroke:var(--av-ink);stroke-width:6;stroke-linecap:round;opacity:0;transition:opacity .2s}
.yvo-avatar[data-state="delayed"] .av-brow{opacity:1;animation:brow-q 2.6s ease-in-out infinite}
'''
def st(name,root,enter,sway,move,breath,squash,halo,halo_b=.8,halo_iter='infinite'):
    s=''
    sel='.yvo-avatar[data-state="%s"]'%name
    if root: s+=sel+'{animation:'+root+'}\n'
    s+=sel+' .av-enter{animation:'+enter+' both}\n'
    if sway: s+=sel+' .av-sway{animation:'+sway+'}\n'
    if move: s+=sel+' .av-move{animation:'+move+'}\n'
    if breath: s+=sel+' .av-breath{animation:'+breath+'}\n'
    if squash: s+=sel+' .av-squash{animation:'+squash+'}\n'
    if halo: s+=sel+' .av-halo{animation:'+halo+' '+halo_iter+'}\n'+sel+' .av-halo.b{animation-delay:%gs}\n'%halo_b
    return s
EASE='cubic-bezier(.45,0,.55,1)'; OUTS='cubic-bezier(.22,1,.36,1)'
states=''
states+=st('searching','g-search 4.6s linear infinite,bl4 7.7s linear infinite,bl4r 7.7s linear .02s infinite','en-searching .5s '+OUTS,'sw-search 4.6s linear .1s infinite','mv-search 2.3s '+EASE+' infinite','br 3.6s '+EASE+' infinite',None,'radar 1.6s '+OUTS,.53)
states+=st('enRoute','g-en 7.3s linear infinite,bl1 9.1s linear infinite,bl1r 9.1s linear .02s infinite','en-enroute .55s '+OUTS,'sw-en 5.5s '+EASE+' infinite','mv-en 1.15s '+EASE+' infinite','br 4.4s '+EASE+' infinite','sq-stride 1.15s '+EASE+' infinite','pulse 2.4s '+OUTS,.8)
states+=st('near','g-near 5.2s linear infinite,bl3 11s linear infinite,bl3r 11s linear .02s infinite','en-near .5s '+OUTS,'sw-near 1.24s '+EASE+' infinite','mv-near .62s '+OUTS+' infinite','br 3s '+EASE+' infinite','sq-near .62s '+EASE+' infinite','pulse 1.1s '+OUTS,.37)
states+=st('delayed','g-delayed 3.9s linear infinite,bl2 5.3s linear infinite,bl2r 5.3s linear .02s infinite','en-delayed .8s '+OUTS,'sw-delayed 2.6s '+EASE+' infinite','mv-delayed 3.4s '+EASE+' infinite','br 3.4s '+EASE+' infinite','sq-delayed 3.4s '+EASE+' infinite','halo-slow 3.2s '+OUTS,1.6)
states+=st('delivered',None,'en-delivered 1.1s '+OUTS,'sw-delivered 3.2s '+EASE+' 1.1s infinite','mv-delivered 3.2s '+OUTS+' 1.1s infinite','br 2.6s '+EASE+' infinite','sq-delivered 3.2s '+EASE+' 1.1s infinite','burst 1.3s '+OUTS+' 1 forwards',.25,'')
states+=st('idle','g-idle 9s linear infinite,lid-idle 9s linear infinite','en-idle 1.2s '+OUTS,'sw-idle 9s '+EASE+' infinite',None,'br-deep 5.4s '+EASE+' infinite',None,None)
TAIL='''@media (prefers-reduced-motion:reduce){.yvo-avatar,.yvo-avatar *{animation:none!important;transition:none!important}}
.yvo-avatar[data-paused="true"],.yvo-avatar[data-paused="true"] *{animation-play-state:paused!important}
'''
CSS=BASE+css+states+TAIL
open(OUT+'/yvo-avatar.css','w').write(CSS)

ex=100+6*math.cos(math.radians(-45)); ey=100+6*math.sin(math.radians(-45))-2
Lc=(ex-20,ey); Rc=(ex+20,ey)
BODY=body_path(-45)
def markup(ID,jsx=False):
    def idattr(n): return ('id={'+BT+DL+'id}-'+n+BT+'}') if jsx else 'id="%s-%s"'%(ID,n)
    def cp(n): return ('clipPath={'+BT+'url(#'+DL+'id}-'+n+')'+BT+'}') if jsx else 'clip-path="url(#%s-%s)"'%(ID,n)
    C='className' if jsx else 'class'
    def eye(c,side):
        cxf,cyf=c; cx='%.2f'%cxf; cy='%.2f'%cyf; n='cl'+side
        nb='cb'+side
        return (f'<clipPath {idattr(n)}><ellipse cx="{cx}" cy="{cy}" rx="15" ry="20"/></clipPath><clipPath {idattr(nb)}><ellipse cx="{cx}" cy="{cy}" rx="15.7" ry="20.7"/></clipPath>'
          f'<g {C}="av-eye {side}"><ellipse {C}="sclera" cx="{cx}" cy="{cy}" rx="15" ry="20"/>'
          f'<g {cp(n)}><g {C}="av-pupil"><circle {C}="p" cx="{cx}" cy="{cy}" r="8.5"/><circle {C}="c" cx="{cxf-2.8:.2f}" cy="{cyf-3.2:.2f}" r="2.6"/></g></g>'
          f'<g {cp(nb)}><g {C}="av-lid"><rect x="{cxf-17:.2f}" y="{cyf-23:.2f}" width="34" height="46"/><line {C}="edge" x1="{cxf-17:.2f}" y1="{cyf+23:.2f}" x2="{cxf+17:.2f}" y2="{cyf+23:.2f}"/></g>'
          f'<g {C}="av-lid2"><rect x="{cxf-17:.2f}" y="{cyf-23:.2f}" width="34" height="46"/></g></g></g>')
    def arc(c): return f'<path {C}="av-arc" d="M{c[0]-14:.1f} {c[1]+6:.1f} Q{c[0]:.1f} {c[1]-16:.1f} {c[0]+14:.1f} {c[1]+6:.1f}"/>'
    brows=(f'<path {C}="av-brow" d="M{Lc[0]-15:.1f} {Lc[1]-24:.1f} L{Lc[0]+11:.1f} {Lc[1]-32:.1f}"/>'
           f'<path {C}="av-brow" d="M{Rc[0]+15:.1f} {Rc[1]-24:.1f} L{Rc[0]-11:.1f} {Rc[1]-32:.1f}"/>')
    return (f'<g {C}="av-halos"><circle {C}="av-halo a" cx="100" cy="100" r="86"/><circle {C}="av-halo b" cx="100" cy="100" r="86"/></g>'
      f'<g {C}="av-enter"><g {C}="av-sway"><g {C}="av-move"><g {C}="av-breath"><g {C}="av-squash">'
      f'<path {C}="av-body" d="{BODY}"/>'
      f'<g {C}="av-face">{brows}{eye(Lc,"l")}{eye(Rc,"r")}{arc(Lc)}{arc(Rc)}</g>'
      f'</g></g></g></g></g>')
LABEL={'searching':'Yvo busca un repartidor','enRoute':'Yvo va en camino','near':'Yvo está llegando','delayed':'Yvo va con retraso','delivered':'Yvo entregó tu paquete','idle':'Yvo descansa'}
def full_svg(state,theme,size=216,ID='yv'):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" class="yvo-avatar" data-state="{state}" data-theme="{theme}" viewBox="-8 -8 216 216" width="{size}" height="{size}" role="img" aria-label="{LABEL[state]}"><style><![CDATA['+CSS+']]></style>'+markup(ID)+'</svg>')
for s_ in LABEL:
    for th in ('light','dark'):
        open(f'{OUT}/svg/yvo-avatar-{s_}'+('-dark' if th=='dark' else '')+'.svg','w').write(full_svg(s_,th))
open(OUT+'/yvo-avatar.svg','w').write(full_svg('enRoute','light'))
jsx=markup('',jsx=True)
tsx='''import { useId, type CSSProperties } from "react";
import "./yvo-avatar.css";

/** Estados del avatar de Yvo. Cada uno tiene su propia reacción de entrada y su comportamiento en bucle. */
export type YvoAvatarState = "searching" | "enRoute" | "near" | "delayed" | "delivered" | "idle";

export interface YvoAvatarProps {
  /** searching: buscando repartidor · enRoute: en camino · near: llegando · delayed: retraso · delivered: entregado · idle: reposo. */
  state?: YvoAvatarState;
  /** "dark" para fondos azul noche (#0B1224). */
  theme?: "light" | "dark";
  /** Tamaño en px o cualquier medida CSS. */
  size?: number | string;
  /** Texto para lectores de pantalla. Si lo omites, se usa el del estado. */
  label?: string;
  /** Congela la animación (por ejemplo, fuera de pantalla). */
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

const LABELS: Record<YvoAvatarState, string> = __LABELS__;

export function YvoAvatar({ state = "enRoute", theme = "light", size = 120, label, paused = false, className, style }: YvoAvatarProps) {
  const id = "yvo" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      className={className ? "yvo-avatar " + className : "yvo-avatar"}
      data-state={state}
      data-theme={theme}
      data-paused={paused ? "true" : undefined}
      viewBox="-8 -8 216 216"
      width={size}
      height={size}
      style={style}
      role="img"
      aria-label={label ?? LABELS[state]}
    >
      __JSX__
    </svg>
  );
}

export default YvoAvatar;
'''.replace('__LABELS__',json.dumps(LABEL,ensure_ascii=False,indent=2)).replace('__JSX__',jsx)
open(OUT+'/YvoAvatar.tsx','w').write(tsx)
SC='<'+'script>'; SCE='<'+'/script>'
demo=('<!doctype html><meta charset="utf-8"><title>Yvo · avatar D</title><style>'+CSS+'''
body{margin:0;font:16px Figtree,system-ui,sans-serif;background:#FFF4F7;color:#2A1230;display:grid;place-items:center;min-height:100vh;gap:24px;padding:32px;box-sizing:border-box;align-content:center}
body.dark{background:#0B1224;color:#FFF4F7}
nav{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
button{font:600 14px Figtree,system-ui,sans-serif;padding:10px 14px;border-radius:12px;border:1px solid #B07A95;background:transparent;color:inherit;cursor:pointer}
button[aria-pressed=true]{background:#CC2C73;color:#fff;border-color:#CC2C73}
.dark button{border-color:#6B7DA3}.dark button[aria-pressed=true]{background:#FF5C9E;color:#0B1224;border-color:#FF5C9E}
</style><body><svg id="a" class="yvo-avatar" data-state="enRoute" data-theme="light" viewBox="-8 -8 216 216" width="320" height="320">'''+markup('d')+'</svg><nav id="n"></nav><nav><button id="t" aria-pressed="false">Modo oscuro</button></nav>'
 +SC+'''const S={searching:"Buscando",enRoute:"En camino",near:"Llegando",delayed:"Retraso",delivered:"Entregado",idle:"Reposo"};
const av=()=>document.getElementById("a"),n=document.getElementById("n");
for(const k in S){const b=document.createElement("button");b.textContent=S[k];b.onclick=()=>{av().dataset.state=k;[...n.children].forEach(c=>c.setAttribute("aria-pressed",c===b))};n.append(b)}
n.children[1].setAttribute("aria-pressed",true);
document.getElementById("t").onclick=e=>{const d=document.body.classList.toggle("dark");av().dataset.theme=d?"dark":"light";e.target.setAttribute("aria-pressed",d)};
'''+SCE)
open(OUT+'/demo.html','w').write(demo)
print(len(CSS),'css bytes;',sorted(os.listdir(OUT)))

# ---- logos animados con el avatar nuevo
from build_logo_d import text_path
_d,_wd=text_path('yvo',168,0,0,wght=700,opsz=72)
_W=196+_wd+12
LG='/workspace/yvo-branding/logo/'
def wm_anim(theme):
    ink=A if theme=='light' else '#FFF4F7'
    inner=f'<g transform="translate(-10,-4) scale(.94)">{markup("wm")}</g><path transform="translate(196,152)" d="{_d}" fill="{ink}"/>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" class="yvo-avatar" data-state="enRoute" data-theme="{theme}" viewBox="-12 -12 {_W+12:.1f} 216" width="{_W+12:.0f}" height="216" role="img" aria-label="Yvo"><style><![CDATA['+CSS+']]></style>'+inner+'</svg>')
open(LG+'yvo-d-wordmark-animated.svg','w').write(wm_anim('light'))
open(LG+'yvo-d-wordmark-animated-dark.svg','w').write(wm_anim('dark'))
import shutil
shutil.copy(OUT+'/yvo-avatar.svg',LG+'yvo-d-symbol-animated.svg')
shutil.copy(OUT+'/svg/yvo-avatar-enRoute-dark.svg',LG+'yvo-d-symbol-animated-dark.svg')
print('logos animados ok')
