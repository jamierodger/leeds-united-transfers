# Looking up at the outside corner of a football ground. True perspective: camera near the ground, tilted up.
import numpy as np, json, subprocess, re
from PIL import Image
B,N,Y,W='#1a44c8','#0b1c55','#ffd000','#ffffff'
class Cam:
    def __init__(s,d=5.2,h=.35,aim=3.0,f=520,cx=256,cy=300):
        s.c=np.array([-d,-d,h]); t=np.array([0,0,aim]); s.z=(t-s.c)/np.linalg.norm(t-s.c); s.x=np.cross(s.z,[0,0,1.]); s.x/=np.linalg.norm(s.x); s.y=np.cross(s.z,s.x); s.f,s.cx,s.cy=f,cx,cy; s.o=[]
    def p(s,v):
        q=np.array(v,float)-s.c; w=max(q@s.z,.05); return s.cx+s.f*(q@s.x)/w, s.cy+s.f*(q@s.y)/w
    def f_(s,c,*q,op=1): s.o.append(f'<path fill="{c}" d="M'+'L'.join('%.1f %.1f'%s.p(v) for v in q)+f'Z"'+(f' fill-opacity="{op}"' if op<1 else f' stroke="{c}" stroke-width=".7" stroke-linejoin="round"')+'/>')
    def band(s,z1,o1,z2,o2,right,left,L=34,a=0,b=None):
        # a strip of the outside, from height z1 (pushed out by o1) to z2 (o2), on both faces. a..b limits it along the wall
        b=b or L; A1=-o1 if a==0 else a; A2=-o2 if a==0 else a
        if right: s.f_(right,(A1,-o1,z1),(b,-o1,z1),(b,-o2,z2),(A2,-o2,z2))
        if left: s.f_(left,(-o1,A1,z1),(-o1,b,z1),(-o2,b,z2),(-o2,A2,z2))
def lamp(s,z,cs,rs,sz,base=2.6,at=.9,lit='#ffe766',frame=N,pole=(W,'#a9bdf7'),lean=.25):
    u=np.array([1,-1,0])/2**.5; P=np.array([at,at,0.])
    w=.17
    k=lambda a,zz,o=0: tuple(P+u*a+np.array([-o,-o,zz]))
    s.f_(pole[0],k(-w,base),k(0,base),k(0,z+.2),k(-w,z+.2)); s.f_(pole[1],k(0,base),k(w,base),k(w,z+.2),k(0,z+.2))
    a=cs*sz/2+.1; h=rs*sz+.2; top=lambda t:-lean*t  # head leans forward over the viewer
    s.f_(W,k(-a-.09,z-.09,0),k(a+.09,z-.09,0),k(a+.09,z+h+.09,lean*h),k(-a-.09,z+h+.09,lean*h))
    s.f_(frame,k(-a,z,.02),k(a,z,.02),k(a,z+h,lean*h+.02),k(-a,z+h,lean*h+.02))
    for r in range(rs):
        for c in range(cs):
            x0=-a+.1+c*sz; z0=.1+r*sz; g=.11*sz
            q=[(x0+g,z0+g),(x0+sz-g,z0+g),(x0+sz-g,z0+sz-g),(x0+g,z0+sz-g)]
            s.f_(lit,*[k(x,z+zz,lean*zz+.04) for x,zz in q])
def ground(s,pal,ribs=True,doors=True,n=9,step=1.05):
    # lower wall
    s.band(-2.2,0,1.25,0,pal['wr'],pal['wl'])
    if doors:
        for i in range(n):
            a=.4+i*step; s.f_(pal['door'],(a,-.01,0),(a+.95,-.01,0),(a+.95,-.01,.82),(a,-.01,.82)); s.f_(pal['door'],(-.01,a,0),(-.01,a+.95,0),(-.01,a+.95,.82),(-.01,a,.82))
    s.band(1.25,.03,1.5,.03,pal['yr'],pal['yl'])
    # the back of the seating leans out over the street
    s.band(1.5,0,3.0,.85,pal['sr'],pal['sl'])
    if ribs:
        for i in range(n):
            a=.3+i*step; w=.3
            s.f_(pal['rr'],(a,-.02,1.5),(a+w,-.02,1.5),(a+w,-.89,3.0),(a,-.89,3.0)); s.f_(pal['rl'],(-.02,a,1.5),(-.02,a+w,1.5),(-.89,a+w,3.0),(-.89,a,3.0))
    s.band(3.0,.87,3.22,.87,pal['wr'],pal['wl'])
    # shadow under the roof, then the roof edge
    s.band(3.22,.55,3.75,.55,pal['gap'],pal['gap'])
    s.band(3.75,.55,3.75,1.25,pal['ur'],pal['ul'])
    s.band(3.75,1.25,4.05,1.25,pal['yr'],pal['yl'])
def tile(body,sky): return f'<rect x="-200" y="-200" width="912" height="912" fill="{sky}"/>{body}'
day=dict(wr='#c3d1fb',wl='#ffffff',door=N,yr='#dba800',yl=Y,sr='#5b7be0',sl='#8ea6f3',rr='#c3d1fb',rl='#ffffff',gap=N,ur='#7f97ea',ul='#a9bdf7')
night=dict(day,sr='#2a4fc9',sl='#3f66e0',rr='#a9bdf7',rl='#ffffff',gap='#060f33',ur='#2a4fc9',ul='#3f66e0',door='#060f33')
out={}
c=Cam(); lamp(c,5.0,3,2,.62); ground(c,day); out['a']=tile(''.join(c.o),B)
c=Cam(); lamp(c,5.0,3,2,.62,frame=B); ground(c,night); out['b']=tile(''.join(c.o),N)
c=Cam(d=6.2,aim=2.9,f=600); lamp(c,4.9,3,2,.66); ground(c,dict(day,wr='#dba800',wl=Y,yr='#c3d1fb',yl=W),doors=False); out['c']=tile(''.join(c.o),B)
def sheet(out,path):
    o=Image.new('RGB',(1300,490),'#ddd')
    for k,(n,b) in enumerate(out.items()):
        open(f'/tmp/up/{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{b}</svg>')
        for s,xy in ((400,(20+k*425,10)),(60,(20+k*425,420)),(42,(100+k*425,430)),(32,(160+k*425,435))):
            subprocess.run(['rsvg-convert','-w',str(s),f'/tmp/up/{n}.svg','-o','/tmp/up/t.png'],check=True); o.paste(Image.open('/tmp/up/t.png').convert('RGB'),xy)
    o.save(path)
if __name__=='__main__': sheet(out,'/tmp/up/sheet.png')
