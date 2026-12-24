"""Makes stand-ins for the Windows fonts from open ones: Selawik + Inter (Segoe UI), Fluent icons, JetBrains Mono (Cascadia).

fonts.py <dir with selawik/ and icons/ unpacked>; writes to <dir>/out
"""
import re,glob,subprocess,os,sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.svgLib.path import parse_path
from fontTools.fontBuilder import FontBuilder
S=sys.argv[1]+'/'; O=S+'out/'; os.makedirs(O,exist_ok=True)
def name(f,fam,sub,w):
    n=f['name']; n.names=[]; ps=(fam+'-'+sub).replace(' ','')
    rib=sub in('Regular','Bold')
    v={1:fam if rib else fam+' '+sub,2:sub if rib else 'Regular',3:ps,4:fam+' '+sub,5:'Version 1.0',6:ps}
    if not rib: v[16]=fam; v[17]=sub
    for k,x in v.items(): n.setName(x,k,3,1,0x409)
    f['OS/2'].usWeightClass=w; s=f['OS/2'].fsSelection&~0x61; f['OS/2'].fsSelection=s|(0x20 if sub=='Bold' else 0x40); f['head'].macStyle=1 if sub=='Bold' else 0
want=[0x20A6,0x2022,0x2013,0x2014,0x2026,0x2192,0x2190,0x2212,0xB7,0x2019,0x2018,0x201C,0x201D,0x25CF,0x2713,0x2264,0x2265,0xD7,0x1ECD,0x1EB9,0x1E63,0x2009,0x202F,0x200B]
inter={}
for w,st in ((300,'Light'),(400,'Regular'),(600,'SemiBold'),(700,'Bold')):
    p=subprocess.run(['fc-match','-f','%{file}|%{index}','Inter:style='+st],capture_output=True,text=True).stdout.split('|'); inter[w]=TTFont(p[0],fontNumber=int(p[1])&0xffff)
for w,st in ((300,'Light'),(400,'Regular'),(600,'Semibold'),(700,'Bold')):
    src=glob.glob(S+f'selawik/package/files/selawik-latin-{w}-normal.woff2')[0]; f=TTFont(src); f.flavor=None
    cm=f.getBestCmap(); I=inter[w]; ic=I.getBestCmap(); gs=I.getGlyphSet(); k=f['head'].unitsPerEm/I['head'].unitsPerEm; k*=.96; miss=[]
    for c in want:
        if c in cm or c not in ic: continue
        miss.append(hex(c)); g=ic[c]; pen=TTGlyphPen(None); gs[g].draw(TransformPen(Cu2QuPen(pen,1,reverse_direction='CFF ' in I),(k,0,0,k,0,0))); nn='u%04X'%c
        f.setGlyphOrder(f.getGlyphOrder()+[nn]); f['glyf'].glyphs[nn]=pen.glyph(); f['glyf'].glyphOrder=f.getGlyphOrder(); f['glyf'].glyphs[nn].recalcBounds(f['glyf']); f['hmtx'].metrics[nn]=(round(gs[g].width*k),getattr(f['glyf'].glyphs[nn],'xMin',0) or 0)
        for t in f['cmap'].tables:
            if t.isUnicode(): t.cmap[c]=nn
    for tag in ('DSIG','prep','fpgm','cvt ','gasp','hdmx','VDMX','LTSH'): 
        if tag in f: del f[tag]
    for g in f['glyf'].glyphs.values():
        if hasattr(g,'data'): g.expand(f['glyf'])
        g.removeHinting()
    for fam in ('Segoe UI','Segoe UI Variable','Segoe UI Variable Text','Segoe UI Variable Display','Segoe UI Variable Small'):
        name(f,fam,st,w); f.save(O+(fam+'-'+st).replace(' ','')+'.ttf')
M={0xF0E2:'grid',0xE8C7:'payment',0xE8A5:'document',0xEA18:'shield',0xE9F9:'document_data',0xE72E:'lock_closed',0xE710:'add',0xE8C8:'copy',0xE74E:'save',0xE821:'briefcase',0xE790:'color',0xE82D:'book_open',0xE80F:'home',0xEB51:'heart',0xE825:'building_bank',0xE95E:'heart_pulse',0xE76C:'chevron_right',0xE716:'people',0xE916:'timer',0xE9D2:'data_histogram',0xE1D3:'database',0xE943:'code',0xE7B8:'box',0xE7F8:'laptop',0xE804:'vehicle_car',0xE701:'wifi_1',0xE74C:'apps',0xE721:'search',0xE7BA:'warning',
0xE700:'navigation',0xE713:'settings',0xE72B:'arrow_left',0xE711:'dismiss',0xE712:'more_horizontal',0xE70D:'chevron_down',0xE70E:'chevron_up',0xE76B:'chevron_left',0xE96E:'chevron_down',0xE96D:'chevron_up',0xE974:'chevron_right',0xE973:'chevron_left',0xE73E:'checkmark',0xE73C:'subtract',0xE787:'calendar_ltr',0xE894:'dismiss',0xF78D:'eye',0xE890:'eye',0xE74D:'delete',0xE70F:'edit',0xE72A:'arrow_right',0xE8BB:'dismiss',0xE921:'subtract',0xE922:'maximize',0xE923:'square_multiple',0xE946:'info',0xF13F:'info',0xF13D:'dismiss',0xF13E:'checkmark',0xF13C:'important',0xE896:'arrow_download',0xE898:'arrow_upload',0xE838:'folder_open',0xE8F1:'library',0xE77B:'person',0xE8D4:'contact_card',0xE1CB:'tag',0xE8EC:'tag',0xE7C3:'document'}
U=2048; go=['.notdef','space']; gl={'.notdef':TTGlyphPen(None).glyph(),'space':TTGlyphPen(None).glyph()}; cm={32:'space'}
def add(c,d):
    pen=TTGlyphPen(None); parse_path(d[0],TransformPen(Cu2QuPen(pen,1,reverse_direction=False),(U/d[1],0,0,-U/d[1],0,U))) ; n='u%04X'%c; go.append(n); gl[n]=pen.glyph(); cm[c]=n
bad=[]
for c,n in sorted(M.items()):
    fs=[S+f'icons/package/icons/{n}_{z}_regular.svg' for z in (20,24,16)]; fs=[p for p in fs if os.path.exists(p)]
    if not fs: bad.append(n); continue
    s=open(fs[0]).read(); add(c,(' '.join(re.findall(r' d="([^"]+)"',s)),float(re.search(r'viewBox="0 0 (\d+)',s)[1])))
for c,q in ((0xF13C,'M9.1 5h1.8v6.4h-1.8Z M9 13h2v2h-2Z'),(0xF13F,'M9 5h2v2h-2Z M9.1 8.6h1.8v6.4h-1.8Z')): go.remove('u%04X'%c); add(c,(q,20.))
add(0xF136,('M10 2a8 8 0 1 1 0 16a8 8 0 1 1 0 -16Z',20.)); print('missing icons',bad)
fb=FontBuilder(U,isTTF=True); fb.setupGlyphOrder(go); fb.setupCharacterMap(cm); fb.setupGlyf(gl); fb.setupHorizontalMetrics({n:(U,getattr(gl[n],'xMin',0) or 0) for n in go}); fb.setupHorizontalHeader(ascent=U,descent=0); fb.setupNameTable({}); fb.setupOS2(sTypoAscender=U,sTypoDescender=0,usWinAscent=U,usWinDescent=0); fb.setupPost()
for fam in ('Segoe Fluent Icons','Segoe MDL2 Assets'): name(fb.font,fam,'Regular',400); fb.save(O+fam.replace(' ','')+'.ttf')
f=TTFont('/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf')
for t in ('GSUB','DSIG','prep','fpgm','cvt ','gasp'):
    if t in f: del f[t]
I=inter[400]; gs=I.getGlyphSet(); g=I.getBestCmap()[0x20A6]; adv=f['hmtx']['A'][0]; k=adv/gs[g].width; pen=TTGlyphPen(None)
gs[g].draw(TransformPen(Cu2QuPen(pen,1,reverse_direction='CFF ' in I),(k,0,0,k,0,0))); n='u20A6'  # the naira sign is missing there
f.setGlyphOrder(f.getGlyphOrder()+[n]); f['glyf'].glyphs[n]=pen.glyph(); f['glyf'].glyphOrder=f.getGlyphOrder(); f['glyf'].glyphs[n].recalcBounds(f['glyf']); f['hmtx'].metrics[n]=(adv,f['glyf'].glyphs[n].xMin)
for t in f['cmap'].tables:
    if t.isUnicode(): t.cmap[0x20A6]=n
name(f,'Cascadia Mono','Regular',400); f.save(O+'CascadiaMono.ttf')
