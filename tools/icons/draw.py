import json,subprocess
from PIL import Image
B,N,Y,W='#1a44c8','#0b1c55','#ffd000','#ffffff'
def draw(sky=B,wall=W,wall2='#dbe4ff',line='#a9bdf7',band=Y,band2='#dba800',edge=N,col=N,glass='#7f97ea',pan=W,truss=W,frame=N,port=B,hdr='#c3d1fb',simple=0,flood=(406,4)):
    o=[]; P=lambda c,d,x='':o.append(f'<path fill="{c}" d="{d}"{x}/>'); L=lambda c,w,d:o.append(f'<path fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round" d="{d}"/>')
    o.append(f'<rect x="-200" y="-200" width="912" height="912" fill="{sky}"/>')
    # floodlight, behind the corner
    x,dy=flood
    P(W,f'M{x-9} {150+dy}H{x}V420H{x-9}Z'); P(line,f'M{x} {150+dy}H{x+9}V420H{x}Z')
    P(W,f'M{x-72} {40+dy}L{x+66} {52+dy}L{x+60} {152+dy}L{x-66} {148+dy}Z'); P(frame,f'M{x-65} {48+dy}L{x+58} {59+dy}L{x+53} {144+dy}L{x-60} {140+dy}Z')
    q=lambda u,v:( (1-v)*((1-u)*(x-65)+u*(x+58))+v*((1-u)*(x-60)+u*(x+53)), dy+(1-v)*((1-u)*48+u*59)+v*((1-u)*140+u*144))
    for r in range(2):
        for c in range(3):
            a,b,t,s=.05+c*.31,.05+c*.31+.27,.08+r*.45,.08+r*.45+.37; P('#ffe766','M'+'L'.join('%.1f %.1f'%q(*k) for k in ((a,t),(b,t),(b,s),(a,s)))+'Z')
    # white framework at the back of the stand
    w=11 if simple else 9
    L(truss,w,'M136 150V58L24 106L34 160L112 420'); L(truss,w,'M136 58L290 212')
    L(truss,w-2,'M24 106L132 160M34 160L136 118M34 160L128 226M58 238L130 178M58 238L124 292M80 312L126 250'+('' if simple else 'M80 312L120 352M100 376L122 318'))
    # end wall of the big stand
    P(wall,'M132 150L336 330V712H84Z'); P(wall2,'M232 238L336 330V712H226Z')
    if not simple:
        L(line,5,'M182 220L172 712M282 300L281 712')
    for cx,cy in ((160,268),(206,334),(154,356),(202,418),(148,440),(198,500)): o.append(f'<ellipse cx="{cx}" cy="{cy}" rx="15" ry="16" fill="{port}"/>')
    P(port,'M246 372L272 392V712H244Z')
    # the wide sloping roof end
    P(band,'M130 122L470 318V400L344 404L128 186Z'); P(band2,'M128 186L344 404L330 404L128 206Z'); L(edge,10,'M128 122L472 320')
    # curved corner with columns
    P(col,'M322 372Q420 336 560 356L712 372V712H322Z'); P(hdr,'M322 372Q420 336 560 356L712 372V402L560 390Q420 372 322 404Z')
    for a,b,t1,t2 in ((336,366,414,408),(380,418,406,402),(434,476,401,401),(492,540,402,405),(556,610,407,412)):
        P(pan,f'M{a} {t1+6}L{b} {t2+6}V{t2+66}L{a} {t1+64}Z'); P(glass,f'M{a} {t1+80}L{b} {t2+82}V712H{a}Z')
    return ''.join(o)

def lampat(P,x,dy,frame,line):
    P(W,f'M{x-9} {150+dy}H{x}V420H{x-9}Z'); P(line,f'M{x} {150+dy}H{x+9}V420H{x}Z')
    P(W,f'M{x-66} {40+dy}L{x+66} {50+dy}L{x+60} {146+dy}L{x-61} {142+dy}Z'); P(frame,f'M{x-59} {48+dy}L{x+58} {57+dy}L{x+53} {138+dy}L{x-54} {134+dy}Z')
    q=lambda u,v:((1-v)*((1-u)*(x-59)+u*(x+58))+v*((1-u)*(x-54)+u*(x+53)),dy+(1-v)*((1-u)*48+u*57)+v*((1-u)*134+u*138))
    for r in range(2):
        for c in range(3):
            a,b,k,s=.05+c*.31,.05+c*.31+.27,.08+r*.45,.08+r*.45+.37; P('#ffe766','M'+'L'.join('%.1f %.1f'%q(*z) for z in ((a,k),(b,k),(b,s),(a,s)))+'Z')
def corner(sky=B,wall=W,shift='translate(34 26) scale(.95)',side='#a9bdf7',line='#8ea6f3',band=Y,band2='#dba800',truss=W,frame=N,port=B,banner=B,glass=N,edge=N,flood=(392,-30),side2='#7f97ea'):
    o=[]; P=lambda c,d,x='':o.append(f'<path fill="{c}" d="{d}"{x}/>'); L=lambda c,w,d:o.append(f'<path fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round" d="{d}"/>')
    o.append(f'<rect x="-200" y="-200" width="912" height="912" fill="{sky}"/>'); lampat(P,*flood,frame,line)
    X=[216,308,386,452,508,556,600,640]                      # frames get closer together as the side runs away
    top=lambda x:60+(x-216)*.50; low=lambda x:140+(x-216)*.36; roof=lambda x:168+(x-216)*.33
    # back of the framework, then the walls
    L(truss,8,f'M216 {top(216)}L118 168M216 168V{top(216)}')
    P(side,'M216 160L712 324V712H208Z'); P(side2,'M216 160L712 324V352L216 208Z')
    # banner and windows on the long side
    P(banner,'M226 211L300 233V712H219Z'); P(Y if banner!=Y else W,'M223 330L300 344V372L222 360Z')
    for a,b in ((324,392),(408,466),(480,530),(543,586),(598,636)):
        g=lambda x,y:y+(x-216)*(.33-(y-170)*.00085)
        P(glass,f'M{a} {g(a,322):.0f}L{b} {g(b,322):.0f}V{g(b,392):.0f}L{a} {g(a,392):.0f}Z')
    # end wall, round windows, and the sloping roof end that hangs over the street
    P(wall,'M216 176L88 330V712H208Z')
    for cx,cy in ((182,276),(179,346),(176,416),(173,486)): o.append(f'<ellipse cx="{cx}" cy="{cy}" rx="16" ry="18" fill="{port}"/>')
    P(port,'M104 348L142 322V712H100Z')
    P(band,'M216 150L112 158L-6 262L-2 290L88 350L216 206Z'); P(band2,'M88 350L216 206V186L84 332L-2 278V290Z'); L(edge,9,'M216 148L112 157L-6 261')
    # front of the framework: top rail, lower rail and a strut for each bay
    pts='L'.join(f'{x} {top(x):.0f}' for x in X); L(truss,9,'M'+pts); L(truss,8,'M'+'L'.join(f'{x} {low(x):.0f}' for x in X[1:]))
    for i,x in enumerate(X[1:],1):
        w=max(4.5,8.5-i*.6); L(truss,w,f'M{x} {top(x):.0f}V{low(x):.0f}L{x-(X[i]-X[i-1])*.72:.0f} {roof(x)+86-i*8:.0f}'); 
        L(truss,w,f'M{X[i-1]} {top(X[i-1]) if i%2 else low(X[i-1]):.0f}L{x} {low(x) if i%2 else top(x):.0f}')
    return o[0]+f'<g transform="{shift}">'+''.join(o[1:])+'</g>'
out={'a':draw(),'b':corner(),'c':corner(sky=N,frame='#2f5bea',edge=W,port='#2f5bea',side='#7f97ea',side2='#5b7be0',line='#6f8cec',glass='#0b1c55')}
def sheet(out,path):
    o=Image.new('RGB',(1300,490),'#ddd')
    for k,(n,b) in enumerate(out.items()):
        open(f'/tmp/er/{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{b}</svg>')
        for s,xy in ((400,(20+k*425,10)),(60,(20+k*425,420)),(42,(100+k*425,430)),(32,(160+k*425,435))):
            subprocess.run(['rsvg-convert','-w',str(s),f'/tmp/er/{n}.svg','-o','/tmp/er/t.png'],check=True); o.paste(Image.open('/tmp/er/t.png').convert('RGB'),xy)
    o.save(path)
if __name__=='__main__': json.dump(out,open('/tmp/er/er.json','w')); sheet(out,'/tmp/er/sheet.png')
