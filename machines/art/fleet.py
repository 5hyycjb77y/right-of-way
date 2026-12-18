"""Type-only adaptation of the supplied procedural fleet. Coordinates in metres.
+x left, +y aft, +z up. All added hardware and hidden construction are ASSUMED.
The exporter converts these coordinates to the game's axle frame."""
import math
IN = .0254
def S(unit,key):
    return DIMENSIONS[unit][key][0]/1000
DIMENSIONS = {
  "pumper": {
    "oal": [9857.74,"ASSUMED"],
    "cab_len": [3482.34,"PLATFORM"],
    "cf_fa": [1958.34,"PLATFORM"],
    "bumper": [533.4,"PLATFORM"],
    "fa_boc": [1524,"PLATFORM"],
    "wb": [4673.6,"ASSUMED"],
    "ro": [2692.4,"DERIVED"],
    "oah": [3048,"ASSUMED"],
    "raised_roof": [254,"PLATFORM"],
    "cab_roof": [2920,"ASSUMED"],
    "cab_w": [2387.6,"PLATFORM"],
    "body_w": [2540,"PLATFORM"],
    "drip_w": [2590.8,"PLATFORM"],
    "mirror_span": [2895.6,"PLATFORM"],
    "pump_house": [1320.8,"PLATFORM"],
    "hose_bed": [1828.8,"PLATFORM"],
    "body_top": [2450,"ASSUMED"],
    "track_f": [1962.6,"DERIVED"],
    "cramp_min": [42,"PLATFORM"],
    "cramp_max": [52,"PLATFORM"],
    "cramp": [45,"PLATFORM"],
    "tyre_w": [385,"PLATFORM"],
    "tyre_d": [1072.6,"DERIVED"]
  },
  "ambulance": {
    "oal": [6858,"PLATFORM"],
    "oah": [2514.6,"PLATFORM"],
    "module_len": [4165.6,"PLATFORM"],
    "module_w": [2235.2,"PLATFORM"],
    "wb": [4038.6,"PLATFORM"],
    "fo": [1008.38,"PLATFORM"],
    "bbc": [2506.98,"PLATFORM"],
    "ca": [2540,"PLATFORM"],
    "cab_w": [2009.14,"PLATFORM"],
    "track_f": [1729.74,"PLATFORM"],
    "ro": [1811.02,"DERIVED"],
    "cab_roof": [2100,"ASSUMED"],
    "mirror_span": [2609.14,"ASSUMED"],
    "turn_diameter": [16611.6,"PLATFORM"],
    "tyre_w": [225,"PLATFORM"],
    "tyre_d": [744,"DERIVED"]
  },
  "hazmat": {
    "oal": [12649.2,"AS BUILT"],
    "oah": [3911.6,"AS BUILT"],
    "wb": [7874,"AS BUILT"],
    "ba": [1018.54,"PLATFORM"],
    "tandem": [1320.8,"PLATFORM"],
    "fa_boc": [1704.34,"PLATFORM"],
    "ro": [3756.66,"DERIVED"],
    "body_len": [9144,"AS BUILT"],
    "body_w": [2540,"PLATFORM"],
    "drip_w": [2590.8,"PLATFORM"],
    "kpi": [1803.4,"PLATFORM"],
    "mirror_span": [2950,"ASSUMED"],
    "cab_roof": [2900,"ASSUMED"],
    "hood_top": [1700,"ASSUMED"],
    "body_roof": [3600,"ASSUMED"],
    "body_floor": [620,"ASSUMED"],
    "cab_w": [2030,"ASSUMED"],
    "track_f": [1803.4,"ASSUMED"],
    "cut": [38,"ASSUMED"],
    "tyre_d": [1124,"DERIVED"],
    "tyre_w": [425,"PLATFORM"]
  }
}
def on_line(p0, p1, z):
    """y on the side-profile edge p0-p1 (each (y, z)) at height z."""
    return p0[0] + (p1[0] - p0[0]) * (z - p0[1]) / (p1[1] - p0[1])

class Kit:
    def __init__(self, unit, coll):
        import bpy
        self.bpy = bpy
        self.coll = coll
        self.root = bpy.data.objects.new(f"truck.{unit}", None)
        coll.objects.link(self.root)
        self.n = 0
        self.unit = unit
        self.objs = []

    def _ob(self, name, verts, faces, m, bevel=0.0, smooth=False, seg=2):
        bpy = self.bpy
        self.n += 1
        me = bpy.data.meshes.new(f"{self.unit}.{name}.{self.n}")
        me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
        me.validate()
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
        me.materials.append(m)
        ob = bpy.data.objects.new(f"{self.unit}.{name}", me)
        self.coll.objects.link(ob)
        ob.parent = self.root
        if bevel > 0 and not LOW and bevel >= .01:
            md = ob.modifiers.new("bevel", "BEVEL")
            md.width = bevel
            md.segments = 1 if bevel <= .015 else 2
            md.limit_method = "ANGLE"
        ob["part"]=name
        self.objs.append(ob)
        return ob

    def box(self, name, x0, x1, y0, y1, z0, z1, m, bevel=0.0):
        x0, x1 = min(x0, x1), max(x0, x1)
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)]
        return self._ob(name, v, f, m, bevel)

    def sbox(self, name, xa, xb, y0, y1, z0, z1, m, bevel=0.0):
        """Mirrored pair about x = 0 (xa < xb, both positive)."""
        return [self.box(name + ".L", xa, xb, y0, y1, z0, z1, m, bevel), self.box(name + ".R", -xb, -xa, y0, y1, z0, z1, m, bevel)]

    def prism(self, name, prof, x0, x1, m, bevel=0.0):
        """Side profile [(y, z), ...] (convex, any winding) extruded across x0..x1."""
        n = len(prof)
        a = sum(prof[i][0] * prof[(i + 1) % n][1] - prof[(i + 1) % n][0] * prof[i][1] for i in range(n))
        if a < 0:
            prof = prof[::-1]
        v = [(x0, y, z) for y, z in prof] + [(x1, y, z) for y, z in prof]
        f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        f += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self._ob(name, v, f, m, bevel)

    def slab(self, name, pts, m, t=0.006):
        """Thin quad slab from 4 corner points (pushed out along its normal by t)."""
        from mathutils import Vector
        P = [Vector(p) for p in pts]
        nrm = (P[1] - P[0]).cross(P[2] - P[0]).normalized()
        Q = [p + nrm * t for p in P]
        v = [tuple(p) for p in P] + [tuple(q) for q in Q]
        f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        return self._ob(name, v, f, m)

    def cyl(self, name, axis, c, r, h, m, seg=28, bevel=0.0, r2=None):
        """Cylinder (or frustum, r2) along axis 'x'/'y'/'z' centred at c, length h."""
        seg = max(8,seg//2) if LOW else seg
        r2 = r if r2 is None else r2
        v = []
        for end, rr in ((-h / 2, r), (h / 2, r2)):
            for i in range(seg):
                a = 2 * math.pi * i / seg
                u, w = rr * math.cos(a), rr * math.sin(a)
                if axis == "x":
                    v.append((c[0] + end, c[1] + u, c[2] + w))
                elif axis == "y":
                    v.append((c[0] + u, c[1] + end, c[2] + w))
                else:
                    v.append((c[0] + u, c[1] + w, c[2] + end))
        f = [tuple(range(seg - 1, -1, -1)), tuple(range(seg, 2 * seg))]
        f += [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
        if axis=="y": f=[ring[::-1] for ring in f]
        ob = self._ob(name, v, f, m, bevel)
        for p in ob.data.polygons:
            p.use_smooth = len(p.vertices) == 4
        return ob

    def wheel(self, name, y, r, w, xc, rim_r, M, dual=False, gap=0.03):
        """One wheel position, both sides. xc = centre of the (outer) tyre. Dual adds an inner tyre."""
        for s in (1, -1):
            tyres = [xc] + ([xc - w - gap] if dual else [])
            for k, x in enumerate(tyres):
                self.cyl(f"{name}.tyre{k}", "x", (s * x, y, r), r, w, M["tyre"], seg=36, bevel=min(0.05, w * 0.22))
            face = s * (xc + w / 2 - 0.012)
            self.cyl(f"{name}.rim", "x", (face, y, r), rim_r, 0.03, M["alu"], seg=32, bevel=0.008)
            self.cyl(f"{name}.hub", "x", (face + s * 0.03, y, r), rim_r * 0.42, 0.06, M["chrome"], seg=20, bevel=0.01, r2=rim_r * 0.30)
            if LOW: continue
            for i in range(8 if rim_r > 0.25 else 6):      # hand holes: dark recesses on the disc
                a = 2 * math.pi * i / (8 if rim_r > 0.25 else 6)
                self.cyl(f"{name}.hole", "x", (face + s * 0.012, y + rim_r * 0.68 * math.cos(a), r + rim_r * 0.68 * math.sin(a)),
                         rim_r * 0.11, 0.012, M["black"], seg=12)

def stripe_band(k, M, segs, z0, z1, half_w, t=0.004):
    for i, (y0, y1, hw) in enumerate(segs):
        k.sbox(f"stripe{i}", hw, hw + t, y0, y1, z0, z1, M["stripe"])


def door_seam(k, M, y, z0, z1, hw):
    # Mark the face for the atlas painter. No gap or thin coplanar strip.
    if not hasattr(k,"seams"): k.seams=[]
    k.seams.append((hw,y,z0,z1))


def grab_rail(k, M, x, y, z0, z1, r=0.016):
    if LOW: return
    for s in (1, -1):
        k.cyl("grab", "z", (s * x, y, (z0 + z1) / 2), r, z1 - z0, M["chrome"], seg=12)


# ======================================================================================================================
# trucks
# ======================================================================================================================
def build_pumper(coll, unit, M):

    k = Kit(unit, coll)
    U = "pumper"
    OAL = S(U, "oal"); BUMP = S(U, "bumper"); CAB = S(U, "cab_len"); CF_FA = S(U, "cf_fa"); WB = S(U, "wb")
    CABW = S(U, "cab_w"); BW = S(U, "body_w"); DW = S(U, "drip_w"); OAH = S(U, "oah"); ROOF = S(U, "cab_roof")
    RR = S(U, "raised_roof"); TOP = S(U, "body_top"); HB = S(U, "hose_bed"); PH = S(U, "pump_house")
    cf = BUMP; cb = cf + CAB; FA = cf + CF_FA; RA = FA + WB
    hc, hb, hd = CABW / 2, BW / 2, DW / 2
    rf = 0.5363                      # 385/65R22.5 radius (DERIVED)
    rr = 0.5378                      # 315/80R22.5 radius (ASSUMED)
    arch = 0.66
    # --- front bumper extension: chrome face, tread-plate deck, Q-style siren drum, air-horn bells
    k.box("bumper", -hc + 0.02, hc - 0.02, 0.0, cf - 0.01, 0.40, 0.72, M["chrome"], 0.03)
    k.box("bumper.deck", -hc + 0.06, hc - 0.06, 0.04, cf - 0.04, 0.72, 0.735, M["tread"])
    k.cyl("siren.dark","y",(-.55,.08,.86),.092,.028,M["plastic"],seg=28)
    k.cyl("siren", "y", (-0.55, 0.24, 0.86), 0.12, 0.30, M["chrome"], seg=28, bevel=0.01)
    for s in (1, -1):
        k.cyl("airhorn", "y", (s * 0.82, -0.004, 0.56), 0.085, 0.02, M["chrome"], seg=24)
        k.cyl("airhorn.in", "y", (s * 0.82, -0.010, 0.56), 0.06, 0.02, M["black"], seg=20)
    # --- cab: flat face, 10 in raised roof (UNVERIFIED), full-length doors
    k.prism("cab.upper", [(cf, 1.22), (cf, ROOF - RR - 0.05), (cf + 0.22, ROOF), (cb, ROOF), (cb, 1.22)],
            -hc, hc, M["red"], 0.04)
    k.box("cab.lower.f", -hc, hc, cf, FA - arch, 0.55, 1.22, M["red"], 0.03)
    k.box("cab.lower.r", -hc, hc, FA + arch, cb, 0.55, 1.22, M["red"], 0.03)
    k.box("cab.well", -0.76, 0.76, FA - arch, FA + arch, 0.80, 1.22, M["liner"])
    k.box("cab.arch.top", -hc, hc, FA - arch, FA + arch, 1.18, 1.24, M["red"])
    # windshield (two-piece), corner glass, forehead
    k.box("windshield", -1.10, -0.012, cf - 0.006, cf, 1.62, ROOF - RR - 0.09, M["glass"])
    k.box("windshield", 0.012, 1.10, cf - 0.006, cf, 1.62, ROOF - RR - 0.09, M["glass"])
    k.sbox("cornerglass", hc, hc + 0.004, cf + 0.03, cf + 0.30, 1.62, ROOF - RR - 0.09, M["glass"])
    # grille, headlamps, front warning
    k.box("grille", -0.55, 0.55, cf - 0.012, cf, 0.70, 1.40, M["black"])
    for i in range(6):
        z = 0.75 + i * 0.11
        k.box("grille.bar", -0.53, 0.53, cf - 0.018, cf - 0.012, z, z + 0.025, M["chrome"])
    k.sbox("headlamp.bezel", 0.62, 1.07, cf - 0.012, cf, 0.84, 1.14, M["chrome"])
    k.sbox("headlamp", 0.66, 0.84, cf - 0.018, cf - 0.012, 0.88, 1.10, M["lens_w"])
    k.sbox("headlamp2", 0.87, 1.03, cf - 0.018, cf - 0.012, 0.88, 1.10, M["lens_w"])
    for s in (-1,1):
        for y in (cf+.65,cf+1.66,cb-.25):
            k.box("marker",s*(hc-.039),s*(hc+.019),y-.07,y+.07,ROOF-.144,ROOF-.078,M["warn_a"],.012)
        for x in (.22,.56,.92):
            k.box("wiper",s*x,s*(x+.024),cf-.027,cf-.014,1.63,1.71,M["black"])
        k.box("wiper",s*.18,s*.987,cf-.027,cf-.013,1.716,1.74,M["black"])
        k.box("headlight.trim",s*.605,s*1.086,cf-.011,cf+.006,.812,1.168,M["black"],.01)
    k.box("warn.front.L", 0.64, 1.02, cf - 0.016, cf, 1.22, 1.38, M["warn_ra"])
    k.box("warn.front.R", -1.02, -0.64, cf - 0.016, cf, 1.22, 1.38, M["warn_rb"])
    k.box("stripe.front", -hc, hc, cf - 0.008, cf - 0.004, 1.44, 1.54, M["stripe"])
    # doors: front 40.25 in wide, rear 32.25 in (PLATFORM clear openings), windows, seams, steps, grab rails
    fd0, fd1 = cf + 0.33, cf + 0.33 + 40.25 * IN + 0.06
    rd1 = cb - 0.08; rd0 = rd1 - 32.25 * IN - 0.06
    for y in (fd0, fd1, rd0, rd1):
        door_seam(k, M, y, 0.50, ROOF - 0.05, hc)
    for a,b,n in ((fd0,fd1,"front"),(rd0,rd1,"rear")):
        k.sbox("inside."+n,hc,hc+.003,a,b,.55,2.78,M["liner"])
        k.sbox("seat."+n,hc+.003,hc+.006,a+.12,b-.1,.85,1.05,M["plastic"])
        k.sbox("skin."+n,hc+.006,hc+.037,a+.008,b-.008,.55,2.76 if n=="rear" else 2.66,M["red"],.014)
        k.sbox("stripe."+n,hc+.037,hc+.041,a+.008,b-.008,1.44,1.54,M["stripe"])
        k.sbox("trim."+n,hc+.037,hc+.04,a+.033,b-.033,1.59,ROOF-(.09 if n=="rear" else RR+.01),M["black"])
    k.sbox("win.front", hc+.04, hc+.046, fd0 + 0.06, fd1 - 0.06, 1.62, ROOF - RR - 0.04, M["glass"])
    k.sbox("win.rear", hc+.04, hc+.046, rd0 + 0.06, rd1 - 0.06, 1.62, ROOF - 0.12, M["glass"])
    for (a, b) in ((fd0, fd1), (rd0, rd1)):
        k.sbox("step1", hc - 0.30, hc + 0.02, a + 0.05, b - 0.05, 0.40, 0.45, M["tread"])
        k.sbox("handle", hc+.037, hc+.07, b - 0.20, b - 0.08, 1.30, 1.33, M["chrome"])
    grab_rail(k, M, hc + 0.03, fd0 - 0.06, 0.70, 2.30)
    grab_rail(k, M, hc + 0.03, rd1 + 0.04, 0.70, 2.40)


    # mirrors: 8 x 19 in heads (PLATFORM), tips at the 114 in cap (PLATFORM ref)
    tip = S(U, "mirror_span") / 2
    for s in (1, -1):
        k.box("mirror.head", s * (tip - 0.203), s * tip, cf + 0.30, cf + 0.36, 1.86, 1.86 + 19 * IN, M["black"], 0.01)
        k.box("mirror.cvx", s * (tip - 0.16), s * (tip - 0.01), cf + 0.30, cf + 0.36, 1.66, 1.82, M["black"], 0.01)
        for z in (1.90, 2.28):
            k.box("mirror.arm", s * hc, s * (tip - 0.18), cf + 0.32, cf + 0.34, z, z + 0.02, M["chrome"])
    # light bar on the raised roof
    k.box("lightbar.base", -.6985, .6985, cf + 0.25, cf + 0.58, ROOF, ROOF + 0.03, M["black"])
    k.box("lightbar.L", 0.22, .6985, cf + 0.27, cf + 0.56, ROOF + 0.03, OAH, M["warn_ra"], 0.01)
    k.box("lightbar.C", -.205, .205, cf + 0.27, cf + 0.56, ROOF + 0.03, OAH, M["warn_w"], 0.01)
    k.box("lightbar.R", -.6985, -.22, cf + 0.27, cf + 0.56, ROOF + 0.03, OAH, M["warn_rb"], 0.01)
    # --- pump house (about 52 in): side-mount panel on the driver's side, cross-lays above
    p0, p1 = cb + 0.02, cb + 0.02 + PH
    k.box("pumphouse", -hb, hb, p0, p1, 0.55, TOP, M["red"], 0.02)
    k.box("pumppanel", hb, hb + 0.01, p0 + 0.05, p1 - 0.05, 0.62, TOP - 0.06, M["alu"])
    for i in range(4):
        for j in range(2):
            k.cyl("gauge", "x", (hb + 0.012, p0 + 0.22 + i * 0.26, 1.85 + j * 0.22), 0.055, 0.02, M["black"], seg=20)
            k.cyl("gauge.ring", "x", (hb + 0.010, p0 + 0.22 + i * 0.26, 1.85 + j * 0.22), 0.066, 0.012, M["chrome"], seg=20)
    for i in range(3):
        k.cyl("discharge", "x", (hb + 0.05, p0 + 0.28 + i * 0.36, 1.00), 0.065, 0.09, M["chrome"], seg=20, bevel=0.008)
    for i in range(2):
        k.cyl("discharge.o", "x", (-hb - 0.05, p0 + 0.40 + i * 0.50, 1.00), 0.065, 0.09, M["chrome"], seg=20, bevel=0.008)
    for s in (1,-1):
        for y in (p0+.19,p1-.17):
            k.box("shoulder",s*hb,s*(hb+.026),y-.106,y+.106,TOP-.23,TOP-.114,M["warn_ra"])
    for y in (p0+.215,p0+.48,p0+.74,p0+1.0):
        for z in (1.85,2.07):
            k.cyl("dial","x",(hb+.025,y,z),.043,.01,M["stripe"],16)
        for j,col in enumerate(("warn_ra","warn_a","teal")):
            k.cyl("valve","x",(hb+.044,y,1.195+j*.105),.038,.072,M[col],12)
    k.box("crosslay1", -hb + 0.05, hb - 0.05, p0 + 0.10, p0 + 0.58, TOP, TOP + 0.20, M["hose_y"], 0.04)
    k.box("crosslay2", -hb + 0.05, hb - 0.05, p0 + 0.66, p1 - 0.12, TOP, TOP + 0.20, M["hose_r"], 0.04)
    # --- body: L1 / L2 over-wheel / L3 roll-ups (PLATFORM ref sizes), rub and drip rails
    b0 = p1 + 0.02; be = OAL - 0.30
    k.box("body.upper", -hb, hb, b0, be, 1.25, TOP, M["red"], 0.02)
    k.box("body.lower.f", -hb, hb, b0, RA - arch, 0.62, 1.25, M["red"], 0.02)
    k.box("body.lower.r", -hb, hb, RA + arch, be, 0.62, 1.25, M["red"], 0.02)
    k.box("body.well", -0.56, 0.56, RA - arch, RA + arch, 0.80, 1.25, M["liner"])
    for a,b in ((b0,RA-arch),(RA+arch,be)):
        k.sbox("rubrail", hb, hd, a, b, 0.62, 0.67, M["alu"])
    for a,b,hw,z in ((FA-arch,FA+arch,hc,1.164),(RA-arch,RA+arch,hb,1.224)):
        k.sbox("fender.lip",hw-.016,hw+.056,a,b,z,z+.062,M["alu"],.014)
        for y in (a,b):
            k.sbox("fender.wall",hw-.016,hw+.056,y-.025,y+.025,.62,z,M["alu"],.01)
    k.sbox("driprail", hb, hd, p0, be, TOP - 0.03, TOP, M["alu"])
    W1, W2, W3 = 32.25 * IN, 68.0 * IN, 44.25 * IN
    H68, H43 = 68.0 * IN, 43.0 * IN
    l2a = RA - W2 / 2; l2b = RA + W2 / 2
    l1b = l2a - 0.05; l1a = l1b - W1
    l3a = l2b + 0.05; l3b = l3a + W3
    for (a, b, z0, z1) in ((l1a, l1b, 0.68, 0.68 + H68), (l2a, l2b, 1.30, 1.30 + H43), (l3a, l3b, 0.68, 0.68 + H68)):
        k.sbox("locker", hb, hb+.003,a,b,z0,min(z1,TOP-.05),M["liner"])
        for z in (z0+.19,z0+.65):
            k.sbox("tray",hb+.003,hb+.006,a+.02,b-.02,z,z+.035,M["chrome"])
            for i in range(3):
                k.sbox("pack",hb+.003,hb+.006,a+.06+i*.23,a+.25+i*.23,z+.04,z+.28,M[("hose_y","red","teal")[i]])
        k.sbox("rollup",hb+.008,hb+.024,a,b,z0,min(z1,TOP-.05),M["rollup"])
        k.sbox("pull",hb+.025,hb+.048,a+.08,b-.08,z0,z0+.059,M["black"])
        k.sbox("rollup.frame", hb, hb + 0.006, a - 0.025, b + 0.025, z0 - 0.025, z0, M["alu"])
    # hose bed: low centre bed with hard covers (top at the 72 in limit), outer compartment towers to TOP
    hbz = min(HB, 1.80)
    k.box("hosebed.covers", -0.62, 0.62, l2a, be - 0.02, TOP - 0.02, TOP + 0.01, M["tread"])
    k.box("lighttower", -0.40, 0.40, b0 + 0.10, b0 + 0.75, TOP, TOP + 0.15, M["plastic"], 0.02)
    k.box("lighttower.lens", -0.36, 0.36, b0 + 0.08, b0 + 0.10, TOP + 0.03, TOP + 0.13, M["warn_w"])
    # rear: tailboard, B1 compartment, chevrons, ladder storage, rear access ladder, lights
    k.box("tailboard", -hb + 0.05, hb - 0.05, be, OAL, 0.46, 0.60, M["tread"], 0.01)
    B1w, B1h = 36.0 * IN, 36.875 * IN
    k.box("locker.back", -B1w/2,B1w/2,be,be+.003,.70,.70+B1h,M["liner"])
    k.box("B1", -B1w / 2, B1w / 2, be+.004, be + 0.018, 0.70, 0.70 + B1h, M["rollup"])
    k.box("chevron.mid",-.46,.46,be+.012,be+.016,1.89,2.235,M["chev_l"])
    k.box("ladderbay", -B1w / 2, B1w / 2, be, be + 0.008, 0.70 + B1h + 0.04, hbz, M["black"])
    for i in range(3):
        z = 0.70 + B1h + 0.10 + i * 0.07
        k.box("ladder.end", -0.35, 0.35, be, be + 0.012, z, z + 0.03, M["alu"])
    k.box("chevron.L", B1w / 2 + 0.006, hb, be, be + 0.006, 0.63, TOP - 0.23, M["chev_l"])
    k.box("chevron.R", -hb, -B1w / 2 - 0.006, be, be + 0.006, 0.63, TOP - 0.23, M["chev_r"])
    k.box("warn.rear.L", hb - 0.20, hb - 0.02, be, be + 0.012, TOP - 0.22, TOP - 0.05, M["warn_ra"])
    k.box("warn.rear.R", -hb + 0.02, -hb + 0.20, be, be + 0.012, TOP - 0.22, TOP - 0.05, M["warn_rb"])
    k.box("trafficadvisor", -0.55, 0.55, be, be + 0.012, TOP - 0.18, TOP - 0.08, M["warn_a"])
    k.sbox("tail", hb - 0.22, hb - 0.04, be, be + 0.012, 0.74, 0.96, M["tail"])
    for z in [0.75 + i * 0.30 for i in range(6)]:   # rear stainless access ladder (PLATFORM), driver's side
        k.box("rearladder.rung", hb - 0.36, hb - 0.10, be + 0.10, be + 0.12, z, z + 0.025, M["chrome"])
    for x in (hb - 0.36, hb - 0.10):
        k.box("rearladder.rail", x - 0.012, x + 0.012, be + 0.08, be + 0.12, 0.70, TOP + 0.20, M["chrome"])
    grab_rail(k, M, hb - 0.10, OAL - 0.05, 0.80, 2.00)

    # stripe (white reflective) along cab, pump house, body
    stripe_band(k, M, [(cf + 0.02, fd0, hc), (fd1,rd0,hc), (rd1,cb,hc), (p0,p1,hb+.01)], 1.44, 1.54, hb)
    # chassis: frame, wheels (single front 385/65R22.5, dual rear), mud flaps
    k.box("frame", -0.44, 0.44, cf + 0.2, be, 0.48, 0.80, M["black"])
    k.wheel("wheel.f", FA, rf, 0.385, hc - 0.02 - 0.1925, 0.286, M)
    k.wheel("wheel.r", RA, rr, 0.315, hb - 0.015 - 0.1575, 0.286, M, dual=True)
    k.sbox("mudflap", 0.65, hb - 0.01, RA + arch + 0.01, RA + arch + 0.02, 0.22, 0.80, M["black"])
    # Two identical lift cranks, rigid ladder carrier, telescoping hydraulic struts
    for j,y in enumerate((5.96,8.96)):
        k.cyl("arm"+str(j),"y",(-1.29,y,2.235),.069,.12,M["black"],16)
        k.box("arm"+str(j),-1.33,-1.25,y-.04,y+.04,2.235,2.86572034,M["hose_y"],.02)
        k.cyl("arm"+str(j),"y",(-1.29,y,2.86572034),.078,.14,M["chrome"],16)
        k.box("follow"+str(j),-1.38,-1.324,y-.03,y+.03,2.075,2.70572034,M["plastic"],.012)
        k.cyl("follow"+str(j),"y",(-1.352,y,2.075),.049,.11,M["chrome"],16)
        k.box("ladder",-1.398,-1.26,y-.037,y+.037,2.625,2.90,M["hose_y"],.012)
        k.cyl("jack"+str(j),"z",(-1.29,y+.09,2.09),.039,.87,M["chrome"],12)
    for level in (2.68,2.98):
        k.box("ladder",-1.415,-1.323,5.31,9.653,level-.037,level+.037,M["alu"],.012)
        for a in (5.31,9.493):
            k.box("ladder",-1.423,-1.32,a,a+.16,level-.04,level+.04,M["hose_y"])
    for j in range(16):
        k.cyl("ladder","z",(-1.37,5.435+.27*j,2.82),.022,.26,M["chrome"],10)
    k.cyl("turret","z",(0,5.70,2.72),.19,.26,M["black"],20)
    k.cyl("turret","z",(0,5.70,2.86),.115,.19,M["red"],20)
    k.cyl("nozzle","y",(0,5.94,2.938),.075,.54,M["red"],20)
    k.cyl("nozzle","y",(0,6.235,2.938),.106,.22,M["black"],20)
    k.cyl("nozzle","y",(0,6.358,2.938),.083,.036,M["hose_y"],20)
    k.box("engine",-.54,.54,1.19,3.60,.72,1.18,M["plastic"],.06)
    for j in range(8):
        k.box("engine.fin",-.5,.5,1.42+j*.24,1.51+j*.24,1.16,1.22,M["alu"],.01)
    for side in (-1,1):
        k.cyl("ram","z",(side*.61,3.62,.815),.065,.51,M["chrome"],12)
    return k


def build_hazmat(coll, unit, M):

    k = Kit(unit, coll)
    U = "hazmat"
    OAL = S(U, "oal"); OAH = S(U, "oah"); WB = S(U, "wb"); BA = S(U, "ba"); TS = S(U, "tandem"); FABOC = S(U, "fa_boc")
    BL = S(U, "body_len"); BW = S(U, "body_w"); DW = S(U, "drip_w"); ROOF = S(U, "cab_roof"); HOOD = S(U, "hood_top")
    BR = S(U, "body_roof"); BF = S(U, "body_floor"); CW = S(U, "cab_w")
    FA = BA; TC = BA + WB; R1, R2 = TC - TS / 2, TC + TS / 2; BOC = FA + FABOC; B0 = OAL - BL
    hb, hd, hc = BW / 2, DW / 2, CW / 2
    rf, wf = 0.562, 0.425            # 425/65R22.5 (PLATFORM size, DERIVED diameter)
    rr_, wr = 0.527, 0.279           # 11R22.5 (PLATFORM size, ASSUMED diameter)
    xf = S(U, "kpi") / 2             # wheel centre near the kingpin line (track NOT FOUND, ASSUMED)
    # bumper, grille, hood, fenders, headlamps
    k.box("bumper", -1.20, 1.20, 0.0, 0.26, 0.40, 0.80, M["chrome"], 0.04)
    k.box("grille.surround", -0.56, 0.56, 0.26, 0.34, 0.80, HOOD - 0.02, M["chrome"], 0.02)
    k.box("grille.mesh", -0.48, 0.48, 0.255, 0.27, 0.86, HOOD - 0.10, M["black"])
    for i in range(7):
        z = 0.90 + i * (HOOD - 1.04) / 6
        k.box("grille.bar", -0.48, 0.48, 0.25, 0.258, z, z + 0.02, M["chrome"])
    hood_end = BOC - 1.40
    k.prism("hood", [(0.30, 0.86), (0.30, HOOD - 0.06), (0.50, HOOD - 0.02), (hood_end, HOOD + 0.06), (hood_end, 0.86)], -0.60, 0.60, M["red"], 0.06)
    for s in (1, -1):
        k.prism("fender", [(0.42, 1.16), (0.55, 1.30), (hood_end, 1.36), (hood_end + 0.05, 1.16)], s * 0.60, s * 1.17, M["red"], 0.05)
        k.box("headlamp", s * 0.72, s * 1.06, 0.43, 0.47, 1.12, 1.26, M["lens_w"], 0.01)
        k.box("turn", s * 0.98, s * 1.12, 0.44, 0.48, 1.14, 1.24, M["warn_a"])
    k.box("fender.well", -0.66, 0.66, FA - 0.68, FA + 0.62, 0.70, 1.16, M["liner"])
    k.box("warn.grille.L", 0.40, 0.54, 0.24, 0.26, 0.55, 0.70, M["warn_ra"])
    k.box("warn.grille.R", -0.54, -0.40, 0.24, 0.26, 0.55, 0.70, M["warn_rb"])
    # cab: raked windshield, 2 doors, steps, grab handles, aero mirrors, roof light bar
    c0 = hood_end
    rake = 0.34
    k.prism("cab", [(c0, 1.05), (c0, HOOD + 0.10), (c0 + rake, ROOF), (BOC, ROOF), (BOC, 1.05)], -hc, hc, M["red"], 0.05)
    e0, e1 = (c0, HOOD + 0.10), (c0 + rake, ROOF)
    zb, zt = HOOD + 0.18, ROOF - 0.10
    yb, yt = on_line(e0, e1, zb), on_line(e0, e1, zt)
    k.slab("windshield", [(-0.96, yb, zb), (0.96, yb, zb), (0.96, yt, zt), (-0.96, yt, zt)], M["glass"], 0.006)
    for s in (1, -1):
        x = s * (hc + 0.004)
        k.slab("sidewin", [(x, c0 + 0.12, HOOD + 0.20), (x, BOC - 0.12, HOOD + 0.20), (x, BOC - 0.12, ROOF - 0.12),
                           (x, c0 + rake + 0.02, ROOF - 0.12)], M["glass"], 0.004 * s)
    for y in (c0 + 0.08, BOC - 0.06):
        door_seam(k, M, y, 1.05, ROOF - 0.05, hc)
    for z in (0.58, 0.90):                       # two cab steps per door (PLATFORM)
        k.sbox("cabstep", hc - 0.25, hc + 0.03, c0 + 0.32, BOC - 0.12, z, z + 0.05, M["tread"])
    grab_rail(k, M, hc + 0.035, BOC + 0.04, 1.00, 2.40)
    grab_rail(k, M, hc + 0.035, c0 + 0.02, 1.40, 2.30)
    tip = S(U, "mirror_span") / 2
    for s in (1, -1):
        k.box("mirror.head", s * (tip - 6.5 * IN), s * tip, c0 + 0.10, c0 + 0.16, 1.95, 1.95 + 14 * IN, M["black"], 0.01)
        k.box("mirror.cvx", s * (tip - 6.5 * IN), s * tip, c0 + 0.10, c0 + 0.16, 1.78, 1.78 + 6 * IN, M["black"], 0.01)
        k.box("mirror.arm", s * hc, s * (tip - 0.10), c0 + 0.12, c0 + 0.14, 2.20, 2.22, M["chrome"])
        k.box("mirror.arm2", s * hc, s * (tip - 0.10), c0 + 0.12, c0 + 0.14, 1.80, 1.82, M["chrome"])


    k.box("lightbar.base", -0.90, 0.90, c0 + rake + 0.05, c0 + rake + 0.33, ROOF, ROOF + 0.025, M["black"])
    k.box("lightbar.L", 0.30, 0.90, c0 + rake + 0.07, c0 + rake + 0.31, ROOF + 0.025, ROOF + 0.11, M["warn_ra"], 0.01)
    k.box("lightbar.C", -0.28, 0.28, c0 + rake + 0.07, c0 + rake + 0.31, ROOF + 0.025, ROOF + 0.11, M["warn_w"], 0.01)
    k.box("lightbar.R", -0.90, -0.30, c0 + rake + 0.07, c0 + rake + 0.31, ROOF + 0.025, ROOF + 0.11, M["warn_rb"], 0.01)
    # behind the cab: exhaust stack, fuel tank, battery box
    k.cyl("exhaust", "z", (-0.80, BOC + 0.12, 2.05), 0.065, 2.10, M["chrome"], seg=20)
    k.cyl("exhaust.shield", "z", (-0.80, BOC + 0.12, 2.10), 0.085, 0.90, M["chrome"], seg=20)
    k.cyl("fueltank", "y", (0.92, BOC + 0.40, 0.78), 0.30, 0.68, M["chrome"], seg=28, bevel=0.03)
    k.box("batterybox", -1.15, -0.65, BOC + 0.12, B0 - 0.10, 0.50, 1.00, M["alu"], 0.02)
    # walk-in body: below-frame roll-ups, above-frame roll-ups, walk-in door, slide-out outlines, drip rails
    k.box("body.upper", -hb, hb, B0, OAL, 1.25, BR, M["red"], 0.03)
    k.box("body.lower.f", -hb, hb, B0, R1 - 0.68, BF, 1.25, M["red"], 0.02)
    k.box("body.lower.r", -hb, hb, R2 + 0.68, OAL, BF, 1.25, M["red"], 0.02)
    k.box("body.well", -0.62, 0.62, R1 - 0.68, R2 + 0.68, 0.75, 1.25, M["liner"])
    k.sbox("driprail", hb, hd, B0, OAL, BR - 0.05, BR, M["alu"])
    for a,b in ((B0,R1-.68),(R2+.68,OAL)):
        k.sbox("rubrail",hb,hb+.02,a,b,BF,BF+.05,M["alu"])
    low = [(B0 + 0.08, (B0 + R1 - 0.68) / 2 - 0.03), ((B0 + R1 - 0.68) / 2 + 0.03, R1 - 0.76), (R2 + 0.76, OAL - 0.10)]
    for (a, b) in low:
        k.sbox("rollup.low", hb, hb + 0.008, a, b, BF + 0.07, 1.20, M["rollup"])
    up_d = [(B0 + 0.08, B0 + 2.40), (B0 + 4.45, R2 + 0.60), (R2 + 0.66, OAL - 0.10)]
    for (a, b) in up_d:
        k.box("rollup.up.d", hb, hb + 0.008, a, b, 1.32, BR - 0.45, M["rollup"])
    wd0 = B0 + 3.40
    up_c = [(B0 + 0.08, B0 + 1.65), (B0 + 1.70, wd0 - 0.05), (wd0 + 0.95, OAL - 4.85)]
    for (a, b) in up_c:
        k.box("rollup.up.c", -hb - 0.008, -hb, a, b, 1.32, BR - 0.45, M["rollup"])
    k.box("walkin.door", -hb - 0.010, -hb, wd0, wd0 + 0.90, 1.28, BR - 0.40, M["alu"], 0.005)
    k.box("walkin.win", -hb - 0.014, -hb - 0.010, wd0 + 0.20, wd0 + 0.70, 2.30, 2.80, M["glass"])
    for z in (0.45, 0.85):
        k.box("walkin.step", -hb - 0.30, -hb, wd0 + 0.10, wd0 + 0.80, z, z + 0.04, M["tread"])
    grab_rail(k, M, hb + 0.03, wd0 - 0.05, 1.10, 2.60)
    for (a, b, s) in ((OAL - 4.80, OAL - 2.60, -1), (OAL - 2.50, OAL - 0.30, -1), (B0 + 2.45, B0 + 4.40, 1)):
        x0, x1 = sorted((s * hb, s * (hb + 0.006)))
        k.box("slideout.face", s*(hb-.88), s*(hb+.015), a, b, 1.34, BR - 0.40, M["red"], 0.004)
        for (ya, yb_, za, zb_) in ((a, b, BR - 0.42, BR - 0.38), (a, b, 1.30, 1.34), (a, a + 0.04, 1.30, BR - 0.38), (b - 0.04, b, 1.30, BR - 0.38)):
            k.box("slideout.seal", x0 - 0.014, x1 + 0.014, ya, yb_, za, zb_, M["black"])


    # roof: light tower, telescoping camera mast cap (OAH), weather station, rails, walkway
    k.box("lighttower", -0.45, 0.45, B0 + 0.30, B0 + 1.10, BR, BR + 0.22, M["plastic"], 0.02)
    k.box("lighttower.lens", -0.40, 0.40, B0 + 0.28, B0 + 0.30, BR + 0.04, BR + 0.18, M["warn_w"])
    for i in range(4):
        # Telescoping sleeves nest under a fixed roof collar.
        k.cyl("mast"+str(i),"z",(.70,OAL-1.2,BR+.15),.13-.019*i,.30,M["alu" if i%2 else "plastic"],seg=20)
    k.box("mast.cam",.58,.82,OAL-1.32,OAL-1.08,OAH-.18,OAH,M["glass"],.02)
    k.cyl("mast.cam", "z", (0.70, OAL - 1.20, OAH - 0.05), 0.10, 0.10, M["black"], seg=20)
    k.box("weather", -0.75, -0.55, OAL - 2.10, OAL - 1.90, BR, BR + 0.20, M["plastic"])
    k.cyl("weather.vane", "z", (-0.65, OAL - 2.00, BR + 0.26), 0.05, 0.10, M["alu"], seg=12)
    for s in (1, -1):
        k.cyl("roofrail", "y", (s * (hb - 0.08), (B0 + OAL) / 2, BR + 0.10), 0.018, BL - 0.6, M["chrome"], seg=12)
    k.box("walkway", -0.30, 0.30, B0 + 1.20, OAL - 0.40, BR, BR + 0.012, M["tread"])
    # rear: roll-up, chevrons, lights, roof ladder, step
    k.box("rear.rollup", -0.72, 0.72, OAL, OAL + 0.008, BF + 0.10, BR - 0.40, M["rollup"])
    k.box("chevron.L", 0.76, hb, OAL, OAL + 0.006, BF + 0.10, 2.40, M["chev_l"])
    k.box("chevron.R", -hb, -0.76, OAL, OAL + 0.006, BF + 0.10, 2.40, M["chev_r"])
    k.box("warn.rear.L", hb - 0.22, hb - 0.03, OAL, OAL + 0.012, BR - 0.32, BR - 0.12, M["warn_ra"])
    k.box("warn.rear.R", -hb + 0.03, -hb + 0.22, OAL, OAL + 0.012, BR - 0.32, BR - 0.12, M["warn_rb"])
    k.box("trafficadvisor", -0.60, 0.60, OAL, OAL + 0.012, BR - 0.34, BR - 0.24, M["warn_a"])
    k.sbox("tail", hb - 0.24, hb - 0.04, OAL, OAL + 0.012, 0.80, 1.05, M["tail"])
    for z in [1.0 + i * 0.30 for i in range(9)]:
        k.box("roofladder.rung", 0.82, 1.08, OAL + 0.06, OAL + 0.08, z, z + 0.025, M["chrome"])
    for x in (0.82, 1.08):
        k.box("roofladder.rail", x - 0.012, x + 0.012, OAL + 0.02, OAL + 0.08, 0.95, BR + 0.25, M["chrome"])
    k.box("rearstep", -1.0, 1.0, OAL - 0.45, OAL - 0.02, 0.40, 0.48, M["tread"])

    stripe_band(k, M, [(0.50, hood_end, 1.17), (c0, BOC, hc), (B0, OAL, hb + 0.009)], 1.36, 1.48, hb)
    # chassis: frame, front 425/65R22.5, 6x4 tandem duals 11R22.5 (8 rear tyres), mud flaps
    k.box("frame", -0.44, 0.44, 0.40, OAL - 0.30, 0.52, 0.86, M["black"])
    k.wheel("wheel.f", FA, rf, wf, xf, 0.286, M)
    k.wheel("wheel.r1", R1, rr_, wr, hb - 0.03 - wr / 2, 0.286, M, dual=True)
    k.wheel("wheel.r2", R2, rr_, wr, hb - 0.03 - wr / 2, 0.286, M, dual=True)
    k.sbox("mudflap", 0.65, hb - 0.01, R2 + 0.70, R2 + 0.71, 0.22, 0.86, M["black"])
    return k


def build_ambulance(coll, unit, M):

    k = Kit(unit, coll)
    U = "ambulance"
    OAL = S(U, "oal"); OAH = S(U, "oah"); ML = S(U, "module_len"); MW = S(U, "module_w"); WB = S(U, "wb"); FO = S(U, "fo")
    BBC = S(U, "bbc"); CW = S(U, "cab_w"); TR = S(U, "track_f"); ROOF = S(U, "cab_roof")
    FA = FO; RA = FO + WB; m0 = OAL - ML; me_ = OAL - 0.14
    hc, hm = CW / 2, MW / 2
    r, w = 0.372, 0.225                 # LT225/75R16E (PLATFORM size, DERIVED diameter)
    # nose: bumper, grille, headlamps, hood
    k.box("bumper", -hc + 0.03, hc - 0.03, 0.0, 0.20, 0.32, 0.56, M["plastic"], 0.04)
    k.box("valance",-hc+.05,hc-.05,.031,.145,.535,.641,M["chrome"],.022)
    k.sbox("foglight",.64,.845,-.005,.018,.41,.49,M["lens_w"],.012)
    nose_end = BBC - 1.30
    k.prism("nose.upper", [(0.12, 0.80), (0.14, 1.00), (0.40, 1.12), (nose_end, 1.22), (nose_end, 0.80)], -hc + 0.02, hc - 0.02, M["white"], 0.07)
    k.box("nose.lower", -hc + 0.02, hc - 0.02, 0.12, FA - 0.43, 0.42, 0.80, M["white"], 0.04)
    k.box("nose.well", -0.72, 0.72, FA - 0.43, FA + 0.43, 0.55, 0.80, M["liner"])
    k.box("grille", -0.60, 0.60, 0.11, 0.14, 0.62, 0.95, M["black"])
    for i in range(3):
        k.box("grille.bar", -0.58, 0.58, 0.105, 0.112, 0.68 + i * 0.10, 0.70 + i * 0.10, M["chrome"])
    k.sbox("bezels",.61,.951,.069,.145,.623,.967,M["black"],.028)
    k.sbox("headlamp",.635,.922,.054,.079,.724,.932,M["lens_w"],.012)
    k.sbox("turn",.635,.922,.054,.081,.656,.708,M["warn_a"])
    k.sbox("bumper.trim",.646,.925,.035,.072,.55,.59,M["alu"])
    k.sbox("sideblinker",.975,1.0,.273,.536,.915,.972,M["warn_a"],.012)
    k.box("warn.grille.L", 0.25, 0.45, 0.104, 0.11, 0.85, 0.92, M["warn_ra"])
    k.box("warn.grille.R", -0.45, -0.25, 0.104, 0.11, 0.85, 0.92, M["warn_rb"])
    # cab: raked windshield, doors, mirrors
    k.prism("cab", [(nose_end, 0.80), (nose_end, 1.22), (nose_end + 0.55, ROOF - 0.04), (nose_end + 0.70, ROOF), (BBC, ROOF), (BBC, 0.80)],
            -hc, hc, M["white"], 0.06)
    k.box("cab.lower", -hc, hc, FA + 0.43, BBC, 0.45, 0.80, M["white"], 0.03)
    e0, e1 = (nose_end, 1.22), (nose_end + 0.55, ROOF - 0.04)
    yb, yt = on_line(e0, e1, 1.27), on_line(e0, e1, ROOF - 0.09)
    k.slab("windshield", [(-0.90, yb, 1.27), (0.90, yb, 1.27), (0.88, yt, ROOF - 0.09), (-0.88, yt, ROOF - 0.09)], M["glass"], 0.006)
    for s in (1, -1):
        x = s * (hc + 0.004)
        k.slab("sidewin", [(x, nose_end + 0.12, 1.30), (x, BBC - 0.20, 1.30), (x, BBC - 0.20, ROOF - 0.10), (x, nose_end + 0.62, ROOF - 0.10)],
               M["glass"], 0.004 * s)
        k.box("mirror.head", s * (hc + 0.10), s * (hc + 0.30), nose_end + 0.18, nose_end + 0.24, 1.40, 1.82, M["black"], 0.01)
        for z in (1.45, 1.75):
            k.box("mirror.arm", s * hc, s * (hc + 0.12), nose_end + 0.20, nose_end + 0.22, z, z + 0.02, M["chrome"])
    for y in (nose_end + 0.06, BBC - 0.10):
        door_seam(k, M, y, 0.50, ROOF - 0.05, hc)
    k.sbox("handle", hc, hc + 0.02, BBC - 0.30, BBC - 0.18, 1.12, 1.15, M["chrome"])


    # module: box (164 in x 88 in), compartments, side entry, rear doors, warning heads
    mz0 = 0.80
    # Shell with a real loading aperture, floor, side lockers and recessed entry
    k.box("ceiling",-hm,hm,m0,me_,2.245,OAH-.05,M["white"],.025)
    k.box("floor",-hm,hm,m0,me_,.54,.756,M["tread"])
    k.box("bulkhead",-hm,hm,m0,m0+.12,.61,2.25,M["white"])
    k.box("wall",hm-.075,hm,m0,me_,.6,2.25,M["white"])
    k.box("wall",-hm,-hm+.075,m0+1.05,me_,.6,2.25,M["white"])
    k.box("inside",-hm+.08,-.75,m0+1.08,me_-.11,.63,1.04,M["glass"],.025)
    for j in range(5):
        a=m0+.18+j*.745
        k.box("store",.70,hm-.06,a,a+.727,1.46,2.18,M["alu"],.02)
        k.box("door",.685,.7,a+.04,a+.687,1.53,2.1,M["plastic"])
        k.box("latch",.665,.69,a+.25,a+.48,1.56,1.593,M["chrome"])
    k.box("bench",.55,hm-.08,m0+.15,me_-.14,.63,1.02,M["plastic"])
    k.box("bench.cushion",.53,hm-.08,m0+.15,me_-.14,1.02,1.11,M["teal"],.025)
    for side in (-1,1):
        k.box("ceiling.strip",side*.56,side*.68,m0+.24,me_-.1,2.215,2.25,M["lens_w"])
        k.box("jamb",side*(hm-.067),side*hm,me_-.08,me_,.61,2.25,M["white"])
        k.box("reardoor.skin",side*.012,side*(hm-.06),me_-.04,me_,.6,2.24,M["white"])
        k.box("reardoor.trim",side*.16,side*(hm-.18),me_+.004,me_+.008,1.51,2.09,M["black"])
        k.box("reardoor.latch",side*.08,side*.125,me_+.009,me_+.038,1.14,1.39,M["black"],.012)
        k.box("reardoor.inner",side*.10,side*.92,me_-.05,me_-.04,.74,1.41,M["plastic"])
        k.box("reardoor.innerwin",side*.2,side*(hm-.22),me_-.05,me_-.04,1.55,2.05,M["glass"])
        for z in (.76,1.38,1.99):
            k.box("hinge",side*1.01,side*1.182,me_+.014,me_+.06,z-.039,z+.039,M["chrome"])
            k.cyl("hinge","z",(side*1.182,me_+.06,z),.026,.14,M["chrome"],12)
    k.box("sideentry.inner",-hm,-hm+.044,m0+.15,m0+1.05,.6,2.25,M["white"])
    k.cyl("strut","y",(-.96,m0+.44,2.193),.018,.48,M["chrome"],12)
    k.box("sideentry.grip",-hm-.035,-hm,m0+.86,m0+.96,1.38,1.43,M["black"])
    k.sbox("lettering",hm+.0065,hm+.010,m0+1.20,me_-.24,1.802,2.135,M["white"])
    k.box("module.roof", -hm + 0.04, hm - 0.04, m0 + 0.04, me_ - 0.04, OAH - 0.05, OAH, M["white"], 0.02)
    k.sbox("marker.light",hm+.01,hm+.025,me_-.21,me_-.085,.68,.734,M["warn_a"])
    k.box("module.skirt.f", -hm, hm, m0, RA - 0.47, 0.52, .61, M["white"], 0.02)
    k.box("module.skirt.r", -hm, hm, RA + 0.47, me_, 0.52, .61, M["white"], 0.02)
    k.sbox("arch",hm-.01,hm+.022,RA-.476,RA+.476,.755,.805,M["alu"],.012)
    for y in (RA-.47,RA+.47):
        k.sbox("arch",hm-.01,hm+.022,y-.026,y+.026,.49,.80,M["alu"],.012)
    k.box("module.well", -0.54, 0.54, RA - 0.47, RA + 0.47, 0.56, .61, M["liner"])
    for (a, b, z0, z1) in ((m0 + 0.12, m0 + 0.82, 0.62, 2.20), (m0 + 0.88, RA - 0.52, 0.62, 1.75), (RA + 0.52, me_ - 0.12, 0.62, 1.65)):
        k.box("comp.d", hm, hm + 0.006, a, b, z0, z1, M["alu"], 0.004)
    k.box("sideentry", -hm - 0.006, -hm, m0 + 0.15, m0 + 1.05, 0.60, 2.25, M["white"], 0.004)
    k.box("sideentry.win", -hm - 0.010, -hm - 0.006, m0 + 0.30, m0 + 0.90, 1.55, 2.05, M["glass"])
    k.box("comp.c", -hm - 0.006, -hm, RA + 0.52, me_ - 0.12, 0.62, 1.65, M["alu"], 0.004)
    for (a, b, s) in ((m0 + 0.10, m0 + 1.10, -1), (RA + 0.50, me_ - 0.10, -1)):
        door_seam(k, M, a, 0.60, 2.25, hm)
    k.box("reardoor.L", 0.02, hm - 0.06, me_, me_ + 0.006, 0.60, OAH - 0.30, M["white"], 0.004)
    k.box("reardoor.R", -hm + 0.06, -0.02, me_, me_ + 0.006, 0.60, OAH - 0.30, M["white"], 0.004)
    k.sbox("reardoor.win", 0.20, hm - 0.22, me_ + 0.006, me_ + 0.010, 1.55, 2.05, M["glass"])
    k.box("chevron.L", 0.04, hm - 0.08, me_ + 0.006, me_ + 0.010, 0.62, 1.05, M["chev_l"])
    k.box("chevron.R", -hm + 0.08, -0.04, me_ + 0.006, me_ + 0.010, 0.62, 1.05, M["chev_r"])
    k.box("rearstep", -0.85, 0.85, me_, OAL, 0.40, 0.52, M["tread"], 0.01)
    k.box("header.L", 0.40, hm - 0.05, m0 - 0.012, m0, OAH - 0.24, OAH - 0.08, M["warn_ra"])
    k.box("header.C", -0.36, 0.36, m0 - 0.012, m0, OAH - 0.24, OAH - 0.08, M["warn_w"])
    k.box("header.R", -hm + 0.05, -0.40, m0 - 0.012, m0, OAH - 0.24, OAH - 0.08, M["warn_rb"])
    for s, mm in ((1, M["warn_ra"]), (-1, M["warn_rb"])):
        k.box("warn.side.f", s * hm, s * (hm + 0.012), m0 + 0.05, m0 + 0.30, OAH - 0.24, OAH - 0.08, mm)
        k.box("warn.side.r", s * hm, s * (hm + 0.012), me_ - 0.30, me_ - 0.05, OAH - 0.24, OAH - 0.08, mm)
        k.box("warn.rear", s * (hm - 0.30), s * (hm - 0.05), me_, me_ + 0.012, OAH - 0.24, OAH - 0.08, mm)
        k.box("flood", s * hm, s * (hm + 0.010), (m0 + me_) / 2 - 0.15, (m0 + me_) / 2 + 0.15, OAH - 0.22, OAH - 0.10, M["lens_w"])
    k.box("top.trim",-.75,.75,me_,me_+.009,2.236,2.25,M["red"])
    k.box("warn.rear.C", -0.25, 0.25, me_, me_ + 0.012, OAH - 0.22, OAH - 0.10, M["warn_a"])
    k.sbox("tail", hm - 0.20, hm - 0.05, me_, me_ + 0.012, 1.10, 1.40, M["tail"])



    # livery: red band + white reflective line (generic)
    for (y0, y1, hw) in ((nose_end+.12, BBC, hc), (m0, me_, hm)):
        for s in (1,-1):
            spans=[(y0,y1,"band")] if hw!=hm or s==1 else [(y0,m0+.15,"band"),(m0+.15,m0+1.05,"sideentry.band"),(m0+1.05,y1,"band")]
            for a,b,n in spans:
                k.box(n,s*(hw+.007),s*(hw+.012),a,b,1.08,1.30,M["red"])
                k.box(n,s*(hw+.007),s*(hw+.012),a,b,1.32,1.355,M["stripe"])
    # chassis: frame, LT225/75R16E, dual rear (ASSUMED)
    k.box("frame", -0.42, 0.42, 0.30, me_, 0.38, 0.62, M["black"])
    k.wheel("wheel.f", FA, r, w, TR / 2, 0.20, M)
    k.wheel("wheel.r", RA, r, w, hm - 0.07 - w / 2, 0.20, M, dual=True, gap=0.025)
    return k



def cot(k,M):
    # Powered carriage and two parallel lift links. The cot stays level.
    for s in (-1,1):
        k.box("rail",s*.24,s*.29,4.64,6.56,.756,.785,M["chrome"])
        k.box("loader",s*.18,s*.23,4.77,6.55,.785,.828,M["hose_y"])
        for j in range(2):
            y=5.35+j*.85
            k.box("link"+str(j),s*.18,s*.218,y-.03,y+.03,.81,1.21,M["chrome"])
            k.cyl("link"+str(j),"x",(s*.202,y,.81),.058,.09,M["black"],12)
        k.box("cot",s*.28,s*.33,4.82,6.68,1.128,1.19,M["hose_y"])
        k.cyl("cot","y",(s*.325,5.9,1.4),.017,.93,M["chrome"],12)
        for y in (5.44,6.36):
            k.cyl("cot","z",(s*.325,y,1.285),.017,.23,M["chrome"],12)
        for y in (5.04,6.45):
            k.cyl("cot","x",(s*.278,y,1.085),.087,.044,M["black"],16)
    k.box("cot",-.30,.30,4.81,6.70,1.105,1.156,M["alu"])
    k.box("cot",-.31,.31,4.84,6.68,1.17,1.309,M["teal"],.055)
    k.box("cot",-.28,.28,4.89,5.3,1.30,1.38,M["white"],.03)
    for y in (5.76,6.19):
        k.box("cot",-.312,.312,y,y+.048,1.235,1.321,M["black"])
    # Preserve the source cot envelope, including its handles and end rails.
    for ob in k.objs:
        if ob["part"]=="cot":
            for v in ob.data.vertices:
                v.co.x*=.580/.684
                v.co.y=5.595+(v.co.y-5.755)*2.060/1.89
                v.co.z+=.085
