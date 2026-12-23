"""Chester Sound: Arthur, Esme, Aly and Ethel, one skinned and painted mesh each.
Blender 5.3 or bpy 5.3.1:  blender -b --factory-startup -P build.py -- [out folder] [names...]
Metres, x left, y up, z forward. Every joint rests unrotated, so family/actor.ts can turn them directly."""
import bpy,json,math,os,struct,sys,time
import numpy as np
from math import pi,sin,cos
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
OUT=args[0] if args else os.path.dirname(os.path.abspath(__file__))
ONLY=[a.lower() for a in args[1:]]
SIZE=int(os.environ.get("CAST_SIZE","1024"));SAMPLES=int(os.environ.get("CAST_AO","96"))
os.makedirs(OUT,exist_ok=True)
F=np.float32
def V3(*v):return np.array(v,F)
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def lin(h):return np.array([(int(h[i:i+2],16)/255)**2.2 for i in (0,2,4)],F)
_t=np.random.default_rng(519).random((4,32,32,32)).astype(F)
def noise(P,s,seed=0):
 q=P*s;i=np.floor(q).astype(np.int64);f=q-i;f=f*f*(3-2*f);i&=31;j=(i+1)&31;R=_t[seed]
 x,y,z=f[:,0],f[:,1],f[:,2]
 def L(a,b,t):return a+(b-a)*t
 return L(L(L(R[i[:,0],i[:,1],i[:,2]],R[j[:,0],i[:,1],i[:,2]],x),L(R[i[:,0],j[:,1],i[:,2]],R[j[:,0],j[:,1],i[:,2]],x),y),
  L(L(R[i[:,0],i[:,1],j[:,2]],R[j[:,0],i[:,1],j[:,2]],x),L(R[i[:,0],j[:,1],j[:,2]],R[j[:,0],j[:,1],j[:,2]],x),y),z)

# ---- soft solids: signed distance functions that carry their own bounds
def box(f,lo,hi):f.lo,f.hi=V3(*lo),V3(*hi);return f
def ell(c,r,tilt=0,roll=0):
 c,r=V3(*c),V3(*r);a,b,e,g=cos(tilt),sin(tilt),cos(roll),sin(roll)
 def f(P):
  q=P-c
  if tilt:q=np.stack([q[:,0],q[:,1]*a+q[:,2]*b,q[:,2]*a-q[:,1]*b],1)
  if roll:q=np.stack([q[:,0]*e+q[:,1]*g,q[:,1]*e-q[:,0]*g,q[:,2]],1)
  k=np.linalg.norm(q/r,axis=1);return k*(k-1)/np.maximum(np.linalg.norm(q/(r*r),axis=1),1e-6)
 m=r if not tilt and not roll else V3(1,1,1)*r.max()
 return box(f,c-m,c+m)
def cap(a,b,ra,rb=None,s=(1,1,1)):
 rb=ra if rb is None else rb;a,b,s=V3(*a),V3(*b),V3(*s);d=(b-a)/s;n=max(float(d@d),1e-9);m=max(ra,rb)*s
 def f(P):
  p=(P-a)/s;h=np.clip(p@d/n,0,1);return (np.linalg.norm(p-h[:,None]*d,axis=1)-(ra+(rb-ra)*h))*s.min()
 return box(f,np.minimum(a,b)-m,np.maximum(a,b)+m)
def join(k,*fs):
 def f(P):
  d=fs[0](P)
  for g in fs[1:]:
   e=g(P)
   if k:h=np.clip(.5+.5*(e-d)/k,0,1);d=e+(d-e)*h-k*h*(1-h)
   else:d=np.minimum(d,e)
  return d
 return box(f,np.min([g.lo for g in fs],0)-k*.3,np.max([g.hi for g in fs],0)+k*.3)
def cut(k,a,b):
 def f(P):x,y=a(P),b(P);h=np.clip(.5-.5*(x+y)/k,0,1);return x+(-y-x)*h+k*h*(1-h)
 return box(f,a.lo,a.hi)
def both(k,a,g):
 def f(P):x,y=a(P),g(P);h=np.clip(.5-.5*(y-x)/k,0,1);return y+(x-y)*h+k*h*(1-h)
 return box(f,a.lo,a.hi)
def ripple(a,g,pad=.006):return box(lambda P:a(P)+g(P),a.lo-pad,a.hi+pad)
def moved(a,o):o=V3(*o);return box(lambda P:a(P-o),a.lo+o,a.hi+o)
def grow(a,s):return box(lambda P:a(P/s)*s,a.lo*s if s>0 else a.hi*s,a.hi*s)

def nets(f,h):
 """Surface nets, then three Newton steps onto the true surface."""
 lo,hi=f.lo-2.5*h,f.hi+2.5*h;n=np.ceil((hi-lo)/h).astype(int)+1
 ax=[lo[i]+h*np.arange(n[i],dtype=F) for i in range(3)]
 G=np.stack(np.meshgrid(*ax,indexing="ij"),-1).reshape(-1,3).astype(F)
 # look coarsely first, then only near the skin
 c4=[a[::4] for a in ax];C4=np.stack(np.meshgrid(*c4,indexing="ij"),-1).reshape(-1,3).astype(F);D=f(C4).reshape([len(a) for a in c4])
 for a in range(3):D=np.repeat(D,4,a)
 D=D[:n[0],:n[1],:n[2]].copy().ravel();near=np.flatnonzero(np.abs(D)<9*h)
 for i in range(0,len(near),400000):D[near[i:i+400000]]=f(G[near[i:i+400000]])
 D=D.reshape(n);S=D<0
 c=np.zeros(np.array(n)-1,int)
 for i in (0,1):
  for j in (0,1):
   for k in (0,1):c+=S[i:n[0]-1+i,j:n[1]-1+j,k:n[2]-1+k]
 I=np.argwhere((c>0)&(c<8));idx=-np.ones(c.shape,int);idx[tuple(I.T)]=np.arange(len(I))
 P=np.zeros((len(I),3));W=np.zeros(len(I))
 for a in range(3):
  b,e=[x for x in range(3) if x!=a]
  for i in (0,1):
   for j in (0,1):
    o=np.zeros(3,int);o[b]=i;o[e]=j;q=o.copy();q[a]=1
    u=D[tuple((I+o).T)];v=D[tuple((I+q).T)];m=(u<0)!=(v<0);t=np.where(m,u/np.where(u==v,1,u-v),0)
    p=(I+o).astype(float);p[:,a]+=t;P+=p*m[:,None];W+=m
 P=lo+h*(P/W[:,None]);Q=[]
 for a in range(3):
  b,e=(a+1)%3,(a+2)%3;s=[slice(None)]*3;t=[slice(None)]*3;s[a]=slice(0,-1);t[a]=slice(1,None)
  A0,A1=S[tuple(s)],S[tuple(t)];E=np.argwhere(A0!=A1);E=E[(E[:,b]>0)&(E[:,e]>0)&(E[:,b]<n[b]-1)&(E[:,e]<n[e]-1)]
  db=np.zeros(3,int);db[b]=1;de=np.zeros(3,int);de[e]=1
  q=np.stack([idx[tuple((E-x).T)] for x in (db+de,de,0*db,db)],1);flip=~A0[tuple(E.T)];q[flip]=q[flip][:,::-1];Q.append(q)
 return snap(f,P.astype(F),h),np.concatenate(Q)
def grad(f,P,e=.0009):
 g=np.stack([f(P+V3(*(e*np.eye(3)[i])))-f(P-V3(*(e*np.eye(3)[i]))) for i in range(3)],1)/(2*e);return g
def snap(f,P,h):
 for _ in range(3):
  g=grad(f,P);d=f(P);s=(d/np.maximum((g*g).sum(1),.2))[:,None]*g;l=np.linalg.norm(s,axis=1,keepdims=True);P=(P-s*np.minimum(1,.6*h/np.maximum(l,1e-9))).astype(F)
 return P
def thin(V,Q,target):
 me=bpy.data.meshes.new("t");me.from_pydata(V.tolist(),[],Q.tolist());ob=bpy.data.objects.new("t",me);bpy.context.scene.collection.objects.link(ob)
 m=ob.modifiers.new("d","DECIMATE");m.ratio=min(1,target/(2*len(Q)));m.use_collapse_triangulate=True
 e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();e.calc_loop_triangles()
 v=np.empty(len(e.vertices)*3,F);e.vertices.foreach_get("co",v);t=np.empty(len(e.loop_triangles)*3,np.int32);e.loop_triangles.foreach_get("vertices",t)
 bpy.data.objects.remove(ob);return v.reshape(-1,3),t.reshape(-1,3)

# ---- parts
class Kit:
 def __init__(s,name):s.name=name;s.parts=[]
 def blob(s,k,f,h,tris,paint,bones,**o):
  V,Q=nets(f,h);v,t=thin(V,Q,tris);v=snap(f,v,h);g=grad(f,v);N=g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6)
  s.parts.append(dict(k=k,V=v,N=N,T=t,uv=None,paint=paint,bones=bones,**o))
 def sheet(s,k,G,paint,bones,closed=True,flip=False,**o):
  """A grid of points [rows][columns], wrapped round when closed."""
  G=np.asarray(G,F)
  if closed:G=np.concatenate([G,G[:,:1]],1)
  r,c=G.shape[:2];V=G.reshape(-1,3);i=np.arange(r*c).reshape(r,c)
  a,b,d,e=i[:-1,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel(),i[1:,:-1].ravel()
  T=np.concatenate([np.stack([a,b,d],1),np.stack([a,d,e],1)])
  if flip:T=T[:,::-1]
  A=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);T=T[np.linalg.norm(A,axis=1)>1e-10]
  u=np.linalg.norm(np.diff(G,axis=1),axis=2).mean(0);v=np.linalg.norm(np.diff(G,axis=0),axis=2).mean(1)
  U=np.stack(np.meshgrid(np.r_[0,np.cumsum(u)],np.r_[0,np.cumsum(v)]),-1).reshape(-1,2)
  s.parts.append(dict(k=k,V=V,N=welded(V,T),T=T,uv=U,paint=paint,bones=bones,**o))
def welded(V,T):
 _,w=np.unique(np.round(V*20000).astype(np.int64),axis=0,return_inverse=True);w=w.ravel();A=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
 N=np.zeros((w.max()+1,3))
 for i in range(3):np.add.at(N,w[T[:,i]],A)
 N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12);return N[w].astype(F)
def curve(rows):
 """Smooth interpolation of any number of columns against the first."""
 R=np.array(rows,float);x,Y=R[:,0],R[:,1:]
 if x[0]>x[-1]:x,Y=x[::-1],Y[::-1]
 m=np.gradient(Y,x,axis=0)
 def f(q):
  q=np.clip(np.asarray(q,float),x[0],x[-1]);i=np.clip(np.searchsorted(x,q)-1,0,len(x)-2);h=x[i+1]-x[i];t=((q-x[i])/h)[...,None];h=h[...,None]
  return (2*t**3-3*t*t+1)*Y[i]+(t**3-2*t*t+t)*h*m[i]+(3*t*t-2*t**3)*Y[i+1]+(t**3-t*t)*h*m[i+1]
 return f
def pipe(points,r,n=7,squash=1):
 P=np.array(points,float);d=np.gradient(P,axis=0);d/=np.linalg.norm(d,axis=1,keepdims=True);out=[];u=None
 for p,a,q in zip(P,d,np.broadcast_to(r,len(P))):
  if u is None:u=np.cross(a,[0,0,1] if abs(a[2])<.9 else [1,0,0])
  u=u-a*(u@a);u/=np.linalg.norm(u);b=np.cross(a,u);out.append([p+q*(cos(t)*u+sin(t)*squash*b) for t in np.arange(n)*2*pi/n])
 return np.array([[P[0]]*n]+out+[[P[-1]]*n])
def dome(c,n,r,h,k=10):
 """A little button facing n."""
 n=np.array(n,float);n/=np.linalg.norm(n);u=np.cross([0,1,0],n);u/=np.linalg.norm(u);w=np.cross(n,u);c=np.array(c,float)
 return np.array([[c+n*z*h+r*q*(cos(t)*u+sin(t)*w) for t in np.arange(k)*2*pi/k] for q,z in [(1,-.6),(1,.35),(.8,.85),(.45,1),(0,1.02)]])

# ---- paint: each returns linear colour, roughness, metal
def flat(c,rough=.8,metal=0,mott=.10):
 c=lin(c)
 def f(P,N,T):return c*(1+mott*(noise(P,46)-.5)+mott*.8*(noise(P,170,1)-.5))[:,None],rough,metal
 return f
def knit(c,ribs,axis=0,depth=.30,stripes=None,pale=None,rough=.92):
 c=lin(c)
 def f(P,N,T):
  a=T[:,axis]*ribs*2*pi;b=T[:,1-axis];w=.5+.5*np.cos(a);z=.5+.5*np.sin(b*2*pi*ribs*.55+np.sign(np.sin(a))*1.2)
  C=np.repeat(c[None],len(P),0)
  if stripes:
   for lo,hi in stripes:C=np.where(((b>lo)&(b<hi))[:,None],lin(pale)[None],C)
  return C*(1-depth+depth*1.25*w**.7-.07*z+.07*(noise(P,150)-.5))[:,None],rough,0
 return f
PEOPLE=[
 dict(name="Arthur",skin="bd7f5f",hair="b9b3a6",coat="17595f",trim="dd683c",pants="28384f",H=1.03,hip=.850,thigh=.374,shin=.380,neck=.590,sh=.455,sx=.206,up=.282,lo=.236,
  body=[(-.135,.012,.212,.172),(-.06,.016,.208,.172),(.06,.024,.211,.178),(.17,.022,.209,.170),(.30,.008,.212,.150),(.40,0,.206,.132),(.465,-.004,.172,.112),(.515,-.004,.112,.090),(.56,-.004,.078,.074)],
  arm=[.084,.078,.068,.066,.055],leg=[.100,.096,.081,.081,.070],w=.104,shaft=.079,tall=.275,foot=.305,fw=.112,hand=1.24),
 dict(name="Esme",skin="c98a68",hair="43212f",coat="9b3650",trim="f4ad59",pants="293a50",H=.985,hip=.824,thigh=.368,shin=.370,neck=.520,sh=.413,sx=.160,up=.258,lo=.218,
  body=[(-.150,.004,.190,.150),(-.07,.004,.176,.142),(.03,.004,.150,.122),(.125,.004,.133,.108),(.23,.006,.150,.120),(.33,.002,.160,.116),(.415,-.004,.136,.094),(.465,-.004,.088,.074),(.50,-.004,.064,.062)],
  arm=[.066,.060,.052,.051,.043],leg=[.086,.078,.062,.061,.053],w=.084,shaft=.064,tall=.315,foot=.262,fw=.092,hand=1.08),
 dict(name="Aly",skin="a5674a",hair="2c1a23",coat="e5a233",trim="197c80",pants="355a70",H=.965,hip=.672,thigh=.296,shin=.294,neck=.440,sh=.348,sx=.140,up=.212,lo=.184,
  body=[(-.165,.004,.208,.176),(-.07,.004,.190,.160),(.05,.004,.168,.140),(.16,.004,.152,.126),(.265,.002,.142,.114),(.345,-.004,.120,.092),(.39,-.004,.086,.074),(.42,-.004,.062,.060)],
  arm=[.064,.060,.054,.055,.050],leg=[.075,.069,.058,.058,.050],w=.076,shaft=.062,tall=.225,foot=.236,fw=.090,hand=1.0),
 dict(name="Ethel",skin="dd9b78",hair="7a3a2b",coat="2f68a6",trim="d44a45",pants="2b3b5c",H=.975,hip=.588,thigh=.256,shin=.254,neck=.425,sh=.335,sx=.142,up=.200,lo=.170,
  body=[(-.110,.006,.186,.162),(-.03,.008,.186,.164),(.08,.012,.178,.158),(.18,.010,.164,.142),(.26,.004,.150,.122),(.335,-.004,.124,.096),(.375,-.004,.086,.074),(.405,-.004,.062,.060)],
  arm=[.067,.064,.058,.058,.050],leg=[.076,.071,.060,.060,.053],w=.075,shaft=.062,tall=.195,foot=.214,fw=.092,hand=.97)]

def make(i,p):
 K=Kit(p["name"]);H=p["H"];hip=p["hip"];ank=hip-p["thigh"]-p["shin"];w=p["w"];sx=p["sx"];ny=hip+p["neck"];sy=hip+p["sh"];el=sy-p["up"];wr=el-p["lo"];fl=p["foot"]
 names=["Root","Hips","Torso","Chest","Head","EyeL","EyeR","Brows","Smile","Tail","Hair"]+[a+s for s in "LR" for a in ("Arm","Fore","Hand","Grip","Point","Leg","Shin","Foot","Toe")]
 chest=hip+p["neck"]*.36;hs=p["hand"]
 up=dict(Hips="Root",Torso="Hips",Chest="Torso",Head="Chest",EyeL="Head",EyeR="Head",Brows="Head",Smile="Head",Tail="Chest",Hair="Head")
 J=dict(Root=(0,0,0),Hips=(0,hip,0),Torso=(0,hip,0),Chest=(0,chest,0),Head=(0,ny,0))
 for s,n in ((1,"L"),(-1,"R")):
  up.update({"Arm"+n:"Chest","Fore"+n:"Arm"+n,"Hand"+n:"Fore"+n,"Grip"+n:"Hand"+n,"Point"+n:"Hand"+n,"Leg"+n:"Hips","Shin"+n:"Leg"+n,"Foot"+n:"Shin"+n,"Toe"+n:"Foot"+n})
  J.update({"Arm"+n:(s*sx,sy,0),"Fore"+n:(s*sx,el,0),"Hand"+n:(s*sx,wr,0),"Grip"+n:(s*sx,wr-.086*hs,0),"Point"+n:(s*sx,wr-.086*hs,.031*hs),
   "Leg"+n:(s*w,hip,0),"Shin"+n:(s*w,hip-p["thigh"],0),"Foot"+n:(s*w,ank,0),"Toe"+n:(s*w,.022,.40*fl)})
 B={n:j for j,n in enumerate(names)}
 one=lambda n:lambda P:[(n,np.ones(len(P)))]
 def two(a,b,t):return [(a,1-t),(b,t)]
 # head space to world
 def hd(f):return moved(grow(f,H),(0,ny,0))
 def hp(x,y,z):return (x*H,ny+y*H,z*H)
 def loc(P):return (P-V3(0,ny,0))/H

 # ---- coat
 prof=curve(p["body"]);bot,top=p["body"][0][0],p["body"][-1][0]
 def coat(th,y,k=1.,out=0.):
  q=prof(y);cz,rx,rz=q[...,0],q[...,1],q[...,2];e=2.35;c,s=np.cos(th),np.sin(th)
  r=(np.abs(c/rx)**e+np.abs(s/rz)**e)**(-1/e)
  front=np.exp(-((th-pi/2)/.10)**2)*(y<p["sh"]-.02);r=r+.0035*front
  a=np.abs(c)
  # soft drape: two slanting pulls at the waist and a gather over the hem
  wst=p["body"][3][0]
  r=r+.0045*np.sin(5*th+38*(y-wst))*np.exp(-((y-wst)/.075)**2)*a+.0035*np.sin(9*th+1.3*i)*smooth(bot+.13,bot,y)
  r=r*k+out;return np.stack([r*c,hip+y,cz+r*s],-1)
 n=40;th=np.arange(n)*2*pi/n
 ys=[(bot+.05,.86),(bot+.012,.93),(bot,.965),(bot+.004,.995)]+[(y,1) for y in np.linspace(bot+.018,top,27)]
 trim,coatC,pale=lin(p["trim"]),lin(p["coat"]),lin("ffebbe")
 def coatpaint(P,N,T):
  x,y,z=P[:,0],P[:,1]-hip,P[:,2];C=np.repeat(coatC[None],len(P),0)
  weave=noise(P,60)*.5+noise(P,210,1)*.5
  if i==2:C=C*(1+.05*(noise(P,22)-.5))[:,None];r=.42
  else:C=C*(1+.20*(weave-.5)+.035*np.sin((x+y+z)*900))[:,None];r=.93
  f=z>0
  def line(d,wd,k):
   nonlocal C
   C=C*(1-k*np.exp(-(d/wd)**2))[:,None]
  line(np.where(f,np.abs(np.abs(x-(.030 if i==0 else .012))-.024),9),.0032,.42)
  line(np.where(~f,np.abs(x),9),.003,.28)                                   # back seam
  line(np.abs(y-bot-.030),.0028,.30)                                        # hem stitch
  if i!=0:line(np.where(np.abs(y-p["body"][-4][0])<.05,np.abs(y-p["body"][-4][0]-.006),9),.003,.30)                 # yoke
  # patch pockets, sketched as a seam with a soft shade under the flap
  px,py,pw,ph=[(.112,-.005,.056,.062),(.100,-.055,.042,.050),(.098,-.045,.048,.052),(.100,.012,.044,.048)][i]
  q=np.maximum(np.abs(np.abs(x)-px)-pw+.012,0);v=np.maximum(np.abs(y-py)-ph+.012,0);d=np.hypot(q,v)-.012+np.minimum(np.maximum(np.abs(np.abs(x)-px)-pw+.012,np.abs(y-py)-ph+.012),0)
  line(np.where(f,np.abs(d),9),.0032,.42);C=C*(1-.20*np.where(f&(d<0),smooth(ph-.045,ph,y-py),0))[:,None]
  # the family's four-point compass on the back
  X,Y=np.abs(x),np.abs(y-p["sh"]*.72);k=[1.12,.95,.88,.86][i]*.074
  star=(z<0)&((np.sqrt(X/k)+np.sqrt(Y/k)<1)|((X+Y)<k*.30));M=np.zeros(len(P));R=np.full(len(P),r)
  halo=(z<0)&~star&(np.hypot(X,Y)<k*1.12)&(np.hypot(X,Y)>k*1.02)
  C[star]=lin("e9ac52")*(1.05-.35*((x*(y-p["sh"]*.72))[star,None]>0));M[star]=.35;R[star]=.42;C[halo]=lin("e9ac52")*.8
  return C,R,M
 def coatbones(P):
  y=P[:,1]-hip;c=smooth(.02,p["neck"]*.62,y);l=.80*smooth(.07,bot+.03,y)*smooth(.0,.055,np.abs(P[:,0]))
  h=smooth(.05,-.03,y)*(1-l);t=(1-c)*(1-smooth(.05,-.03,y));L=np.where(P[:,0]>0,l,0);c=c*(1-smooth(.05,-.03,y))
  return [("Chest",c),("Torso",t),("Hips",h),("LegL",L),("LegR",l-L)]
 K.sheet("coat",[coat(th,np.full(n,y),k) for y,k in ys],coatpaint,coatbones,flip=True,den=1.0)
 # pocket flaps in the trim colour
 px,py,pw,ph=[(.112,-.005,.056,.062),(.100,-.055,.042,.050),(.098,-.045,.048,.052),(.100,.012,.044,.048)][i]
 def onfront(x,y,out):
  t=np.full(np.shape(x),pi/2);x=np.asarray(x,float)
  for _ in range(9):P=coat(t,y);t=t+(P[...,0]-x)/np.maximum(np.hypot(P[...,0],P[...,2]),.05)
  P=coat(t,y);Q=coat(t+.02,y);R=coat(t,y+.01);nn=np.cross(R-P,Q-P);nn/=np.linalg.norm(nn,axis=-1,keepdims=True);nn*=np.sign(nn[...,2:3]);return P+nn*np.asarray(out)[...,None]
 a,b=np.meshgrid(np.linspace(-1,1,9),np.linspace(-1,1,5))
 bulge=.0085*(1-np.abs(a)**6)*(1-np.abs(b)**6)-.001
 K.sheet("flap",onfront(px+a*(pw+.004),py+ph+b*(.013+.006*(1-a*a)*(b<0)),bulge),flat(p["trim"],.9),coatbones,closed=False,mirror=True)
 # fastenings
 brass=flat("eda84d",.36,.16,.05);wood=flat("8a5632",.6)
 if i==0:
  for y in (.36,.255,.15,.045):
   for x in (-.026,.086):
    q=onfront(np.array([x]),np.array([y]),np.array([.002]))[0];q2=onfront(np.array([x]),np.array([y]),np.array([.012]))[0];K.sheet("button",dome(q,q2-q,.0145,.007),brass,coatbones)
  for s in (1,-1):   # peacoat lapels
   u,v=np.meshgrid(np.linspace(0,1,6),np.linspace(0,1,12));wd=.064*(1-v)**.8+.004;yy=.462-.185*v+.012*u*(1-v);xx=.030+s*(.012+.010*(1-v)+wd*u);K.sheet("lapel",onfront(xx,yy,.0035+.0075*np.sin(pi*np.clip(u*.9+.05,0,1))**.35),flat("1b656b",.92,0,.16),coatbones,closed=False,flip=s>0)
 elif i==3:
  for y in (.255,.165,.075):   # duffel toggles on ivory cord
   g=onfront(np.linspace(-.052,.070,13),np.full(13,y),np.full(13,.006));K.sheet("cord",pipe(g,.0042,6),flat("f3e2bd",.9),coatbones)
   g=onfront(np.linspace(-.020,.036,7),np.full(7,y),np.full(7,.013));K.sheet("toggle",pipe(g,[.003,.0085,.0105,.011,.0105,.0085,.003],8),wood,coatbones)
 else:
  for y in ((.335,.245,.060,-.035) if i==1 else (.255,.155,.055,-.045)):
   q=onfront(np.array([.012]),np.array([y]),np.array([.002]))[0];q2=onfront(np.array([.012]),np.array([y]),np.array([.012]))[0];K.sheet("button",dome(q,q2-q,.0125 if i==1 else .0135,.006),brass,coatbones)
 if i==1:   # belt that gives Esme her waist
  t=np.arange(36)*2*pi/36;rows=[(-.021,.0),(-.018,.0085),(.018,.0085),(.021,.0)]
  K.sheet("belt",[coat(t,np.full(36,.135+dy),1,o) for dy,o in rows],flat("5a2434",.55),coatbones,flip=True)
  t=np.linspace(0,2*pi,17)[:-1];g=onfront(.012+.026*np.sign(np.cos(t))*np.abs(np.cos(t))**.4,.135+.023*np.sign(np.sin(t))*np.abs(np.sin(t))**.4,np.full(16,.013));g=np.concatenate([g,g[:1]]);K.sheet("buckle",pipe(g,.0042,6),brass,coatbones)
 # ---- sleeves
 L=p["up"]+p["lo"];r=p["arm"];arm=curve([(.0,r[0],0),(-.10*L,r[0]*.985,0),(-.32*L,r[1],0),(-p["up"]/1.,r[2],0),(-.76*L,r[3],0),(-.97*L,r[4],0)])
 def sleeve(th,y):
  R=arm(np.minimum(y,0))[...,0];c,s=np.cos(th),np.sin(th);e=(y+p["up"])
  k=r[2]/.068
  R=R+k*.0065*np.sin(e*150/k+1.1*c)*np.exp(-(e/(.055*k))**2)*(.35+.65*s)          # crease inside the elbow
  R=R+k*.0040*np.sin((y+L)*170/k+2*th)*np.exp(-((y+.90*L)/(.040*k))**2)+k*.0032*np.sin(3*th+26*y)*np.exp(-((y+.18*L)/.07)**2)
  tp=np.maximum(y,0);R=R*np.sqrt(np.maximum(0,1-(tp/(r[0]*1.02))**2));q=tp/r[0];return np.stack([sx+R*c*1.02-.62*tp-.16*r[0]*smooth(-.9*r[0],r[0]*.4,y),sy+np.where(y>0,y*.62,y),R*s*1.05],-1)
 n=20;th=np.arange(n)*2*pi/n;ys=np.r_[r[0]*1.02*np.sin(np.linspace(pi/2,0,8)[:-1]),np.linspace(-.005,-p["up"]+.07,7),np.linspace(-p["up"]+.05,-p["up"]-.05,9),np.linspace(-p["up"]-.07,-L+.012,8)]
 def sleevepaint(P,N,T):
  C,R,M=(flat(p["coat"],.93 if i!=2 else .42,0,.20 if i!=2 else .06))(P,N,T);x,y,z=P[:,0]-sx,P[:,1]-sy,P[:,2]
  C=C*(1-.42*np.exp(-((y-.42*x-.022+.5*r[0]*0)/.0035)**2)*(x<.5*r[0]))[:,None]*(1-.22*np.exp(-(z/.003)**2)*(x<0))[:,None]
  return C,R,M
 def sleevebones(P):
  y=P[:,1]-el;t=smooth(.050,-.050,y/(r[2]/.062));c=.55*smooth(-.01,r[0],P[:,1]-sy)*smooth(.4*r[0],-r[0]*.6,P[:,0]-sx)*(1-t);return [("Chest",c),("ArmL",(1-t)*(1-c)),("ForeL",t)]
 K.sheet("sleeve",[sleeve(th,np.full(n,y)) for y in ys],sleevepaint,sleevebones,mirror=True,arm=1)
 rc=r[4]+.010;cf=[(.030,.80),(.034,.98),(.026,1.04),(.0,1.05),(-.026,1.03),(-.034,.96),(-.030,.74)]
 K.sheet("cuff",[np.stack([sx+rc*k*np.cos(th),np.full(n,wr+.028+y),rc*k*np.sin(th)*1.03],-1) for y,k in cf],knit(p["trim"],120),one("ForeL"),mirror=True,arm=1)
 # ---- hands that hang open, thumb forward
 fz=[(1.5-j)*.0205 for j in range(4)];ln=[.066,.074,.069,.055];fg=[]
 for j in range(4):
  z=fz[j];l=ln[j];fg.append(join(.004,cap((0,-.082,z),(-.004,-.088-.50*l,z*1.05),.0122,.0116),cap((-.004,-.088-.50*l,z*1.05),(-.019,-.088-.96*l,z*1.06),.0116,.0100)))
 palm=join(.014,ell((.001,-.046,0),(.0195,.049,.0405)),cap((0,.02,0),(0,-.02,0),.0235,.023),cap((-.004,-.020,.028),(-.008,-.048,.058),.0155,.0128),cap((-.008,-.048,.058),(-.014,-.076,.066),.0128,.0105))
 hand=moved(grow(join(.009,palm,join(.0028,*fg)),hs),(sx,wr,0))
 skin=lin(p["skin"]);blush=lin(["c4674c","c9604c","b35a3c","e8785f"][i])
 def handpaint(P,N,T):
  q=(P-V3(sx,wr,0))/hs;C=np.repeat(skin[None],len(P),0);k=np.exp(-((q[:,1]+.088)/.012)**2)*(q[:,0]>0)+smooth(-.13,-.16,q[:,1]);C=C+(blush-C)*(.30*np.clip(k,0,1))[:,None]
  for j in range(3):C=C*(1-.34*np.exp(-((q[:,2]-(fz[j]+fz[j+1])/2*1.05)/.0024)**2)*(q[:,1]<-.082))[:,None]
  return C*(1+.05*(noise(P,40)-.5))[:,None],.62,0
 def handbones(P):
  q=(P-V3(sx,wr,0))/hs;f=smooth(-.078,-.100,q[:,1])*smooth(.0535,.0465,q[:,2]);i1=f*smooth(.0185,.0225,q[:,2]);return [("HandL",(1-f)*smooth(.03,-.01,q[:,1])),("ForeL",(1-f)*(1-smooth(.03,-.01,q[:,1]))),("GripL",f-i1),("PointL",i1)]
 K.blob("hand",hand,.0032 if hs>.95 else .0029,900,handpaint,handbones,mirror=True,arm=1,den=1.1)
 # ---- trousers, tucked and gathered over the boot
 lg=p["leg"];kn=hip-p["thigh"];tk=p["tall"]-.012;leg=curve([(hip+.07,lg[0]*.80),(hip-.02,lg[0]),(hip-.45*p["thigh"],lg[1]),(kn,lg[2]),(kn-.35*p["shin"],lg[3]),(tk+.045,lg[4]*1.12),(tk+.012,lg[4]*1.10),(tk-.02,lg[4]*.92)])
 def trouser(th,y):
  R=leg(y)[...,0];c,s=np.cos(th),np.sin(th);e=y-kn;k=lg[2]/.08
  R=R+k*.0055*np.sin(e*130/k+1.2*c)*np.exp(-(e/(.055*k))**2)*(.4-.6*s)+k*.006*np.sin((y-tk)*150/k+th*2)*np.exp(-((y-tk-.04)/(.034*k))**2)+k*.0035*np.exp(-(e/.05)**2)*(s>0)*s
  q=prof(np.minimum(y-hip,p["neck"]*.5));inside=smooth(hip+bot-.01,hip+bot+.05,y);room=np.where(c>.05,(q[...,1]*.90-.010-w)/np.maximum(c,.05),9);room=np.minimum(room,np.where(np.abs(s)>.05,(q[...,2]*.88-.008)/np.maximum(np.abs(s),.05),9));R=R+(np.minimum(R,np.maximum(room,.02))-R)*inside
  return np.stack([w+R*c,y,R*s*1.03+.004],-1)
 n=20;th=np.arange(n)*2*pi/n;ys=np.r_[np.linspace(hip+.07,kn+.085,9),np.linspace(kn+.065,kn-.065,9),np.linspace(kn-.085,tk-.02,12)]
 denim=lin(p["pants"])
 def denimpaint(P,N,T):
  x,y,z=P[:,0]-w,P[:,1],P[:,2];C=denim*(1+.16*(noise(P,38)-.5)+.07*np.sin((x+y*1.0+z)*780)+.10*np.exp(-((y-kn)/.05)**2)*(z>0)+.05)[:,None]
  C=C*(1-.40*np.exp(-(z/.0028)**2)*(x>0))[:,None];st=np.exp(-((np.abs(z)-.007)/.0016)**2)*(x>0)*(np.sin(y*520)>-.2);return C+(lin("d9a45c")-C)*(.55*st)[:,None],.88,0
 K.sheet("trouser",[trouser(th,np.full(n,y)) for y in ys],denimpaint,lambda P:(lambda t,h:[("Hips",h),("LegL",(1-t)*(1-h)),("ShinL",t)])(smooth(.062,-.062,(P[:,1]-kn)/(lg[2]/.08)),.7*smooth(-.03,.06,P[:,1]-hip)),mirror=True,den=.8)
 # ---- boots
 R=p["fw"]/2;rs=p["shaft"];h0,t0=-.31*fl+R,.69*fl-R
 upper=join(.030,cap((0,p["tall"]-.004,-.004),(0,ank+.01,-.006),rs,rs*.90),cap((0,R*.98+.012,h0),(0,R*.80+.012,t0),R*.98,R*.94),cap((0,ank,.0),(0,R*1.02+.012,.26*fl),R*.88,R*.78))
 upper=ripple(upper,lambda P:-.0030*np.sin((P[:,1]-P[:,2]*.6)*160)*np.exp(-((P[:,1]-ank-.018)/.030)**2)*np.exp(-((P[:,2]-.035)/.05)**2))
 floor=lambda P:.016-P[:,1]
 roof=lambda P:P[:,1]-p["tall"]
 leather=lin(["7b4430","6e3a2b","7d472e","80492f"][i])
 def bootpaint(P,N,T):
  x,y,z=P[:,0]-w,P[:,1],P[:,2];C=leather*(1+.22*(noise(P,30)-.5)+.10*(noise(P,120,1)-.5)+.28*smooth(t0-.01,t0+R,z)*smooth(.01,.09,y)*0+.12*np.maximum(N[:,1],0))[:,None]
  def line(d,wd,k):
   nonlocal C
   C=C*(1-k*np.exp(-(d/wd)**2))[:,None]
  line((z-(t0-.012)-.18*np.abs(x)*0+.9*(np.abs(x)/R)**2*.018),.0032,.45)       # toe cap
  line(np.where(z<0,np.abs(x),9),.003,.35);line(np.where(z<.0,y-(ank+.012),9),.003,.35)
  tongue=(z>.0)&(np.abs(x)<.018)&(y>.06);C[tongue]=C[tongue]*.80;return C,.46,0
 off=V3(w,0,0)
 def sh(f):return box(lambda P:f(P-off),f.lo+off,f.hi+off)
 def bootbones(P):t=smooth(.40*fl-.035,.40*fl+.035,P[:,2])*smooth(.16,.10,P[:,1]);s=smooth(ank-.012,ank+.050,P[:,1])*(1-t);return [("FootL",(1-t)*(1-s)),("ToeL",t),("ShinL",s)]
 K.blob("boot",sh(both(.004,both(.004,upper,floor),roof)),.0052,1100,bootpaint,bootbones,mirror=True,den=.9)
 def solef(P):
  a=np.clip((P[:,2]-h0)/(t0-h0),0,1);d=np.hypot(P[:,0],P[:,2]-(h0+(t0-h0)*a))-(R+.0055+.004*np.sin(a*pi)*0);e=np.abs(P[:,1]-.0135)-.0135
  q=np.stack([d+.005,e+.005],1);return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-.005
 sole=cut(.004,box(solef,(-R-.012,-.002,h0-R-.012),(R+.012,.030,t0+R+.012)),ell((0,-.003,.10*fl),(.3,.0135,.085*fl)))
 K.blob("sole",sh(sole),.0045,330,lambda P,N,T:(lin("2b2f38")*(1+.5*(np.sin(P[:,2]*520)>.3)*(P[:,1]<.020))[:,None],.8,0),lambda P:(lambda t:[("FootL",1-t),("ToeL",t)])(smooth(.40*fl-.035,.40*fl+.035,P[:,2])),mirror=True,den=.6)
 n=18;th=np.arange(n)*2*pi/n;rt=rs+.004
 K.sheet("boot cuff",[np.stack([w+rt*k*np.cos(th),np.full(n,p["tall"]+y),rt*k*np.sin(th)-.004],-1) for y,k in [(.016,.78),(.022,.96),(.016,1.05),(-.004,1.07),(-.022,1.05),(-.026,.98)]],knit(p["trim"],110),one("ShinL"),mirror=True)
 for j in range(4 if i<2 else 3):   # laces
  y=ank+.004+j*.026;zf=[];
  for x in np.linspace(-.021,.021,7):
   z=.16
   for _ in range(40):z-=float(upper(np.array([[x,y,z]],F))[0])*.9
   zf.append((w+x,y+.006*np.sign(x)*((-1)**j)*abs(x)/.021,z+.0015))
  K.sheet("lace",pipe(zf,.0033,5),flat("f0ddb4",.9),bootbones,mirror=True)
 # ---- head
 jaw=[1.05,.95,1.0,1.04][i];chk=[1,.92,1.08,1.18][i];ns=[1.28,.88,.95,.86][i];ch=[1.0,.95,.80,.74][i]
 face=join(.055,ell((0,.186,-.010),(.166,.170,.156)),ell((0,.112,.020),(.136*jaw,.112,.126)))
 face=join(.045,face,ell((0,.030,.078),(.058*ch,.036,.046)))
 face=join(.032,face,*[ell((s*.082,.108,.100),(.050*chk,.043*chk,.040)) for s in (1,-1)])
 face=join(.026,face,cap((0,-.10,-.016),(0,.07,-.012),.060 if i else .070))
 for s in (1,-1):face=cut(.030,face,ell((s*.066,.176,.186),(.030,.030,.030)))
 for s in (1,-1):face=join(.012,face,cut(.008,ell((s*.166,.142,-.006),(.022*(1.2 if i==0 else 1),.044,.030)),ell((s*.186,.146,.004),(.011,.026,.016))))
 face=join(.016,face,ell((0,.134,.164),(.024*ns,.025*ns,.030*ns)));face=join(.008,face,*[ell((s*.017*ns,.124,.160),(.0125*ns,.011*ns,.014)) for s in (1,-1)])
 ex,ey=.064,.176;er=[(.0215,.0285,.013),(.0225,.0305,.013),(.0245,.0335,.013),(.0255,.0345,.013)][i]
 z=.2
 for _ in range(60):z-=float(face(np.array([[ex,ey,z]],F))[0])*.8
 ez=z-.0035
 for s,n_ in ((1,"L"),(-1,"R")):J["Eye"+n_]=hp(s*ex,ey,ez)
 J["Brows"]=hp(0,.224,.12);J["Smile"]=hp(0,.082,.14);J["Hair"]=hp(0,[.05,.33,.17,.44][i],[.10,-.10,-.06,-.015][i])
 lipc=lin(["a85a48","b04a4c","8f4138","cf6157"][i])
 def facepaint(P,N,T):
  q=loc(P);x,y,z=q[:,0],q[:,1],q[:,2];X=np.abs(x);C=np.repeat(skin[None],len(P),0)
  def tint(c,k):
   nonlocal C
   C=C+(c-C)*np.clip(k,0,1)[:,None]
  tint(blush,(.62 if i!=0 else .5)*np.exp(-((X-.090)/.034)**2-((y-.112)/.026)**2)*(z>.02));tint(blush,.38*np.exp(-(x/.024)**2-((y-.132)/.022)**2)*(z>.14))
  tint(blush,.40*np.exp(-((X-.176)/.02)**2)*(z<.05))
  tint(skin*.62,.42*np.exp(-((X-ex)/.036)**2-((y-ey)/.040)**2)*(z>.05))       # soft socket
  lash=np.abs(np.hypot((X-ex)/(er[0]+.0085),(y-ey+.002)/(er[1]+.0075))-1)
  if i:tint(lin("2a171c"),1.0*np.exp(-(lash/.17)**2)*(y>ey+.012-.10*np.maximum(X-ex,0))*(z>.05)*(X<ex+er[0]*1.25))
  tint(lipc,.75*np.exp(-(x/.026)**2-((y-.066+2.2*x*x*-1)/.0085)**2)*(z>.1)*(i>0))
  tint(skin*.70,.5*np.exp(-(x/.018)**2-((y-.050)/.005)**2)*(z>.1)*(i>0))
  if i==3:
   for fx,fy in ((.058,.128),(.074,.134),(.088,.124),(.070,.117),(.102,.134),(.030,.139),(.046,.120)):tint(lin("a85a35"),.75*np.exp(-(((X-fx)/.0042)**2+((y-fy)/.0042)**2))*(z>.05))
  return C*(1+.05*(noise(P,36)-.5))[:,None],.60,0
 K.blob("face",hd(face),.0058,2700,facepaint,lambda P:(lambda t:[("Head",t),("Chest",1-t)])(smooth(ny-.06,ny+.02,P[:,1])),den=1.9)
 for s,n_ in ((1,"L"),(-1,"R")):
  c=np.array(hp(s*ex,ey,ez));a=np.linspace(-pi/2,pi/2,9);t=np.arange(16)*2*pi/16
  G=[np.stack([c[0]+er[0]*H*np.cos(b)*np.cos(t),c[1]+er[1]*H*np.cos(b)*np.sin(t),np.full(16,c[2]+er[2]*H*np.sin(b))],-1) for b in a]
  def eyepaint(P,N,T,c=c):
   q=(P-c.astype(F))/np.array(er,F)/H;C=np.repeat(lin("1e1418")[None],len(P),0);d=np.hypot(q[:,0],q[:,1]);C=C+(lin(["5a4632","5b3a22","4a2c1c","49603a"][i])-C)*(.85*smooth(-.1,-.75,q[:,1])*smooth(1.0,.72,d))[:,None]
   g1=np.hypot((q[:,0]+.30)/.36,(q[:,1]-.40)/.30)<1;g2=np.hypot((q[:,0]-.34)/.17,(q[:,1]+.42)/.15)<1;C[g1]=1;C[g2]=.62;return C,.22,0
  K.sheet("eye",G,eyepaint,one("Eye"+n_),den=2.6)
 br=[(.0125,.0100,.0050),(.0068,.0068,.0030),(.0076,.0074,.0034),(.0074,.0072,.0034)][i];hc=p["hair"]
 for s in (1,-1):
  g=[]
  for k,t in enumerate(np.linspace(0,1,8)):
   x=.032+.070*t;y=.232+.009*sin(pi*t)-(.013 if i else .010)*t+(.003 if i==3 else 0);z=.2
   for _ in range(50):z-=float(face(np.array([[x,y,z]],F))[0])*.8
   g.append(hp(s*x,y,z+.002))
  K.sheet("brow",pipe(g,np.interp(np.linspace(0,1,8),[0,.35,1],br)*H,7),flat(hc,.85,0,.3),one("Brows"))
 # a smile with lifted corners
 g=[];sw=[.032,.046,.050,.052][i];yy=[.070,.078,.078,.078][i]
 for t in np.linspace(-1,1,11):
  x=sw*t;y=yy+.019*t*t;z=.2
  for _ in range(50):z-=float(face(np.array([[x,y,z]],F))[0])*.8
  g.append(hp(x,y,z+(.0006 if i else .012)))
 K.sheet("smile",pipe(g,np.array([.0026,.0036,.0044,.0050,.0053,.0054,.0053,.0050,.0044,.0036,.0026])*H*(1 if i else 1.1),6),flat("5b231f",.6),one("Smile"))
 # ---- hair
 hairc=lin(hc)
 def strands(k,wave,hi=.30):
  def f(P,N,T):
   q=loc(P);a=np.arctan2(q[:,0],q[:,2]+.02);v=.5+.5*np.sin(k*a+wave*np.sin(q[:,1]*42+a*3)+7*noise(P,14));return hairc*(1-hi*.75+hi*1.5*v+.18*(noise(P,90)-.5))[:,None],.66,0
  return f
 line=lambda P:(P[:,2]-.80*(P[:,1]-.098))/1.28
 skull=lambda o:ell((0,.188,-.014),(.168+o,.172+o,.158+o))
 wavey=lambda A,k:lambda P:A*np.sin(k*np.arctan2(P[:,0],P[:,2]+.02)+2.2*np.sin(P[:,1]*40))
 top3=one("Head")
 if i==0:
  hr=join(.02,both(.018,skull(.017),line),*[ell((s*.158,.205,-.012),(.034,.062,.058)) for s in (1,-1)],ell((0,.10,-.105),(.120,.085,.062)));K.blob("hair",hd(ripple(hr,wavey(.0034,15))),.0062,1100,strands(17,1.6),top3)
  bd=join(.030,ell((0,.030,.082),(.098,.070,.072)),*[ell((s*.112,.092,.040),(.040,.082,.062)) for s in (1,-1)],ell((0,-.012,.096),(.066,.046,.050)))
  bd=cut(.014,bd,ell((0,.078,.175),(.046,.017,.050)));K.blob("beard",hd(ripple(bd,lambda P:.0042*np.sin(P[:,0]*150+2.0*np.sin(P[:,1]*48)))),.0056,1200,strands(26,2.4,.34),lambda P:(lambda t:[("Head",1-t),("Hair",t)])(.5*smooth(ny+.03,ny-.06,P[:,1])))
  ms=join(.012,*[join(.012,cap((s*.012,.107,.184),(s*.052,.095,.164),.0205,.0165),cap((s*.052,.095,.164),(s*.094,.110,.126),.0165,.0060)) for s in (1,-1)])
  K.blob("moustache",hd(ripple(ms,lambda P:.0026*np.sin(P[:,1]*260+P[:,0]*90*np.sign(P[:,0])))),.0044,760,strands(34,1.5,.30),top3,den=1.3)
  for s in (1,-1):
   t=np.linspace(0,2*pi,29);K.sheet("readers",pipe([hp(s*.066+.045*cos(a),.172+.041*sin(a),.176-.010*abs(cos(a))*(s*cos(a)>0)) for a in t],.0036*H,6),brass,top3)
   K.sheet("temple",pipe([hp(s*.110,.178,.166),hp(s*.150,.180,.110),hp(s*.176,.178,.030)],.0032*H,5),brass,top3)
  K.sheet("bridge",pipe([hp(-.022,.178,.176),hp(-.010,.186,.182),hp(.010,.186,.182),hp(.022,.178,.176)],.0034*H,5),brass,top3)
 elif i==1:
  hr=join(.016,both(.018,skull(.020),line),ell((0,.312,-.035),(.160,.058,.140)));
  curls=[(-.112,.262,.076,.040),(-.074,.292,.104,.044),(-.026,.300,.122,.046),(.024,.292,.128,.044),(.070,.274,.114,.042),(.108,.246,.080,.036),(-.148,.215,.030,.032),(.148,.205,.032,.032),(-.156,.165,.010,.024),(.156,.158,.012,.024)]
  hr=join(.010,hr,*[ell((x,y,z),(r_,r_*.82,r_*.86)) for x,y,z,r_ in curls],ell((0,.10,-.100),(.118,.078,.056)));hr=join(.005,hr,ell((.004,.368,-.066),(.086,.064,.082)),ell((.018,.412,-.060),(.044,.024,.044)))
  K.blob("hair",hd(ripple(hr,lambda P:.0036*np.sin(P[:,0]*95+3*np.sin(P[:,1]*46+P[:,2]*30)))),.0060,2100,strands(19,2.6,.34),lambda P:(lambda q:(lambda t:[("Head",1-t),("Hair",t)])(smooth(.345,.40,q[:,1])))(loc(P)))
  a=np.arange(40)*2*pi/40   # head wrap, tied at the side
  K.sheet("wrap",[np.stack([H*(.180+o)*np.cos(a),ny+H*(.292+dy+.030*np.sin(a)+.004*np.sin(7*a)),H*(-.026+(.166+o)*np.sin(a))],-1) for dy,o in [(-.030,-.016),(-.031,.002),(-.014,.009),(.010,.006),(.028,-.012),(.027,-.030)]],knit(p["trim"],60,1,.18),top3,flip=True)
  K.blob("knot",hd(join(.010,ell((.118,.318,.098),(.026,.020,.022)),ell((.140,.348,.096),(.016,.034,.018),0,-.5),ell((.152,.302,.096),(.015,.030,.016),0,.8))),.0052,420,flat(p["trim"],.9),top3)
  for s in (1,-1):K.sheet("stud",dome(hp(s*.182,.108,.006),(s,0,.35),.0115,.010,8),brass,top3)
 elif i==2:
  hr=join(.014,both(.018,skull(.018),line),ell((0,.12,-.10),(.120,.085,.055)),*[ell((x,.262-abs(x)*.35,.118-abs(x)*.42),(.030,.024,.024)) for x in np.linspace(-.115,.115,7)]);K.blob("hair",hd(ripple(hr,wavey(.003,21))),.0062,1200,strands(23,2.0),top3)
  for s,n_ in ((1,"L"),(-1,"R")):
   pl=[]
   for j in range(5):
    r_=.042-.0026*j;x=s*(.160+.011*min(j,2));y=.128-.035*j;zz=.012+.005*j
    pl+=[ell((x+.0125*((-1)**j),y,zz),(r_*.74,r_*.92,r_*.86),0,.62*((-1)**j))]
   pt=join(.0055,*pl);K.blob("plait",hd(pt),.0050,640,strands(9,3.0,.36),lambda P:(lambda q:(lambda t:[("Head",1-t),("Hair",t)])(smooth(.15,.04,q[:,1])))(loc(P)))
   K.blob("tie",hd(join(.008,ell((s*.182,-.034,.034),(.025,.012,.025)),ell((s*.198,-.037,.046),(.021,.016,.012)),ell((s*.164,-.037,.048),(.021,.016,.012)))),.0046,260,flat(p["trim"],.85),lambda P:[("Hair",np.ones(len(P)))])
   K.blob("tuft",hd(ripple(join(.006,ell((s*.183,-.051,.034),(.021,.022,.021))),lambda P:.003*np.sin(P[:,0]*300))),.0050,200,strands(9,1),lambda P:[("Hair",np.ones(len(P)))])
 else:
  hr=join(.016,both(.018,skull(.020),line),*[ell((s*.140,.118,-.012),(.046,.112,.072)) for s in (1,-1)],ell((0,.105,-.092),(.142,.120,.066)),*[ell((s*.138,.030,.020),(.040,.030,.046)) for s in (1,-1)])
  fr=[cap((x*.8+.012,.290,.100-abs(x)*.25),(x+.010,.236-.05*abs(x)+.004*(j%2),.146-abs(x)*.62),.028,.0145) for j,x in enumerate(np.linspace(-.118,.112,7))]
  K.blob("hair",hd(ripple(join(.0065,hr,*fr),wavey(.003,17))),.0060,1800,strands(18,1.4),top3)
 # ---- hats
 def ring3(k,rows,n,paint,bones=top3,tilt=0,cy=.30,cz=0,**o):
  a=np.arange(n)*2*pi/n;ct,st=cos(tilt),sin(tilt);G=[]
  for y,rx,rz in rows:
   X=rx*np.cos(a);Z=rz*np.sin(a);Y=np.full(n,y-cy);G.append(np.stack([H*X,ny+H*(cy+Y*ct-Z*st),H*(cz+Z*ct+Y*st)],-1))
  K.sheet(k,G,paint,bones,flip=True,**o)
 if i==0:
  ti=.07;ring3("cap band",[(.262,.176,.172),(.262,.196,.190),(.268,.200,.194),(.312,.203,.197),(.318,.198,.192)],36,flat("1b2a3c",.85),tilt=ti,cz=-.012)
  ring3("cap crown",[(.306,.198,.192),(.314,.212,.206),(.334,.229,.222),(.354,.231,.224),(.372,.216,.210),(.386,.178,.172),(.394,.120,.116),(.398,.055,.053),(.399,.0,.0)],36,lambda P,N,T:(lambda t:((lin("1b2a3c")*(1-t)+lin(p["coat"])*t)*(1+.2*(noise(P,60)-.5))[:,None],.93,0))(smooth(.045,.050,loc(P)[:,1]-.30+ti*(loc(P)[:,2]+.012))[:,None]),tilt=ti,cz=-.012)
  ring3("cap cord",[(.306,.203,.197),(.313,.209,.203),(.320,.203,.197)],30,brass,tilt=ti,cz=-.012)
  pk=both(.006,ell((0,.262,.120),(.158,.022,.128),-.30),lambda P:.13-P[:,2]-.02+abs(P[:,0])*.0);pk=cut(.006,pk,ell((0,.235,.090),(.150,.020,.118),-.30));K.blob("peak",hd(pk),.0052,700,flat("121d2b",.30,0,.04),top3)
  K.blob("badge",hd(join(.002,ell((0,.327,.213),(.026,.026,.008)),ell((0,.327,.220),(.009,.021,.006)),ell((0,.327,.220),(.021,.008,.006)))),.0034,300,brass,top3)
 elif i==2:
  oil=lin(p["coat"])
  def oilpaint(P,N,T):
   q=loc(P);a=np.arctan2(q[:,0],q[:,2]+.01);s_=np.abs(((a/(pi/3)+.5)%1)-.5)*(pi/3)*np.hypot(q[:,0],q[:,2]);C=oil*(1+.06*(noise(P,20)-.5)-.38*np.exp(-(s_/.0035)**2)*(q[:,1]>.27))[:,None];e=np.hypot(q[:,0],q[:,2]+.03);C=C*(1-.20*(np.abs((e*58)%1-.5)<.14)*(q[:,1]<.288)*(e>.185))[:,None];return C,.36,0
  hat=join(.022,ell((0,.300,-.012),(.178,.142,.172)));
  K.blob("hat",hd(hat),.0062,900,oilpaint,top3)
  a=np.arange(44)*2*pi/44;G=[]
  for t,o in [(.66,.004),(.78,.0055),(.90,.0055),(.975,.0045),(1,0),(.975,-.0045),(.90,-.0055),(.78,-.0055),(.66,-.004)]:   # brim: turned up in front, long behind
   x_=t*.240*np.cos(a);z_=t*np.where(np.sin(a)<0,.272,.226)*np.sin(a);y_=.264-.105*np.maximum(-z_/.27,0)**1.5+.026*np.maximum(z_/.23,0)**2+.014*np.abs(x_/.24)**2-.012*t*t+o;G.append(np.stack([H*x_,ny+H*y_,H*(z_-.026)],-1))
  K.sheet("brim",G,oilpaint,top3)
  ring3("hat band",[(.262,.181,.176),(.264,.189,.184),(.290,.186,.181),(.294,.177,.172)],32,flat(p["trim"],.8),cz=-.012,cy=.28)
 elif i==3:
  a0=lambda P:.0042*np.cos(30*np.arctan2(P[:,0],P[:,2]+.015))*smooth(.445,.40,P[:,1])
  K.blob("knit hat",hd(ripple(ell((0,.300,-.015),(.188,.150,.180)),a0)),.0052,1500,lambda P,N,T:(lambda q:(lin(p["trim"])*(.70+.36*(.5-.5*np.cos(30*np.arctan2(q[:,0],q[:,2]+.015)))-.10*(np.sin(q[:,1]*420)>.4))[:,None],.95,0))(loc(P)),top3)
  a=np.arange(60)*2*pi/60;ring=1+.016*np.cos(30*a)
  K.sheet("knit cuff",[np.stack([H*(.196+o)*ring*np.cos(a),np.full(60,ny+H*(.284+dy)),H*(-.015+(.188+o)*ring*np.sin(a))],-1) for dy,o in [(-.034,-.018),(-.036,.002),(-.022,.011),(.004,.013),(.026,.010),(.034,-.002),(.030,-.018)]],lambda P,N,T:(lin("e4605a")*(.74+.34*(.5+.5*np.cos(30*np.arctan2(P[:,0],P[:,2]+.015*H)))-.06*(np.sin(P[:,1]*420)>.4))[:,None],.95,0),top3,flip=True)
  K.blob("pompom",hd(ripple(ell((0,.478,-.015),(.054,.050,.054)),lambda P:.011*(noise(P,64)-.5)+.006*(noise(P,120,1)-.5),.01)),.0058,460,lambda P,N,T:(lin("fff0cf")*(.72+.5*noise(P/H,64))[:,None],.95,0),lambda P:[("Hair",np.ones(len(P)))])
 # ---- scarf: two soft turns, a crossing and a fringed tail
 cy=ny-.030*H;sr=[(.106,.098),(.082,.078),(.082,.076),(.084,.078)][i];tk0=[.036,.030,.030,.032][i]
 for q,(dy,o,tl) in enumerate([(0,.010,.10),(.034,-.004,-.12)]):
  n=34;a=np.arange(n)*2*pi/n;m=9;c_=np.arange(m)*2*pi/m;G=[]
  for t in c_:
   rr=tk0*(1+.09*np.sin(3*a+q*2)+.05*np.sin(5*a+1));G.append(np.stack([(sr[0]+o+rr*.80*np.cos(t))*np.cos(a),cy+dy+rr*.88*np.sin(t)+tl*sr[0]*np.sin(a+.5),(sr[1]+o+rr*.80*np.cos(t))*np.sin(a)-.002],-1))
  G=np.array(G).transpose(1,0,2)
  K.sheet("scarf",np.concatenate([G,G[:1]]),knit(p["trim"],78,1,.30,None,None),lambda P:(lambda t:[("Chest",1-t),("Head",t)])(.35*smooth(cy-.01,cy+.05,P[:,1])),den=1.0)
 tx=-[.070,.055,.050,.052][i];l0=p["neck"]-.030-(.0);ln_=[.215,.200,.165,.150][i];tw=[.043,.036,.034,.036][i];rows=[]
 J["Tail"]=(tx,hip+l0-.035,.12)
 for t in np.linspace(0,1,14):
  y=l0-ln_*t;m=16;a=np.arange(m)*2*pi/m;c=onfront(np.array([tx*(1+.12*t)]),np.array([y]),np.array([.016+.012*(1-t)**2]))[0]
  if t<.12:c=c+np.array([0,0,.020*(1-t/.12)])
  ww=tw*(.62+.42*smooth(0,.5,t))*(1 if 0<t<1 else .0 if t==0 else .92);dd=(.0135+.004*(1-t))*(1 if 0<t<1 else .0 if t==0 else .8)
  rows.append(np.stack([c[0]+ww*np.cos(a),np.full(m,c[1]),c[2]+dd*np.sin(a)*np.abs(np.sin(a))**.2],-1))
 rows.append(np.repeat(rows[-1].mean(0,keepdims=True),16,0))
 tailb=lambda P:(lambda t:[("Chest",1-t),("Tail",t)])(smooth(hip+l0-.02,hip+l0-.10,P[:,1]));y1=hip+l0-ln_
 def tailpaint(P,N,T):
  C,R_,M=knit(p["trim"],52,0,.30)(P,N,np.stack([P[:,0],P[:,1]],1));b=P[:,1]-y1;s_=((b>.022)&(b<.034))|((b>.046)&(b<.058));C[s_]=C[s_].mean(1,keepdims=True)*0+lin("ffebbe")*(.78+.25*(.5+.5*np.cos(P[s_,0]*52*2*pi)))[:,None];return C,R_,M
 K.sheet("scarf tail",rows,tailpaint,tailb,den=1.1)
 for j in range(6):
  c=rows[-2].mean(0);x=c[0]+tw*.82*(j-2.5)/2.5;K.sheet("fringe",pipe([(x,c[1]+.004,c[2]),(x+.001*(j-2.5),c[1]-.013,c[2]+.002),(x+.0015*(j-2.5),c[1]-.028,c[2]-.001)],[.0052,.0056,.0036],5),flat(p["trim"],.92),tailb)
 if i==3:   # duffel hood lying on her back
  hd_=cut(.012,join(.02,ell((0,p["neck"]-.055,-.108),(.108,.064,.058)),ell((0,p["neck"]-.010,-.085),(.104,.030,.056))),ell((0,p["neck"]+.030,-.090),(.078,.050,.034)));K.blob("hood",moved(hd_,(0,hip,0)),.0066,560,flat(p["coat"],.93,0,.2),one("Chest"))
 if i==2:   # storm cape seam in the trim colour
  t=np.arange(40)*2*pi/40;K.sheet("piping",[coat(t,np.full(40,.262+dy),1,o) for dy,o in [(-.0042,0),(-.003,.0046),(.003,.0046),(.0042,0)]],flat(p["trim"],.6),coatbones,flip=True)
 return K,J,up,names,B

def pixels(im):
 a=np.empty(SIZE*SIZE*4,F);im.pixels.foreach_get(a);return a.reshape(SIZE,SIZE,4)
def jpeg(a,path,q):
 h,w=a.shape[:2];im=bpy.data.images.new("j",w,h,alpha=False);b=np.ones((h,w,4),F);b[...,:3]=np.clip(a,0,1);im.pixels.foreach_set(b.ravel());im.filepath_raw=path;im.file_format="JPEG";im.save(quality=q);bpy.data.images.remove(im);return open(path,"rb").read()
def turn(P,o,a):q=P-o;return np.stack([q[:,0]*cos(a)-q[:,1]*sin(a),q[:,0]*sin(a)+q[:,1]*cos(a),q[:,2]],1)+o

def charts(q):
 """Six-sided unwrap: triangles go to the side they face, crumbs join their neighbours. Metres in, metres out."""
 V,T=q["V"],q["T"];E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);N=q["N"].astype(float).copy()
 for _ in range(14):
  M=N.copy();np.add.at(M,E[:,0],N[E[:,1]]);np.add.at(M,E[:,1],N[E[:,0]]);N=M/np.maximum(np.linalg.norm(M,axis=1,keepdims=True),1e-9)
 f=N[T].mean(1);lab=np.argmax(np.concatenate([f,-f],1)*np.array((1,1,1.12,1,1,1.12)),1)
 k=np.sort(E,1);o=np.lexsort((k[:,1],k[:,0]));k=k[o];tr=np.tile(np.arange(len(T)),3)[o];m=np.flatnonzero((k[1:]==k[:-1]).all(1));A=np.stack([tr[m],tr[m+1]],1)
 def islands():
  r=np.arange(len(T));B=A[lab[A[:,0]]==lab[A[:,1]]]
  while True:
   a=r.copy();np.minimum.at(a,B[:,0],r[B[:,1]]);np.minimum.at(a,B[:,1],r[B[:,0]]);a=np.minimum(a,a[a])
   if (a==r).all():return r
   r=a
 for _ in range(8):
  r=islands();size=np.bincount(r,minlength=len(T));small=size[r]<max(14,.035*len(T))
  if not small.any():break
  vote=np.zeros((len(T),6))
  for a,b in ((0,1),(1,0)):
   x,y=A[:,a],A[:,b];g=small[x]&(r[x]!=r[y]);np.add.at(vote,(r[x[g]],lab[y[g]]),1+2*(~small[y[g]]))
  w=vote[r].argmax(1);lab=np.where(small&(vote[r].max(1)>0),w,lab)
 _,r=np.unique(islands(),return_inverse=True);ax=lab%3;P=V[T];u=np.where(ax[:,None]==0,-P[...,2],P[...,0]);v=np.where(ax[:,None]==1,-P[...,2],P[...,1])
 return np.stack([np.where((lab>2)[:,None],-u,u),v],-1).astype(F),r
def pack(c,isl):
 """Skyline packing of the islands' boxes into the unit square at the largest scale that fits."""
 n=isl.max()+1;lo=np.full((n,2),1e9);hi=-lo
 for k in range(3):np.minimum.at(lo,isl,c[:,k]);np.maximum.at(hi,isl,c[:,k])
 wh=hi-lo;turned=wh[:,1]>wh[:,0];wh=np.where(turned[:,None],wh[:,::-1],wh);G=512;pad=2.6/SIZE;order=np.lexsort((-wh[:,0],-wh[:,1]))
 def fit(s):
  sky=np.zeros(G);at=np.zeros((n,2))
  for i in order:
   w=int(math.ceil((wh[i,0]*s+pad)*G));h=wh[i,1]*s+pad
   if w>G:return None
   m=np.lib.stride_tricks.sliding_window_view(sky,w).max(1);x=int(m.argmin());y=m[x]
   if y+h>1:return None
   sky[x:x+w]=y+h;at[i]=x/G+pad/2,y+pad/2
  return at
 a,b,best=0.,math.sqrt(1/(wh[:,0]*wh[:,1]).sum()),None
 for _ in range(13):
  m=(a+b)/2;r=fit(m)
  if r is None:b=m
  else:a,best=m,r
 q=c-lo[isl][:,None];q=np.where(turned[isl][:,None,None],q[...,::-1]*np.array([1,-1])+np.stack([0*wh[isl][:,1],wh[isl][:,1]],1)[:,None],q)
 return (q*a+best[isl][:,None]).astype(F)
CLOCK=[time.time()]
def lap(k):
 t=time.time()
 if "CAST_TIME" in os.environ:print("  ",k,round(t-CLOCK[0],1),flush=True)
 CLOCK[0]=t
def bake(K,J,p):
 """One atlas for the middle and the left. The right side borrows the left's paint."""
 bpy.ops.object.select_all(action="DESELECT")
 V=[];T=[];U=[];pid=[];o=0
 for k,q in enumerate(K.parts):V.append(q["V"]);T.append(q["T"]+o);pid+= [k]*len(q["T"]);o+=len(q["V"])
 V=np.concatenate(V);T=np.concatenate(T);pid=np.array(pid)
 me=bpy.data.meshes.new(K.name);me.from_pydata(V.tolist(),[],T.tolist());ob=bpy.data.objects.new(K.name,me);bpy.context.scene.collection.objects.link(ob);bpy.context.view_layer.objects.active=ob;ob.select_set(True)
 uv=me.uv_layers.new(name="UVMap");bpy.context.scene.tool_settings.use_uv_select_sync=True
 c=np.zeros((len(T),3,2),F);isl=np.zeros(len(T),int);x=0
 for k,q in enumerate(K.parts):
  m=np.flatnonzero(pid==k);u,r=(q["uv"][q["T"]],np.zeros(len(m),int)) if q["uv"] is not None else charts(q);c[m]=u*q.get("den",1.);isl[m]=r+x;x+=r.max()+1
 lap("unwrap");c=pack(c,isl);uv.data.foreach_set("uv",c.ravel())
 lap("pack")
 # occlusion with the arms held out, so nobody wears the shadow of their own sleeve
 W=V.copy();o=0;arm=np.array(J["ArmL"],F)
 for q in K.parts:
  n=len(q["V"])
  if q.get("arm"):W[o:o+n]=turn(W[o:o+n],arm,.75)
  o+=n
 me.vertices.foreach_set("co",W.ravel());N=np.concatenate([q["N"] for q in K.parts]);Nw=N.copy();o=0
 for q in K.parts:
  n=len(q["V"])
  if q.get("arm"):Nw[o:o+n]=turn(Nw[o:o+n],V3(0,0,0),.75)
  o+=n
 me.polygons.foreach_set("use_smooth",np.ones(len(T),bool));me.normals_split_custom_set_from_vertices(Nw.tolist());me.update()
 mk=np.concatenate([[k]*len(q["V"]) for k,q in enumerate(K.parts)]);side=np.array([bool(q.get("mirror")) for q in K.parts])
 mm=side[pid];m2=bpy.data.meshes.new("other");X=W.copy();X[:,0]*=-1;m2.from_pydata(X.tolist(),[],T[mm][:,::-1].tolist());o2=bpy.data.objects.new("other",m2);bpy.context.scene.collection.objects.link(o2)
 mat=bpy.data.materials.new("bake");mat.use_nodes=True;im=bpy.data.images.new("ao",SIZE,SIZE,float_buffer=True);nd=mat.node_tree.nodes.new("ShaderNodeTexImage");nd.image=im;mat.node_tree.nodes.active=nd;me.materials.append(mat)
 sc=bpy.context.scene;sc.render.engine="CYCLES";sc.cycles.samples=SAMPLES
 try:
  pr=bpy.context.preferences.addons["cycles"].preferences
  for kind in ("OPTIX","METAL"):
   try:
    pr.compute_device_type=kind;pr.get_devices();ds=[d for d in pr.devices if d.type==kind]
    if ds:
     for d in pr.devices:d.use=d.type==kind
     sc.cycles.device="GPU";break
   except TypeError:pass
 except Exception as x:print("gpu",x)
 sc.world=sc.world or bpy.data.worlds.new("w");sc.world.light_settings.distance=.14
 bpy.ops.object.select_all(action="DESELECT");ob.select_set(True);bpy.context.view_layer.objects.active=ob
 bpy.ops.object.bake(type="AO",margin=0,use_clear=True);ao=pixels(im)[...,0].copy()
 lap("light")
 # paint every texel from its place on the body
 own=-np.ones((SIZE,SIZE),int);bc=np.zeros((SIZE,SIZE,3),F);px=c*SIZE-.5
 for t in range(len(T)):
  a,b_,d=px[t];x0,y0=np.floor(px[t].min(0)).astype(int);x1,y1=np.ceil(px[t].max(0)).astype(int);x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,SIZE-1),min(y1,SIZE-1)
  if x1<x0 or y1<y0:continue
  den=(b_[0]-a[0])*(d[1]-a[1])-(d[0]-a[0])*(b_[1]-a[1])
  if abs(den)<1e-9:continue
  xs=np.arange(x0,x1+1)[None,:];ysv=np.arange(y0,y1+1)[:,None];v=((xs-a[0])*(d[1]-a[1])-(d[0]-a[0])*(ysv-a[1]))/den;w=((b_[0]-a[0])*(ysv-a[1])-(xs-a[0])*(b_[1]-a[1]))/den;u=1-v-w;e=-.6/max(1,abs(den)**.5);m=(u>=e)&(v>=e)&(w>=e)
  s1=own[y0:y1+1,x0:x1+1];m&=(s1<0)|((u>=0)&(v>=0)&(w>=0));s1[m]=t;bb=bc[y0:y1+1,x0:x1+1];bb[m]=np.stack([u,v,w],-1)[m]
 lap("raster");on=own>=0;tid=own[on];BB=bc[on][...,None];P=(V[T[tid]]*BB).sum(1).astype(F);Nn=(N[T[tid]]*BB).sum(1);Nn/=np.maximum(np.linalg.norm(Nn,axis=1,keepdims=True),1e-6)
 uvs=np.concatenate([q["uv"] if q["uv"] is not None else np.zeros((len(q["V"]),2)) for q in K.parts]);Tt=(uvs[T[tid]]*BB).sum(1)
 C=np.zeros((len(P),3),F);R=np.zeros(len(P),F);M=np.zeros(len(P),F);pp=pid[tid]
 for k,q in enumerate(K.parts):
  m=pp==k
  if m.any():
   a,b_,d=q["paint"](P[m],Nn[m],Tt[m]);C[m]=a;R[m]=b_;M[m]=d
 # soft light: occlusion that warms as it darkens, and a little sky
 A=ao;ok=on.copy();s_=np.zeros_like(A);n_=np.zeros_like(A)
 for dx in (-1,0,1):
  for dy in (-1,0,1):
   q=np.roll(ok*A,(dy,dx),(0,1));r=np.roll(ok,(dy,dx),(0,1));same=np.roll(np.where(on,pid[np.maximum(own,0)],-1),(dy,dx),(0,1))==np.where(on,pid[np.maximum(own,0)],-2);s_+=q*same;n_+=r*same
 A=np.clip((s_/np.maximum(n_,1))[on],0,1);A=np.where(np.array([q["k"]=="eye" for q in K.parts])[pp],np.maximum(A,.92),A)
 k=A[:,None]**1.15;C=C*(k+(1-k)*V3(.40,.24,.26)*1.0)*(.90+.16*(Nn[:,1:2]*.5+.5))
 col=np.zeros((SIZE,SIZE,3),F);col[on]=np.clip(C,0,1)**(1/2.2);orm=np.zeros((SIZE,SIZE,3),F);orm[on]=np.stack([np.ones(len(R)),R,M],1);have=on.copy()
 for _ in range(10):
  s3=np.zeros_like(col);o3=np.zeros_like(col);n3=np.zeros((SIZE,SIZE),F)
  for d in ((0,1),(0,-1),(1,0),(-1,0)):h2=np.roll(have,d,(0,1));s3+=np.roll(col,d,(0,1))*h2[...,None];o3+=np.roll(orm,d,(0,1))*h2[...,None];n3+=h2
  new=~have&(n3>0);col[new]=s3[new]/n3[new][:,None];orm[new]=o3[new]/n3[new][:,None];have|=new
 col[~have]=col[on].mean(0);orm[~have]=(1,.9,0)
 half=orm.reshape(SIZE//2,2,SIZE//2,2,3).mean((1,3))
 lap("paint");bpy.data.objects.remove(ob);bpy.data.objects.remove(o2)
 tmp=os.path.join(OUT,"_"+K.name.lower());return jpeg(col,tmp+".jpg",int(os.environ.get("CAST_Q","84"))),jpeg(half,tmp+"-orm.jpg",80),c,on.mean()

def write(K,J,up,names,B,p,col,orm,c):
 """One node tree, one skin, one draw. Joints stay unrotated, which Blender's own exporter cannot promise."""
 Vs=[];Ns=[];Us=[];Js=[];Ws=[];Ts=[];o=0;t0=0
 for q in K.parts:
  n=len(q["T"]);uv=c[t0:t0+n].copy();t0+=n;uv[...,1]=1-uv[...,1]
  key=np.concatenate([q["T"].reshape(-1,1),np.round(uv.reshape(-1,2)*65535)],1).astype(np.int64);u,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();vi=u[:,0]
  P,N=q["V"][vi],q["N"][vi];w=q["bones"](P)
  for s in ((1,-1) if q.get("mirror") else (1,)):
   ids=np.array([B[b] if s>0 else B[b[:-1]+"R"] if b[-1]=="L" and b!="EyeL" else B[b] for b,_ in w]);wt=np.stack([x for _,x in w],1).astype(float);wt=np.maximum(wt,0)
   if len(ids)>4:k=np.argsort(-wt,1)[:,:4];ii=ids[k];wt=np.take_along_axis(wt,k,1)
   else:ii=np.repeat(np.r_[ids,[0]*(4-len(ids))][None],len(P),0);wt=np.concatenate([wt,np.zeros((len(P),4-len(ids)))],1)
   wt/=np.maximum(wt.sum(1,keepdims=True),1e-9);b8=np.floor(wt*255+.5).astype(int);b8[np.arange(len(P)),wt.argmax(1)]+=255-b8.sum(1);ii=np.where(b8>0,ii,0)
   Vs.append(P*V3(s,1,1));Ns.append(N*V3(s,1,1));Us.append(u[:,1:]);Js.append(ii);Ws.append(b8);t=inv.reshape(-1,3)+o;Ts.append(t if s>0 else t[:,::-1]);o+=len(P)
 P=np.concatenate(Vs).astype("<f4");N=np.concatenate(Ns);U=np.concatenate(Us);j=np.concatenate(Js);w=np.concatenate(Ws);T=np.concatenate(Ts)
 scale=float(np.abs(P).max());P16=np.zeros((len(P),4),"<i2");P16[:,:3]=np.round(P/scale*32767)
 bin_=b"";views=[];acc=[]
 def add(a,target=None,**k):
  nonlocal bin_
  bin_+=b"\0"*(-len(bin_)%4);v=dict(buffer=0,byteOffset=len(bin_),byteLength=len(a.tobytes()));bin_+=a.tobytes()
  if target:v["target"]=target
  if k.pop("stride",0):v["byteStride"]=a.itemsize*a.shape[1]
  views.append(v)
  if k:acc.append(dict(bufferView=len(views)-1,**k));return len(acc)-1
  return len(views)-1
 n=len(P);n8=np.zeros((n,4),np.int8);n8[:,:3]=np.clip(np.round(N*127),-127,127)
 at=dict(POSITION=add(P16,34962,stride=1,componentType=5122,normalized=True,count=n,type="VEC3",min=P16[:,:3].min(0).tolist(),max=P16[:,:3].max(0).tolist()),
  NORMAL=add(n8,34962,stride=1,componentType=5120,normalized=True,count=n,type="VEC3"),
  TEXCOORD_0=add(U.astype("<u2"),34962,stride=1,componentType=5123,normalized=True,count=n,type="VEC2"),
  JOINTS_0=add(j.astype(np.uint8),34962,stride=1,componentType=5121,count=n,type="VEC4"),WEIGHTS_0=add(w.astype(np.uint8),34962,stride=1,componentType=5121,normalized=True,count=n,type="VEC4"))
 small=n<65536;ix=add(T.ravel().astype("<u2" if small else "<u4"),34963,componentType=5123 if small else 5125,count=T.size,type="SCALAR")
 I=np.tile(np.eye(4,dtype="<f4"),(len(names),1,1))
 for k,m in enumerate(names):I[k,:3,:3]*=scale;I[k,3,:3]=-np.array(J[m])
 ib=add(I.reshape(len(names),16),componentType=5126,count=len(names),type="MAT4");v1=add(np.frombuffer(col,np.uint8));v2=add(np.frombuffer(orm,np.uint8))
 nodes=[]
 for m in names:
  e=dict(name=p["name"] if m=="Root" else m,children=[B[x] for x in names if up.get(x)==m])
  if not e["children"]:del e["children"]
  if m!="Root":e["translation"]=[round(float(a-b),6) for a,b in zip(J[m],J[up[m]])]
  else:e["extras"]=dict(role="Chester Sound: stylised XL player",units="metres",height=round(float(P[:,1].max()),4));e["children"].append(len(names))
  nodes.append(e)
 nodes.append(dict(name="Body",mesh=0,skin=0))
 g=dict(asset=dict(version="2.0",generator="family/build.py"),extensionsUsed=["KHR_mesh_quantization"],extensionsRequired=["KHR_mesh_quantization"],scene=0,scenes=[dict(nodes=[0])],nodes=nodes,skins=[dict(joints=list(range(len(names))),inverseBindMatrices=ib,skeleton=0)],
  meshes=[dict(name=p["name"]+" figure",primitives=[dict(attributes=at,indices=ix,material=0)])],materials=[dict(name=p["name"]+" paint",pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=1),metallicFactor=1,roughnessFactor=1))],
  textures=[dict(source=0,sampler=0),dict(source=1,sampler=0)],samplers=[dict(magFilter=9729,minFilter=9987)],images=[dict(mimeType="image/jpeg",bufferView=v1),dict(mimeType="image/jpeg",bufferView=v2)],
  accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(bin_)+(-len(bin_)%4))])
 js=json.dumps(g,separators=(",",":")).encode();js+=b" "*(-len(js)%4);bin_+=b"\0"*(-len(bin_)%4);path=os.path.join(OUT,p["name"].lower()+".glb")
 open(path,"wb").write(struct.pack("<III",0x46546C67,2,28+len(js)+len(bin_))+struct.pack("<II",len(js),0x4E4F534A)+js+struct.pack("<II",len(bin_),0x004E4942)+bin_)
 return len(T),n,os.path.getsize(path)

bpy.ops.wm.read_factory_settings(use_empty=True)
total=0
for i,p in enumerate(PEOPLE):
 if ONLY and p["name"].lower() not in ONLY:continue
 t=time.time();K,J,up,names,B=make(i,p);t1=time.time();col,orm,c,cover=bake(K,J,p);r=write(K,J,up,names,B,p,col,orm,c);total+=r[2]
 if "CAST_TIME" in os.environ:print("  "," ".join("%s:%d"%(q["k"],len(q["T"])*(2 if q.get("mirror") else 1)) for q in K.parts))
 print(p["name"],"tris",r[0],"verts",r[1],"bytes",r[2],"paint",len(col),"cover %.2f"%cover,"make %.1fs bake %.1fs"%(t1-t,time.time()-t1),flush=True)
print("total",total)
