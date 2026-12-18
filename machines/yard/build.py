"""Procedural yard fleet for Blender background mode. Metres, x forward, y left, z up.
Coordinates are art placement guides. Only machines/spec.ts and Works MIXER own clearance.
Run with the game heavy.sh wrapper. No fonts, image libraries or online assets required.
"""
import bpy, math, sys, json, zlib, struct, argparse
import numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi
HERE=Path(__file__).resolve().parent
P=argparse.ArgumentParser()
P.add_argument('--only',default='')
P.add_argument('--size',type=int,default=1024)
P.add_argument('--samples',type=int,default=8)
P.add_argument('--out',type=Path,default=HERE)
args=P.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
args.out.mkdir(parents=True,exist_ok=True)
assert args.samples>0 and args.size>=512
pal=dict(coal='19232c',black='121a20',rubber='232a2f',edge='465563',base='384854',rim='bac5c9',
         chrome='d8e1e2',ivory='f9f5e7',white='ffffff',amber='ffb51f',gold='ffad15',lemon='d6f21c',
         scarlet='ef4225',red='c72421',sky='159aa7',jade='067881',ink='172d3f',orange='ff6916',
         blue='156491',ocean='1b4a69',wood='cc9655',oak='996236',glass='305065',ice='9fc7d4',
         lamp='fff3bb',stripe='ffdd58',lime='eaff2b',tyre='20282e')
# Each surface token carries its own finish. Each moving link has one local pivot.
def part(name='shell',pivot=(0,0,0)):
    global node
    node=name
    if name in origins:assert origins[name]==pivot
    origins[name]=pivot

def shape(verts,faces,paint,bevel=0,smooth=False):
    tag=(node,paint,bevel if not low else 0,smooth)
    vs,fs=pieces.setdefault(tag,([],[]))
    n=len(vs);vs.extend(verts);fs.extend([tuple(n+j for j in f) for f in faces])

def box(x,y,z,a,b,c,paint,bev=0):
    dx,dy,dz=a/2,b/2,c/2
    assert min(dx,dy,dz)>0
    pts=[(x+i*dx,y+j*dy,z+k*dz) for k in (-1,1) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    shape(pts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],paint,min(bev,dx*.65,dy*.65,dz*.65))

def rod(a,b,r,paint,n=10,top=None):
    a,b=Vector(a),Vector(b)
    d=(b-a).normalized();u=d.orthogonal().normalized();v=d.cross(u)
    n=max(4,n//2) if low else n
    pts=[tuple(p+radius*(u*cos(i*2*pi/n)+v*sin(i*2*pi/n))) for p,radius in [(a,r),(b,r if top is None else top)] for i in range(n)]
    shape(pts,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],paint,0,True)
def cyl(x,y,z,r,h,axis,col,n=12,r2=None):
    u=Vector((x,y,z));v=Vector((int(axis=='x'),int(axis=='y'),int(axis=='z')))*h/2
    rod(u-v,u+v,r,col,n,r2)
def side(x,z,w,h,y,col,depth=.018,bev=0):
    for s in (-1,1):box(x,y*s,z,w,depth,h,col,bev)
def panel(x,z,w,h,y,col):
    side(x,z,w,h,y,'coal',.035,.012)
    side(x,z,w-.039,h-.038,y+.012,col,.028,.01)
def label(x,y,z,w,h,text):
    side(x,z,w,h,y,'white:text'+text,.009)
def wheels(xs,track,r,w,accent='rim',z0=.051):
    for x in xs:
        z=z0+r
        steer=(x==0 if t=='reach' else x==xs[-1])
        for s in (-1,1):
            y=s*(track/2-(.038 if steer and t!='reach' else 0))
            key=('%g'%x)+('L' if s>0 else 'R')
            pivot=(x,y if steer else 0,z)
            nodeid='steer'+key if steer else 'axle'+('%g'%x)
            # The reach has a gap between referee layers at 450-490 mm.
            # Its casing can steer but only the inboard hub bolts can roll.
            if t=='reach':
                if steer:part('case'+key,pivot)
                else:part()
            else:part(nodeid,pivot)
            for radius,width,color in [(r,w*.81,'black'),(r*.948,w,'tyre'),(r*.795,w+.008,'rubber')]:
                if low and color=='rubber':continue
                cyl(x,y,z,radius,width,'y',color,24)
            yf=y+s*(w*.5+.008)
            for R,D,C in [(.645,0,'black'),(.578,.013,accent),(.475,.026,'base'),(.404,.033,'rim'),(.237,.044,'coal'),(.187,.052,accent)]:
                if low and R in (.475,.237,.645):continue
                cyl(x,yf+s*D,z,r*R,.02,'y',C,20 if R>.5 else 14)
            if not low:
                for i in range(5):
                    a=i*2*pi/5
                    for sign in [-1,1]:
                        d=Vector((cos(a),0,sin(a)));u=Vector((-sin(a),0,cos(a)))
                        mid=Vector((x,y,z))+d*(r-.012)
                        rod(mid+u*.026,mid+Vector((0,sign*w*.39,0))-u*.031,.012,'edge',4)
            part(nodeid,pivot)
            rr=r*(.263 if t=='reach' else .322)
            n=4 if low else 8
            for i in range(n):
                a=i*2*pi/n
                cyl(x+cos(a)*rr,yf+s*.046,z+sin(a)*rr,r*.044,.018,'y','coal',5)
            part()
def chassis(rear,nose,w,axles,track,r,tw,accent='rim',z0=.051):
    mid=(rear+nose)/2
    box(mid,0,.521,nose-rear-.18,w*1.16,.59,'coal',.052)
    side(mid,.704,nose-rear-.15,.105,w*.73,'base',.08,.018)
    for a in axles:
        cyl(a,0,z0+r,.144,track,'y','edge')
        side(a,z0+r*2+.076,r*2+.26,.13,w*.81,'coal',w*.34,.028)
        for p in [-1,1]:
            side(a+p*(r+.116),.38,.055,.51,w*.81,'rubber',w*.25)
            side(a+p*(r+.116),.192,.06,.037,w*.81,'rim',w*.25)
    wheels(axles,track,r,tw,accent,z0)
    box(rear+.095,0,.665,.18,w*1.93,.245,'base',.028)
    box(rear+.002,0,.665,.004,w*1.14,.209,'white:warn')
    for s in (-1,1):
        box(rear+.012,s*w*.776,.678,.046,w*.327,.148,'black')
        for j,c in enumerate(('red','scarlet','amber','lamp')):
            box(rear-.008,s*(w*.685+j*w*.063),.678,.015,w*.048,.093,c)
def lamp(x,y,z):
    cyl(x,y,z,.098,.045,'z','coal',12)
    cyl(x,y,z+.081,.08,.121,'z','amber',12,.069)
    cyl(x,y,z+.15,.071,.019,'z','lamp',12)
def rail(a,b,r=.024,col='chrome'):rod(a,b,r,col,8)
def steps(x,y,z=.438,width=.68):
    for j in range(3):
        side(x,z+j*.202,width,.056,y-.1,'rim:tread',.19,.012)
    for i in [-1,1]:side(x+i*width*.45,z+.184,.047,.46,y-.173,'coal',.068)
def cab(tail,nose,width,roof,colour,band='jade',glassbase=1.52,moving=False):
    span=nose-tail;mid=(tail+nose)/2;half=width/2
    box(mid,0,(glassbase+.47)/2,span-.23,width-.48,glassbase-.47,colour,.069)
    # A deep fascia in front of the tyre, with a sill above the wheel arch.
    box(nose-.349,0,(glassbase+.43)/2,.63,width-.162,glassbase-.48,colour,.06)
    box(mid,0,(glassbase+1.22)/2,span-.22,width-.163,glassbase-1.19,colour,.04)
    box(mid-.051,0,(roof+glassbase)/2-.03,span-.22,width-.16,roof-glassbase+.085,'coal',.088)
    box(mid-.025,0,roof-.105,span-.06,width-.052,.19,colour,.055)
    box(mid-.04,0,roof-.009,span*.83,width*.79,.017,'base',.005)
    windowH=roof-glassbase-.238
    box(nose-.107,0,glassbase+windowH*.5+.006,.124,width-.265,windowH,'glass:glass',.042)
    box(nose-.044,0,roof-.208,.10,width-.08,.09,'coal',.021)
    box(nose-.05,0,glassbase-.117,.061,width-.11,.172,band,.015)
    box(nose-.039,0,1.033,.055,width*.594,.625,'coal:grille',.02)
    for i in range(5):box(nose-.009,0,.827+.097*i,.019,width*.545,.024,'edge')
    box(nose-.06,0,.566,.118,width-.02,.227,'base',.036)
    box(nose-.014,0,.651,.024,width-.115,.052,'chrome')
    for s in [-1,1]:
        box(nose-.054,s*(half-.265),.999,.084,.397,.363,'black',.03)
        box(nose-.007,s*(half-.265),1.025,.021,.321,.17,'lamp',.009)
        box(nose-.011,s*(half-.265),.913,.021,.318,.045,'amber')
        box(nose-.03,s*(half-.325),.556,.06,.192,.072,'white')
        rail((nose-.045,s*.29,glassbase+.04),(nose-.041,s*half*.79,glassbase+.20),.017,'black')
        rail((nose-.05,s*.14,glassbase+.04),(nose-.043,s*half*.59,glassbase+.155),.022,'coal')
        for j in range(3):
            box(nose-.012,s*(.18+j*half*.29),roof-.114,.03,.109,.051,'lamp' if j!=2 else 'amber')
        # Mirrors sit inside the fixed mirror envelope.
        rail((nose-.24,s*(half-.109),roof-.25),(nose-.31,s*(half+.123),roof-.327),.025,'coal')
        box(nose-.318,s*(half+.128),roof-.494,.085,.126,.39,'coal',.028)
        box(nose-.365,s*(half+.128),roof-.489,.017,.099,.344,'ice')
        side_x=mid+span*.051
        if moving:part('door'+('L' if s>0 else 'R'))
        y=s*(half-.053)
        sill=1.324 if moving else 1.13
        box(side_x,y,(glassbase+sill)/2-.016,span*.78,.111,glassbase-sill+.048,colour,.034)
        box(side_x,y+s*.082,sill+.022,span*.757,.024,.065,'coal')
        # Bright sill edge and the rear door reveal continue round the cab.
        box(side_x-span*.384,y+s*.058,(sill+glassbase)/2,.027,.024,glassbase-sill,'edge')
        for j in range(3):
            box(side_x+span*.288,y+s*.094,sill+.097+j*.047,span*.132,.017,.017,'edge')
        box(side_x,y+s*.019,glassbase+windowH/2,span*.774,.095,windowH+.045,'coal',.038)
        box(side_x,y+s*.041,glassbase+windowH/2,span*.73,.073,windowH-.039,'glass:glass',.026)
        box(side_x-span*.198,y+s*.083,glassbase+windowH/2,.038,.023,windowH,'black')
        box(side_x,y+s*.059,glassbase-.117,span*.765,.025,.17,band)
        box(side_x-span*.274,y+s*.069,glassbase-.279,.224,.032,.065,'black',.01)
        if moving:part()
        rail((tail+.107,s*(half-.008),.987),(tail+.107,s*(half-.008),roof-.421),.021)
        box(tail+.041,s*(half-.032),1.224,.067,.105,.217,'amber',.015)
    box(nose-.027,0,(glassbase+roof-.245)/2,.055,.055,windowH+.016,'edge')
    for s in [-1,1]:
        box(nose-.034,s*(half-.18),glassbase-.115,.046,.178,.085,'amber')
    steps(tail+.248,half+.02,.396,.454)
    lamp(tail+.428,-half*.56,roof+.012)
def toolboxes(x,y,z,span,n,h):
    for j in range(n):
        cx=x+(j-(n-1)/2)*span/n
        panel(cx,z,span/n-.015,h,y,'rim:roll')
        side(cx,z-h*.5+.104,min(span/n*.57,.433),.055,y+.037,'black',.04,.012)
        side(cx,z-h*.5+.106,.132,.019,y+.062,'chrome')
def vents(x,y,z,w,h,n=6):
    panel(x,z,w,h,y,'coal:grille')
    for j in range(n):side(x,z-h*.35+j*h*.7/(n-1),w*.9,.023,y+.041,'edge',.028)
def deckrail(a,b,y,z,high=.275):
    for s in [-1,1]:
        rail((a,y*s,z+high),(b,y*s,z+high))
        for i in range(5):
            x=a+(b-a)*i/4
            rail((x,y*s,z),(x,y*s,z+high),.018)

def flatbed():
    chassis(-2.177,6.321,1.18,[0,4.99],1.807,.441,.298)
    cab(4.272,6.331,1.976,2.302,'ivory','jade',1.524)
    box(1.077,0,1.032,6.514,2.372,.144,'edge',.021)
    for i in range(12):
        box(1.064,(i-5.5)*.191,1.112,6.347,.186,.02,'wood:timber' if i%2 else 'oak:timber')
    side(1.067,1.039,6.46,.154,1.17,'jade',.04)
    for i in range(18):
        x=-1.99+i*.354
        side(x,1.045,.225,.048,1.192,'white' if i%2 else 'scarlet',.012)
    for x in [-1.967,-.63,1.005,2.634,3.78]:
        side(x,.941,.165,.214,1.13,'base',.13,.015)
        side(x+.008,.95,.114,.135,1.192,'coal',.009)
        side(x,.864,.13,.037,1.185,'chrome')
    for x in [4.042,4.163]:side(x,1.662,.071,1.135,1.097,'jade',.087)
    for j in range(6):box(4.115,0,1.246+j*.177,.08,2.285,.104,'jade',.009)
    toolboxes(2.243,1.018,.728,2.129,2,.409)
    side(1.731,.537,2.74,.083,1.071,'chrome',.087)
    part('stakes')
    for x in [-1.967,-.63,1.005,2.634,3.78]:
        side(x,.984,.107,1.153,1.135,'oak:timber',.091,.01)
        side(x,1.546,.122,.055,1.135,'chrome',.103)
        side(x,1.395,.114,.089,1.136,'gold',.094)
    # Short hydraulic pallet table in the fixed deck's two cargo pockets.
    part('jacks',(.948,0,1.071))
    for x in [-.248,2.145]:
        for s in [-1,1]:
            cyl(x,s*.789,1.111,.074,.08,'z','rim',8)
    part('load')
    box(.952,0,1.137,2.709,2.084,.044,'edge')
    for j in range(2):
        x=.263+j*1.361
        box(x,0,1.591,1.313,2.014,.926,'wood:timber',.018)
        for a in [-.535,.535]:
            box(x+a,0,1.601,.088,2.069,.919,'oak:timber')
            box(x+a,0,2.066,.127,2.079,.022,'gold')
            side(x+a,1.598,.122,.951,1.044,'gold',.018)
            side(x+a,1.419,.135,.16,1.059,'black',.024,.012)
            side(x+a,1.432,.082,.087,1.074,'chrome')
        for z in [1.22,1.95]:side(x,z,1.291,.098,1.018,'oak:timber',.04)
        for s in [-1,1]:
            rail((x-.49,s*1.027,1.27),(x+.49,s*1.027,1.894),.043,'oak')
        label(x,1.048,1.65,.905,.278,'CARGO')
    part()
def tender():
    chassis(-4.045,7.684,1.678,[-.75,.75,4.8],2.763,.608,.451,'lemon')
    cab(5.086,7.39,2.965,3.241,'lemon','black',1.842,True)
    box(.594,0,1.988,9.21,2.578,2.932,'lemon',.099)
    box(.611,0,3.395,9.182,3.085,.223,'lemon',.064)
    box(.565,0,3.517,8.851,2.78,.05,'base:tread')
    box(.09,0,3.56,3.427,1.619,.053,'edge:grille')
    side(.587,2.895,9.172,.823,1.544,'lemon',.156,.024)
    side(.587,2.659,9.173,.244,1.641,'white:check',.031)
    side(.587,2.451,9.173,.077,1.641,'white',.026)
    for x in [-3.442,2.39,3.683]:
        box(x,0,1.674,1.155,3.156,1.31,'lemon',.024)
    toolboxes(-3.219,1.585,1.628,1.447,1,1.342)
    toolboxes(-.302,1.585,1.913,4.17,3,.936)
    toolboxes(3.023,1.585,1.633,2.235,2,1.474)
    vents(-2.711,1.623,3.036,2.163,.393,4)
    label(1.004,1.633,3.081,3.42,.379,'AIRFIELD')
    side(4.47,3.027,.721,.254,1.636,'black')
    for x in [-3.796,4.741]:
        side(x,3.372,.272,.12,1.614,'amber',.055)
        side(x+.149,3.372,.128,.12,1.614,'white',.055)
    for x in [-1.815,0,1.832]:
        side(x,1.276,.839,.184,1.583,'lemon',.123,.021)
    box(-4.014,0,2.025,.066,3.162,2.65,'white:warn')
    box(-4.046,0,2.417,.031,1.578,1.127,'coal:grille')
    for s in [-1,1]:
        box(-4.046,1.228*s,2.976,.038,.415,.144,'scarlet')
        for i in range(5):
            box(-4.061,s*1.238,1.31+.247*i,.014,.312,.075,'lamp' if i==0 else 'red')
    # Recessed monitors, roof access, pump panel and retroreflective trim.
    deckrail(-3.79,4.852,1.398,3.384,.227)
    side(.065,1.375,4.941,.095,1.625,'white:warn',.017)
    panel(4.482,1.956,.638,.86,1.614,'base')
    for k in range(3):
        side(4.488,1.795+k*.184,.428,.08,1.65,'rim',.041)
    box(6.611,0,3.263,.243,2.538,.074,'black',.013)
    for s in [-1,1]:
        box(6.611,s*.997,3.36,.221,.51,.134,'scarlet',.035)
        box(6.611,s*.599,3.354,.223,.246,.135,'lamp',.034)
    box(7.441,0,1.483,.076,2.819,.189,'white:check')
    # Bumper and roof elevation share the local trunnion.
    box(7.481,0,.592,.398,3.21,.349,'black',.056)
    box(7.66,0,.599,.033,2.967,.198,'white:warn')
    for n,x,z,sz in [('roof',5.912,3.309,1.012),('bumper',7.424,.878,.505)]:
        cyl(x,0,z-.102,.219*sz,.242,'z','coal',18)
        part(n+'Yaw',(x,0,z))
        cyl(x,0,z,.19*sz,.125,'z','red',16)
        for s in (-1,1):box(x,s*.122*sz,z+.067*sz,.142*sz,.079*sz,.225*sz,'scarlet',.021)
        part(n+'Aim',(x,0,z+.096*sz))
        cyl(x+.167*sz,0,z+.096*sz,.074*sz,.544*sz,'x','rim',14)
        cyl(x+.392*sz,0,z+.096*sz,.108*sz,.207*sz,'x','coal',14)
        cyl(x+.501*sz,0,z+.096*sz,.107*sz,.021*sz,'x','gold',14)
        cyl(x+.515*sz,0,z+.096*sz,.075*sz,.01*sz,'x','black',14)
        part()
def broom():
    chassis(-3.879,6.483,1.231,[0,5],1.947,.495,.347)
    cab(4.102,6.482,2.071,3.58,'orange','ivory',1.986)
    box(-1.509,0,1.878,4.61,1.79,2.53,'orange',.089)
    box(-1.529,0,3.114,4.68,2.299,.145,'base',.033)
    box(-1.47,0,3.199,3.838,1.679,.028,'coal:grille')
    box(-3.83,0,1.979,.083,2.26,2.28,'white:warn')
    box(-3.876,0,2.247,.019,1.533,1.053,'black:grille')
    for i in range(6):
        box(-3.89,0,1.858+i*.154,.012,1.464,.034,'base')
    vents(-2.414,1.095,1.917,2.238,1.39,10)
    toolboxes(-.228,1.09,1.947,1.796,2,1.273)
    side(-1.536,2.899,4.567,.43,1.095,'orange',.185,.029)
    label(-1.453,1.197,2.901,2.861,.374,'RUNWAY')
    side(-1.516,1.276,4.661,.148,1.173,'white:check',.041)
    box(2.49,0,1.654,3.419,1.799,.444,'base',.014)
    side(2.491,1.644,3.298,.266,.942,'orange',.145)
    side(2.487,1.656,3.196,.088,1.018,'ivory')
    deckrail(.871,3.961,.849,1.895,.492)
    for s in (-1,1):
        cyl(.791,s*.687,2.447,.433,.43,'x','edge',20)
        cyl(1.014,s*.687,2.447,.38,.048,'x','coal',20)
        rod((.826,s*.756,2.173),(1.522,s*.76,1.706),.199,'base',16)
        part('fan'+('L' if s==1 else 'R'),(1.049,s*.687,2.447))
        cyl(1.059,s*.687,2.447,.104,.103,'x','gold')
        for i in range(8):
            a=i*pi/4
            rod((1.06,s*.687+.099*cos(a),2.447+.099*sin(a)),(1.06,s*.687+.319*cos(a+.35),2.447+.319*sin(a+.35)),.055,'chrome',6)
        part()
    side(-1.51,2.581,4.56,.152,1.146,'ivory',.033)
    box(5.125,0,3.604,.218,1.519,.083,'base',.018)
    for s in [-1,1]:lamp(5.125,s*.636,3.614)
    # Head pivots with its yoke. The segmented roller spins below the pale shroud.
    for x in [2.01,2.994]:
        for s in [-1,1]:rod((x,s*.783,1.55),(2.5,s*1.087,1.017),.048,'chrome')
    part('hood',(2.5,0,.440))
    box(2.5,0,.932,.934,4.074,.188,'orange',.048)
    box(2.504,0,1.046,.426,3.825,.076,'base',.019)
    for i in [-1,1]:
        box(2.5+i*.458,0,.952,.024,3.96,.122,'white:check')
        box(2.5,i*2.018,.672,.63,.064,.562,'orange',.038)
        cyl(2.5,i*2.055,.44,.186,.054,'y','edge',14)
    part('brush',(2.5,0,.440))
    cyl(2.5,0,.44,.394,3.985,'y','ink',28)
    for i in range(28):
        a=i*2*pi/28
        cyl(2.5+.395*cos(a),0,.44+.395*sin(a),.036,3.964,'y','sky' if i%4 else 'ice',6)
    for j in [-1,0,1]:cyl(2.5,j*1.48,.44,.433,.086,'y','gold',24)
    part()
def compactCab(x,y,w,d,b,h,col):
    box(x,y,b+.155,w,d,.302,col,.041)
    box(x,y,b+h/2,w-.06,d-.073,h-.073,'black',.065)
    box(x,y,b+h-.06,w+.059,d+.067,.12,col,.025)
    for s in [-1,1]:
        box(x,y+s*(d*.5-.023),b+h*.548,w-.2,.05,h*.655,'glass:glass',.021)
        box(x-w*.195,y+s*d*.5,b+h*.548,.059,.043,h*.685,'black')
        box(x+.309,y+s*d*.5,b+h*.327,.153,.036,.037,'rim')
        box(x+s*(w*.5-.02),y,b+h*.54,.052,d-.229,h*.60,'glass:glass',.02)
    for j in range(6):box(x-.51+j*.213,y,b+h+.014,.048,d*.895,.035,'coal')
    box(x+w*.442,y,b+h+.025,.067,d*.88,.05,'white')
def reach():
    chassis(-1.323,6.969,2.076,[0],3.043,.652,.773,'gold')
    wheels([6.20],3.54,.649,.442,'gold')
    wheels([6.20],2.51,.649,.451,'rim')
    box(2.801,0,1.204,8.238,2.92,.503,'gold',.063)
    box(-.254,0,1.642,2.077,3.914,1.103,'scarlet',.115)
    box(-.333,0,2.201,1.749,3.664,.085,'coal:tread')
    box(-1.311,0,1.621,.069,3.598,.633,'white:warn')
    side(2.16,1.416,3.993,.419,1.86,'scarlet',.319,.029)
    label(2.19,2.032,1.421,2.706,.278,'PORT')
    box(2.868,-.867,1.951,4.359,2.066,1.189,'scarlet',.093)
    box(2.979,-1.929,2.035,2.721,.147,.762,'coal:grille')
    for j in range(6):box(2.979,-2.009,1.784+.098*j,2.489,.028,.023,'base')
    box(3.711,1.319,1.482,2.481,1.278,.241,'base:tread')
    box(.32,0,2.312,.126,2.652,.136,'gold')
    for s in [-1,1]:lamp(.321,s*1.09,2.394)
    compactCab(2.039,1.013,1.588,1.68,1.634,1.965,'scarlet')
    steps(3.326,1.968,.512,.823)
    deckrail(3.75,5.165,1.619,1.62,.515)
    for s in [-1,1]:
        rod((3.461,s*.63,1.532),(5.966,s*.63,3.261),.139,'coal',12)
        rod((4.699,s*.63,2.389),(6.226,s*.63,3.47),.098,'chrome',12)
        box(5.732,s*1.536,1.519,1.861,.935,.209,'red',.052)
    box(6.239,0,2.451,1.157,1.469,2.092,'coal',.045)
    for s in [-1,1]:
        cyl(6.112,s*.758,3.103,.212,.096,'y','rim',14)
        cyl(6.112,s*.824,3.103,.109,.049,'y','base',10)
        box(6.51,s*.751,2.446,.221,.038,1.39,'white:warn')
        box(6.894,s*1.527,1.466,.14,.786,.173,'coal')
        box(6.967,s*1.527,1.487,.046,.503,.104,'lamp')
    # Four sliding mast sections terminate at the boom shoulder.
    for j in range(4):
        part('tower'+str(j),(6.245,0,1.516))
        box(6.245,0,3.043,.597-j*.098,1.25-j*.174,3.054,'base' if j%2==0 else 'edge',.022)
        side(6.242,3.05,.224,2.968,.613-j*.087,'chrome',.024)
    part('shoulder',(6.245,0,4.445))
    box(7.463,0,4.443,2.365,1.147,.439,'scarlet',.042)
    side(7.591,4.431,1.813,.137,.575,'white:warn',.016)
    part('extend',(6.245,0,4.445))
    box(8.94,0,4.431,1.721,.874,.316,'base',.04)
    side(8.922,4.436,1.687,.104,.449,'rim',.026)
    part('swivel',(9.628,0,4.37))
    cyl(9.628,0,4.521,.419,.177,'z','black',20)
    box(9.628,0,4.328,1.016,4.068,.277,'gold',.025)
    for x in (9.292,9.964):box(x,0,4.477,.113,3.85,.096,'coal',.013)
    for s in [-1,1]:
        tag='L' if s==1 else 'R'
        part('wing'+tag,(9.628,0,4.37))
        box(9.628,s*1.862,4.317,.759,1.976,.206,'edge',.017)
        box(9.628,s*2.815,4.314,1.13,.238,.31,'gold',.017)
        box(9.628,s*2.944,4.338,.926,.018,.137,'white:warn')
        for j in [-1,1]:
            part('lock'+tag+str(j),(9.628+j*.418,s*2.82,4.208))
            cyl(9.628+j*.418,s*2.82,4.216,.067,.174,'z','coal')
            box(9.628+j*.418,s*2.82,4.159,.213,.089,.061,'chrome',.014)
    part()

def telehandler():
    chassis(-1.347,4.168,1.145,[0,3.07],1.766,.454,.35,'gold')
    # Levelling frame rolls about the longitudinal trunnion, independent of the axles.
    part('level',(1.44,0,1.282))
    box(1.312,0,1.123,5.211,1.854,.537,'gold',.095)
    box(2.986,.434,1.408,1.534,.705,.069,'base:tread',.016)
    side(2.95,1.202,1.571,.122,.99,'white:warn')
    box(-.617,0,1.494,1.393,1.922,.571,'gold',.067)
    box(-1.327,0,1.48,.04,1.706,.335,'white:warn')
    box(-.672,0,1.798,.961,1.604,.049,'coal:grille')
    vents(-.581,1.00,1.491,1.031,.348,4)
    compactCab(1.045,.548,1.678,.911,1.283,1.082,'gold')
    box(1.267,-.738,1.536,2.203,.505,.5,'gold',.06)
    box(1.262,-1.002,1.529,1.518,.021,.29,'coal:grille')
    box(1.267,-1.017,1.527,1.218,.012,.20,'white:textLIFT')
    box(.778,1.003,1.213,.936,.046,.133,'black')
    for x in [.522,1.455]:rail((x,1.011,1.175),(x,1.011,2.243),.022,'coal')
    for s in [-1,1]:
        box(3.105,s*.822,1.072,1.312,.524,.135,'gold',.031)
        box(3.76,s*.793,1.079,.056,.323,.114,'lamp',.011)
    # The original moving boom is prismatic. The two piston end rings
    # stay on the frame and boom respectively throughout its full stroke.
    part('rams',(2.256,-.298,1.247))
    for x in [2.036,2.426]:
        cyl(x,-.298,1.491,.117,.488,'z','rim',12)
        for j in [-1,1]:box(x,-.298+j*.121,1.491,.069,.045,.488,'coal')
    part('outer',(1.94,-.298,1.749))
    box(2.828,-.298,1.746,1.943,.442,.367,'gold',.049)
    box(2.82,-.525,1.746,1.356,.021,.232,'white:textLIFT')
    box(3.672,-.298,1.747,.156,.468,.397,'coal',.018)
    cyl(1.987,-.298,1.742,.134,.47,'y','rim')
    part('inner',(1.94,-.298,1.749))
    box(4.005,-.298,1.744,1.126,.306,.261,'base',.022)
    box(4.009,-.453,1.716,1.018,.021,.083,'chrome')
    part('piston',(4.474,-.298,1.745))
    cyl(4.238,-.298,1.745,.091,.468,'x','chrome',16)
    part('carrier')
    box(4.48,-.296,1.28,.166,.398,1.018,'base',.027)
    cyl(4.485,-.295,1.739,.106,.458,'y','coal')
    cyl(4.484,-.29,.94,.106,.429,'y','rim')
    part('forks',(4.445,0,.666))
    for z in [.547,.846]:box(4.438,0,z,.131,1.671,.117,'gold',.015)
    for side_ in [-1,1]:
        y=side_*.61
        box(4.424,y,.648,.09,.128,.503,'coal',.01)
        box(4.561,y,.415,.325,.138,.084,'coal',.018)
        box(4.439,y,.887,.124,.142,.077,'chrome')
    part()
def mixer():
    chassis(-4.244,4.976,1.227,[-2.991,-1.564,4.1],1.982,.531,.337,'ivory',.008)
    cab(2.597,4.97,2.072,3.21,'ivory','sky',1.829)
    box(.001,0,1.216,8.47,2.234,.343,'edge',.064)
    for x in [-2.163,1.441]:
        box(x,0,1.684,.369,1.841,.636,'jade',.038)
        for s in [-1,1]:
            rail((x,s*.897,1.419),(x,s*.617,2.009),.122,'base')
    cyl(.194,.939,.946,.249,1.637,'x','rim',18)
    for x in [-.385,.783]:cyl(x,.938,.946,.254,.068,'x','coal',18)
    side(-.31,1.31,5.675,.138,1.187,'white:check',.055)
    part('drum',(-.32,0,2.752))
    # Stepped rear cone, belly and nose, pitched onto its two roller saddles.
    def hub(x):return Vector((x,0,2.752-(x+.32)*.107))
    profile=[(-3.003,.546),(-2.893,.555),(-1.404,1.124),(-.871,1.168),(.984,1.115),(1.789,.893),(2.184,.537),(2.276,.352)]
    for (a,r),(b,R) in zip(profile,profile[1:]):rod(hub(a),hub(b),r,'ivory',32,R)
    for x,r,c,h in [(-2.881,.582,'coal',.081),(-1.411,1.159,'jade',.146),(-1.216,1.166,'sky',.091),(.915,1.173,'jade',.183),(1.115,1.111,'sky',.097),(1.751,.956,'base',.151)]:
        rod(hub(x-h/2),hub(x+h/2),r,c,28)
    u=Vector((.107,0,1)).normalized();v=Vector((0,1,0))
    for j in range(3):
        # Broad helical colour bands also reveal actual drum rotation from the side.
        def spiral(x,off):
            a=(x+1.39)*1.262+off+2*pi*j/3
            r=1.18-max(0,x+.871)*.026
            return tuple(hub(x)+r*(v*cos(a)+u*sin(a)))
        for k in range(28):
            a=-1.141+1.956*k/28;b=a+1.956/28
            for e in range(2):
                l=e*.216;h=l+.216
                shape([spiral(a,l),spiral(a,h),spiral(b,h),spiral(b,l)],[(0,1,2,3)],'sky')
    part()
    box(-3.421,0,3.317,.521,1.012,.229,'base',.028)
    box(-3.644,0,3.575,.887,1.376,.323,'jade',.062)
    box(-3.644,0,3.748,.932,1.422,.068,'rim',.017)
    box(-3.644,0,3.786,.759,1.205,.026,'coal')
    box(-3.469,0,2.811,.418,.468,.876,'jade',.043)
    for s in [-1,1]:
        rail((-4.047,s*.788,1.325),(-3.455,s*.686,3.487),.05,'rim')
        rail((-3.03,s*.875,1.371),(-3.28,s*.692,3.45),.048,'base')
    for y in [.716,1.079]:rail((-4.134,y,.817),(-3.891,y,3.967),.038)
    for j in range(10):
        z=1.016+j*.294;x=-4.134+(z-.817)*.077
        rail((x,.716,z),(x,1.079,z),.027)
    box(-3.393,0,1.532,1.376,2.195,.36,'jade',.032)
    label(-3.365,1.109,1.559,1.299,.255,'MIX')
    part('gutter',(-2.675,0,1.958))
    box(-3.07,0,1.93,.809,.422,.076,'rim',.014)
    side(-3.07,2.012,.806,.149,.208,'jade',.038)
    part('fold',(-3.461,0,1.956))
    box(-3.823,0,1.932,.728,.393,.059,'rim',.011)
    side(-3.823,1.987,.725,.108,.182,'sky',.028)
    cyl(-3.463,0,1.966,.074,.519,'y','gold')
    part()

builders=dict(flatbed=flatbed,tender=tender,broom=broom,reach=reach,telehandler=telehandler,mixer=mixer)
def evaluated(t):
    for (name,paint,bev,smooth),(coords,indices) in pieces.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(coords,[],indices);mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.scene.collection.objects.link(ob)
        ob['link']=name;ob['finish']=paint
        if bev:
            mod=ob.modifiers.new('Chamfer','BEVEL');mod.width=bev;mod.segments=1
        if smooth:
            for f in mesh.polygons:f.use_smooth=len(f.vertices)==4
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    vertices=[];polygons=[];faces=[]
    for ob in bpy.context.scene.objects:
        mesh=ob.evaluated_get(deps).data
        offset=len(vertices)
        for v in mesh.vertices:
            p=v.co.copy()
            # The original reach layers have a 40 mm vertical break.
            if t=='reach' and .45<p.z<.49:p.z=.449 if p.z<.47 else .491
            vertices.append(p)
        for poly in mesh.polygons:
            if poly.area<1e-10:continue
            ids=tuple(j+offset for j in poly.vertices)
            polygons.append(ids)
            faces.append((ob['link'],ob['finish'],[vertices[i] for i in ids],poly.normal.copy(),
                          [mesh.vertices[i].normal.copy() if poly.use_smooth else poly.normal.copy() for i in poly.vertices]))
    return faces,BVHTree.FromPolygons(vertices,polygons)

GLYPHS=dict(A=[14,17,17,31,17,17,17],B=[30,17,17,30,17,17,30],C=[15,16,16,16,16,16,15],
 D=[30,17,17,17,17,17,30],E=[31,16,16,30,16,16,31],F=[31,16,16,30,16,16,16],G=[15,16,16,23,17,17,15],
 I=[31,4,4,4,4,4,31],L=[16,16,16,16,16,16,31],M=[17,27,21,21,17,17,17],N=[17,25,25,21,19,19,17],
 O=[14,17,17,17,17,17,14],P=[30,17,17,30,16,16,16],R=[30,17,17,30,20,18,17],T=[31,4,4,4,4,4,4],
 U=[17,17,17,17,17,17,14],W=[17,17,17,21,21,21,10],X=[17,17,10,4,10,17,17],Y=[17,17,10,4,4,4,4])

def lettering(rgb,word,n,S,T):
    mask=np.array([[int(c) for l in word for c in format(GLYPHS[l][row],'05b')+'0'] for row in range(6,-1,-1)])
    i=np.floor((1-S if n.y>0 else S)*(mask.shape[1]+4)).astype(int)-2
    j=np.floor(T*9).astype(int)-1
    ink=(i>=0)&(i<mask.shape[1])&(j>=0)&(j<7)&(mask[j.clip(0,6),i.clip(0,mask.shape[1]-1)]>0)
    rgb[:]=[24,42,52];rgb[ink]=[253,250,223]
def finish(faces,tree,size,samples):
    atlas=np.full((size,size,3),255,np.uint8)
    charts=[]
    for i,(_,paint,vs,n,_) in enumerate(faces):
        a=max(range(3),key=lambda k:abs(n[k]))
        if abs(n[a])<.999 or len(vs)<4:continue
        u,v=[k for k in range(3) if k!=a]
        lo=[min(p[k] for p in vs) for k in [u,v]]
        w,h=[max(p[k] for p in vs)-l for k,l in zip([u,v],lo)]
        if w*h<.055 or min(w,h)<.062:continue
        charts.append((i,a,u,v,lo,w,h,paint.partition(':')[2]))
    charts.sort(key=lambda a:-a[6])
    density=size/12
    while True:
        x=y=5;row=0;layout={}
        for i,a,u,v,lo,w,h,style in charts:
            W,H=max(4,round(w*density)),max(4,round(h*density))
            if style.startswith('text'):W=max(W,len(style[4:])*8+4);H=max(12,H)
            if W+9>=size:break
            if x+W+4>=size:x=4;y+=row+4;row=0
            layout[i]=(a,u,v,lo,w,h,x,y,W,H,style)
            x+=W+4;row=max(row,H)
        if len(layout)==len(charts) and y+row+3<size:break
        density*=.94
        if density<1:raise ValueError('Atlas full')
    for i,(a,u,v,lo,w,h,x,y,W,H,style) in layout.items():
        name,paint,vs,n,_=faces[i]
        S,T=np.meshgrid((np.arange(W)+.5)/W,(np.arange(H)+.5)/H)
        X,Y=lo[0]+S*w,lo[1]+T*h
        # Bake near-field occlusion from the full bevelled Blender mesh. Interpolate
        # the low-frequency field, then draw the high-frequency panel passes at 1:1.
        rays=[]
        for k in range(samples):
            q=(k+.5)/samples;ang=k*2.399963
            d=Vector();d[a]=math.copysign(math.sqrt(1-q),n[a])
            d[u]=math.sqrt(q)*cos(ang);d[v]=math.sqrt(q)*sin(ang);rays.append(d)
        start=vs[0].copy()+.003*n
        cols=np.unique(np.r_[0:W:3,W-1]);rows=np.unique(np.r_[0:H:3,H-1])
        visibility=np.zeros((len(rows),W))
        for r,j in enumerate(rows):
            start[v]=Y[j,0];values=[]
            for k in cols:
                start[u]=X[0,k]
                values.append(sum(1-(tree.ray_cast(start,d,.52)[3] or .52)/.52 for d in rays))
            visibility[r]=np.interp(np.arange(W),cols,values)
        ao=1-.56*np.stack([np.interp(np.arange(H),rows,c) for c in visibility.T],axis=1)/samples
        rgb=np.ones((H,W,3))*255
        if style=='glass':
            ao*=.55+.68*T+.35*((S-.32*T)%1<.12)+.23*((S-.32*T)%1<.17)
        if style=='roll':
            phase=np.arange(H)[:,None]%max(3,round(.053*density))
            ao*=np.where(phase==0,.56,np.where(phase==1,1.08,.88))
        if style=='grille':ao*=np.where((np.arange(H)[:,None]%3)==0,.4,1.32)
        if style=='timber':ao*=np.where((np.arange(W)[None,:]%max(3,round(.169*density)))==0,.69,.98+.02*np.sin(135*X+3*np.sin(Y)))
        if style=='tread':ao*=np.where(((X*19+Y*17)%1)<.4,.68,1)
        if style=='warn':rgb[:]=np.where(((np.floor((Y+abs(X))/.237).astype(int)%2)==0)[...,None],[240,54,17],[250,246,149])
        if style=='check':
            cell=max(h/2,.072)
            rgb[:]=np.where(((np.floor(X/cell)+np.floor((Y-lo[1])/cell))%2==0)[...,None],[19,33,38],[255,252,236])
        if style.startswith('text') and a==1:
            lettering(rgb,style[4:],n,S,T);ao[:]=1
        # Dark reveal and inner highlight. No geometry for narrow paint seams.
        border=np.minimum(np.minimum(S,1-S)*W,np.minimum(T,1-T)*H)
        ao*=np.where(border<1,.68,np.where(border<2,1.035,1))
        texels=np.clip(np.round(rgb*ao[:,:,None]/3)*3,0,255).astype(np.uint8)
        atlas[y-2:y+H+2,x-2:x+W+2]=np.pad(texels,((2,2),(2,2),(0,0)),mode='edge')
    def chunk(tag,data):return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',size,size,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\0'+row.tobytes() for row in atlas),9))+chunk(b'IEND',b'')
    return png,layout

def xyz(p):return [p[0],p[2],-p[1]]
def export(t,faces,png,layout,size):
    nodes={}
    for i,(name,paint,vs,n,ns) in enumerate(faces):
        buf,idx,seen=nodes.setdefault(name,([],[],{}))
        ring=[];pivot=Vector(origins[name])
        tint=tuple(round(255*(c/255)**2.2) for c in bytes.fromhex(pal[paint.partition(':')[0]]))
        for pt,norm in zip(vs,ns):
            uv=(.5/size,.5/size)
            if i in layout:
                a,u,v,lo,w,h,x,y,W,H,style=layout[i]
                uv=((x+.5+(pt[u]-lo[0])/w*(W-1))/size,(y+.5+(pt[v]-lo[1])/h*(H-1))/size)
            point=(*xyz(pt-pivot),*xyz(norm),*uv,*tint)
            if point not in seen:seen[point]=len(buf);buf.append(point)
            ring.append(seen[point])
        for j in range(1,len(ring)-1):idx.extend([ring[0],ring[j],ring[j+1]])
    data=bytearray()
    gl=dict(asset=dict(version='2.0',generator='The Works / plant shop'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],bufferViews=[],accessors=[],
            materials=[dict(name='Fleet finish',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=.11,roughnessFactor=.43))],textures=[dict(source=0)])
    def view(b):
        k=len(gl['bufferViews']);gl['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(b)))
        data.extend(b);data.extend(b'\0'*(-len(data)%4));return k
    gl['images']=[dict(bufferView=view(png),mimeType='image/png',name='Panel and livery')]
    def acc(arr,ty,ct,**kw):
        k=len(gl['accessors']);gl['accessors'].append(dict(bufferView=view(arr.tobytes()),count=len(arr),type=ty,componentType=ct,**kw));return k
    for name,(buf,idx,_) in nodes.items():
        b=np.array(buf,dtype='<f4')
        assert len(buf)<65536 and np.isfinite(b).all()
        attr=dict(POSITION=acc(b[:,:3],'VEC3',5126,min=b[:,:3].min(axis=0).tolist(),max=b[:,:3].max(axis=0).tolist()),
            NORMAL=acc(b[:,3:6],'VEC3',5126),TEXCOORD_0=acc(np.rint(b[:,6:8]*65535).astype('<u2'),'VEC2',5123,normalized=True),
            COLOR_0=acc(np.column_stack((b[:,8:],np.full(len(b),255))).astype('u1'),'VEC4',5121,normalized=True))
        gl['scenes'][0]['nodes'].append(len(gl['nodes']))
        gl['nodes'].append(dict(name=name,mesh=len(gl['meshes']),translation=xyz(origins[name])))
        gl['meshes'].append(dict(name=name,primitives=[dict(attributes=attr,indices=acc(np.array(idx,dtype='<u2'),'SCALAR',5123),material=0)]))
    gl['buffers']=[dict(byteLength=len(data))]
    meta=json.dumps(gl,separators=(',',':')).encode();meta+=b' '*(-len(meta)%4)
    blob=struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')+meta+struct.pack('<I4s',len(data),b'BIN\0')+data
    name=t+('-lod1' if low else '')+'.glb'
    (args.out/name).write_bytes(blob)
    print(name,len(blob),'bytes',len(nodes),'links',len(layout),'charts',len(png),'texture bytes',flush=True)
    return len(blob)

for t,builder in builders.items():
    if args.only and t not in args.only.split(','):continue
    total=0
    for low in [False,True]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        pieces={};origins={};part();builder()
        faces,tree=evaluated(t)
        size=args.size//2 if low else args.size
        png,charts=finish(faces,tree,size,max(3,args.samples//2) if low else args.samples)
        total+=export(t,faces,png,charts,size)
    print(t,'combined',total,flush=True)
