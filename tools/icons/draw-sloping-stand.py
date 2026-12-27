import json,subprocess,sys
from PIL import Image
B,N,Y,W='#1a44c8','#0b1c55','#ffd000','#ffffff'
def draw(sky=B,v=0,lampx=414):
    o=[]; P=lambda c,d:o.append(f'<path fill="{c}" d="{d}"/>'); L=lambda c,w,d:o.append(f'<path fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round" d="{d}"/>')
    o.append(f'<rect x="-200" y="-200" width="912" height="912" fill="{sky}"/>')
    # floodlight, behind the stand
    x=lampx; P(W,f'M{x-8} 140H{x}V400H{x-8}Z'); P('#a9bdf7',f'M{x} 140H{x+8}V400H{x}Z')
    a,b,c,d=(x-62,50),(x+62,58),(x+57,146),(x-57,142); P(W,'M'+'L'.join(f'{p[0]} {p[1]}' for p in (a,b,c,d))+'Z')
    I=[(x-55,58),(x+54,65),(x+50,138),(x-50,135)]; P(N,'M'+'L'.join(f'{p[0]} {p[1]}' for p in I)+'Z')
    q=lambda u,t:tuple((1-t)*((1-u)*I[0][k]+u*I[1][k])+t*((1-u)*I[3][k]+u*I[2][k]) for k in(0,1))
    for r in range(2):
        for k in range(3):
            u,t=.05+k*.31,.08+r*.45; P('#ffe766','M'+'L'.join('%.1f %.1f'%q(*z) for z in ((u,t),(u+.27,t),(u+.27,t+.37),(u,t+.37)))+'Z')
    # framework at the back: a far frame in shade, then the near one
    far='#8ea6f3'
    L(far,5,'M50 108L88 292L140 398M62 190L140 150M75 240L140 210M90 296L140 274')
    L(W,9,'M143 150V46L25 98V142L62 300L138 420'); L(W,9,'M143 46L302 182')
    L(W,6,'M25 98L142 140M25 142L143 104M25 142L140 206M42 214L140 164M42 214L138 272M60 292L138 232M60 292L136 338M98 358L136 300')
    # end wall: white cladding, a shaded bay, tall windows, last bay
    P(W,'M136 150L356 410V712H122Z'); P('#dbe4ff','M236 270L356 410V712H232Z')
    P(B,'M284 330L320 372V712H281Z'); L('#dbe4ff',4,'M302 340V712M280 402H322M279 450H322')
    L('#a9bdf7',4,'M236 300L232 712'); L('#c3d1fb',3,'M250 326V712M266 342V712'); 
    if v!=1: L('#c3d1fb',4,'M135 292L234 366L131 372M234 366L232 444L128 452M232 444L230 522')
    for cx,cy in ((164,274),(204,326),(161,352),(202,404),(158,430),(200,482)):
        o.append(f'<ellipse cx="{cx}" cy="{cy}" rx="13" ry="14.500" fill="{B}"/>')
    P('#a9bdf7','M136 194L356 424V446L134 216Z')
    # the great sloping end: shallow at first, then dropping away, with white edges
    P(Y,'M137 140L302 184L486 336V420L352 420L137 194Z')
    P('#e3b400','M137 194L352 420H378L137 168Z')
    L(W,9,'M356 424L138 194V141L302 184L485 337V420')
    # curved corner: dark columns, white panels
    P(N,'M340 404Q440 356 584 376L712 392V712H340Z'); P('#c3d1fb','M340 404Q440 356 584 376L712 392V414L584 402Q440 382 340 430Z')
    for a,b,t,u in ((352,380,440,433),(394,432,430,424),(446,490,422,420),(504,552,420,422),(566,620,424,430)):
        P(W,f'M{a} {t+2}L{b} {u+2}V{u+50}L{a} {t+48}Z'); P('#7f97ea',f'M{a} {t+62}L{b} {u+64}V712H{a}Z')
    return ''.join(o)
out={'a':draw(v=1),'b':draw()}
old=json.load(open('/tmp/er/er.json')); out['old']=old.get('old',old['a'])
def sheet(path):
    o=Image.new('RGB',(1300,490),'#ddd')
    for k,(n,b) in enumerate(out.items()):
        open(f'/tmp/er/f-{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{b}</svg>')
        for s,xy in ((400,(20+k*425,10)),(60,(20+k*425,420)),(42,(100+k*425,430)),(32,(160+k*425,435))):
            subprocess.run(['rsvg-convert','-w',str(s),f'/tmp/er/f-{n}.svg','-o','/tmp/er/t.png'],check=True); o.paste(Image.open('/tmp/er/t.png').convert('RGB'),xy)
    o.save(path)
json.dump(out,open('/tmp/er/fin.json','w')); sheet('/tmp/er/sheet.png')
