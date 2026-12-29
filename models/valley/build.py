"""Blender 5.3 batch authoring. Local metres, +x east, +y south, +z up."""
import bpy, math, random, json, struct, base64, gzip
from math import sin,cos,pi,sqrt,exp
from mathutils import Vector
from pathlib import Path

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=4
sc.cycles.use_denoising=True
sc.cycles.max_bounces=2
sc.render.resolution_percentage=100
sc.render.resolution_x=1920
sc.render.resolution_y=1080
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('High cloud')
sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.76,.88,1,1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.92
sc.render.film_transparent=False
random.seed(125)
r=random.random
pick=random.choice
tan=math.tan
palette={}
batches={}
blocks=[]
def rgb(c):
    return tuple(bytes.fromhex(c))
def mat(c):
    if c not in palette:
        m=bpy.data.materials.new(c)
        col=tuple((v/255)**2.2 for v in rgb(c))+(1,)
        m.diffuse_color=col
        m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=col
        p.inputs['Roughness'].default_value=.75
        palette[c]=m
    return palette[c]
def begin(name):
    global verts,faces,colors
    verts=[];faces=[];colors=[]
    batches[name]=(verts,faces,colors)
def polygon(points,c):
    idx=len(verts)
    verts.extend(points)
    faces.append(tuple(range(idx,idx+len(points))))
    colors.append(c)
def prism(lower,upper,c,top=None,base=False):
    idx=len(verts)
    n=len(lower)
    verts.extend(lower);verts.extend(upper)
    for i in range(n):
        j=(i+1)%n
        faces.append((idx+i,idx+j,idx+j+n,idx+i+n));colors.append(c)
    faces.append(tuple(idx+n+i for i in range(n)));colors.append(top or c)
    if base:
        faces.append(tuple(idx+i for i in reversed(range(n))));colors.append(c)
def rect(x,y,z,dx,dy,h,c,top=None,a=0,base=False):
    low=[(x+i*dx*cos(a)-j*dy*sin(a),y+i*dx*sin(a)+j*dy*cos(a),z)
         for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    if h==0:
        polygon(low,top or c)
    else:
        prism(low,[(u,v,z+h) for u,v,_ in low],c,top,base)
def cyl(x,y,z,w,h,c,n=8,w2=None,top=None,base=False):
    def level(w,z):return [(x+w*cos(2*pi*i/n),y+w*sin(2*pi*i/n),z) for i in range(n)]
    prism(level(w,z),level(w2 if w2!=None else w,z+h),c,top,base)
def beam(a,b,w,c,h=None):
    a,b=Vector(a),Vector(b)
    d=b-a
    u=d.cross(Vector((0,0,1)) if abs(d.normalized().z)<.99 else Vector((1,0,0))).normalized()*w
    v=d.cross(u).normalized()*(h or w)
    offset=[-u-v,u-v,u+v,-u+v]
    prism([tuple(a+q) for q in offset],[tuple(b+q) for q in offset],c,base=True)
def tint(c,k):
    return ''.join('%02x'%min(255,round(u*k)) for u in rgb(c))
def river(y):
    ext=max(0,min(1,(abs(y-500)-500)/320))
    return 450+6*sin(y*.019)+5*sin(y*.038)+ext*(100*sin(y/148)+65*cos(y/330))
def altitude(x,y):
    u=max(0,abs(x-500)-535)
    v=max(0,abs(y-500)-540)
    edge=min(1,sqrt(u*u+v*v)/370)
    bank=min(1,max(0,abs(x-river(y))-93)/240)
    noise=sin(x/174+y/206)*36+cos(x/140-y/179)*46+sin(x/64+y/86)*18+cos(x/40-y/38)*9+sin(y/25+x/21)*4
    return edge*bank*(125+noise+min(160,(u+v)/5))
begin('01 • Folded valley')
w=44
grid={}
for j in range(-30,55):
    for i in range(-30,55):
        x=i*w+18*r()
        y=j*w+18*r()
        grid[i,j]=(x,y,altitude(x,y)-.48)
        if i==-30 or j==-30:continue
        a,b,c,d=[grid[k] for k in ((i-1,j-1),(i,j-1),(i,j),(i-1,j))]
        h=max(z for x,y,z in (a,b,c,d))
        col='aabd83' if h<1 else '88aa74' if h<28 else '709469' if h<95 else '668972' if h<155 else '719185' if h<205 else '93a49b'
        for tri in [(a,b,c),(a,c,d)]:
            polygon(tri,tint(col,.95+r()*.1))
begin('02 • River and embankments')
# Carve through the valley floor. At road level bridges are flush with both banks.
for y in range(-1400,2420,12):
    prev=None
    for offset,z,col in [(-44,.02,''),(-38,.18,'899c71'),(-33,.20,'daceaf'),(-31,.22,'8dc6bc'),
                         (-25,.23,'6cb8b5'),(-17,.24,'56abae'),(18,.24,'449da6'),
                         (26,.23,'53a8ad'),(32,.22,'6eb9b6'),(34,.20,'92c9bf'),(38,.18,'daceaf'),(44,.02,'829f73')]:
        pair=[(river(v)+offset*(.92+.05*sin(v*.041)+.03*cos(v*.063)),v,z) for v in (y,y+12)]
        if prev:polygon([prev[0],pair[0],pair[1],prev[1]],tint(col,.984+.032*r()))
        prev=pair
    for j in range(2):
        yy=y+r()*12
        rect(river(yy)+r()*48-24,yy,.3,.24,.7+3*r(),0,'91d1d0',a=r()*.3)
begin('03 • Streets and bridges')
asphalt='889397'
for i in range(11):
    x=100*i
    width=7.2 if i in [2,5,8] else 4.5
    rect(x,500,.34,width+1.7,524,0,'d6d3bd')
    rect(x,500,.39,width,524,0,asphalt)
    if i in [2,5,8]:
        rect(500,x,.45,524,width+2,0,'d6d3bd')
        rect(500,x,.52,524,width,0,asphalt)
        for sign in [-1,1]:
            sy=x+sign*(width+.5)
            rect(450,sy,.6,48,.72,1.4,'ded7bd')
            for px in (417,483):
                rect(px,sy,.6,1.2,1,11,'eaebdd')
            for px in range(417,483,6):
                z=lambda a:3+8*((a-450)/33)**2
                beam((px,sy,z(px)),(px+6,sy,z(px+6)),.32,'e4dfce')
                rect(px,sy,1,.21,.21,z(px)-1,'dedcca')
    else:
        for xx,end in [(-24,405),(495,1024)]:
            rect((xx+end)/2,x,.44,(end-xx)/2,width+1.6,0,'d4d0bc')
            rect((xx+end)/2,x,.49,(end-xx)/2,width,0,asphalt)
    if i in [2,5,8]:
        for j in range(7,1000,14):
            rect(x,j,.58,.35,3,0,'f5e6ba')
            rect(j,x,.59,3,.35,0,'f5e6ba')
for i in range(65):
    x=pick([0,1,2,3,5,6,7,8,9,10])*100+pick([-2.8,2.8])
    y=r()*980+10
    rect(x,y,.6,1.35,2.7,1.45,pick(['c36544','638496','f7eee5','e9b555']))
    rect(x,y,2.08,1.27,1.6,.9,'475b66','eff1ee')

def tent(x,y,a=0):
    rect(x,y,.1,9,6,3.7,'f9f4e9')
    for sign in [-1,1]:
        polygon([(x-10,y+sign*7,3.7),(x+10,y+sign*7,3.7),(x+10,y,7),(x-10,y,7)],'fff9ec')
        polygon([(x+sign*9,y-6,3.7),(x+sign*9,y+6,3.7),(x+sign*9,y,7)],'f6ebdc')
    rect(x,y+6.05,.1,2.3,.05,3.5,'405b69')
    rect(x,y,7.2,3,1,0,'e14b32');rect(x,y,7.21,1,3,0,'e14b32')
def house(x,y,dx,dy,h,kind):
    blocks.append([x,y,dx,dy,h])
    stone=pick(['d2d1c5','eddfcd','e5dcc6','e2e1d7','e6d6c7','d0d4cc','eee5d3'])
    rect(x,y,.01,dx+2,dy+2,.67,'9d9f90','c4bfb0')
    rect(x,y,.7,dx,dy,h-.7,stone,'edeadd')
    if kind=='gable':
        roof=pick(['c36f52','b46142','cf845a','e2a077','54737a','798991'])
        for s in [-1,1]:
            polygon([(x-dx-1,y+s*(dy+1),h),(x+dx+1,y+s*(dy+1),h),
                     (x+dx+1,y,h+5),(x-dx-1,y,h+5)],roof)
            polygon([(x+dx*s,y-dy,h),(x+dx*s,y+dy,h),(x+dx*s,y,h+5)],stone)
        rect(x+dx*.52,y+dy*.35,h+1,1.35,1.35,4.6,stone)
    else:
        rect(x,y,h,dx+.48,dy+.48,1.1,'c6c9c5','f2eee4')
        rect(x,y,h+1.13,dx-1.7,dy-1.7,0,'c3cac7')
        rect(x+dx*.29,y-dy*.29,h+1.14,dx*.35,dy*.28,2.8,'a1aaac','f2efe4')
        if h>20:rect(x-dx*.54,y+dy*.48,h+1.15,dx*.2,2.1,1.12,'758f98','86a6ad')
    for z in range(3,h-2,5):
        for s in [-1,1]:
            for j in [-1,0,1]:
                c=pick(['68818a','718b94','8ba2a7','597684'])
                rect(x+j*dx*.6,y+s*(dy+.04),z,dx*.19,.06,2,c)
                rect(x+s*(dx+.04),y+j*dy*.6,z,.06,dy*.19,2,c)
def ruin(x,y):
    rect(x,y,0,20,18,.82,'aea18b')
    for j in range(4):
        beam((x-13,y,2+4*j),(x+12,y,2+j),12,'c3b6a4',.7)
    for j in range(21):
        rect(x-15+r()*30,y-15+r()*30,.7,r()*5+1,r()*3+1,2+r()*4,pick(['ae9480','aeafa6','8e8b81','c5aa8e']),a=r()*3)
    for j in [-11,0,11]:
        rect(x-12,y+j,0,.72,.72,15,'857c6e')
begin('04 • River town')
treepos=[]
for j in range(10):
    for i in range(10):
        if i==4:continue
        x,y=i*100+50,j*100+50
        center=sqrt((x-655)**2+(y-383)**2)
        if i==8 and j in (1,4,7):
            rect(x,y,.1,39,38,0,'dbcdb1')
            for a in (-22,3,26):
                for b in (-23,-3,18):tent(x+a,y+b)
            continue
        park=r()<.15 or (i in [0,9] and r()<.42)
        if park:
            for k in range(15):treepos.append((x+73*(r()-.5),y+73*(r()-.5),6+r()*7))
            continue
        rect(x,y,.001,39,39,0,pick(['c3c4a5','c2c9ac','bbb99c','c9c5ac']))
        for a in (-20,20):
            for b in (-20,20):
                u,v=x+a,y+b
                if r()<.075:
                    ruin(u,v);continue
                if r()<.19:
                    for k in range(5):treepos.append((u+24*(r()-.5),v+23*(r()-.5),r()*6+5))
                    continue
                high=center<215 or (r()<.22 and center<430)
                h=pick([22,27,32,37,42,47]) if high else pick([8,10,12,15,17])
                house(u,v,pick([10,12,14,15]),pick([9,11,13,15]),h,'flat' if high or r()<.36 else 'gable')
        for a in range(5):
            treepos.append((x-34+a*17,y+36,4+r()*2))
begin('05 • Emergency relay')
for x in (-1,1):
    for y in (-1,1):
        loc=lambda z: (500+x*(6-z*.09),500+y*(6-z*.09),z)
        beam(loc(0),loc(52),.63,'f5fbf8')
        for z in range(1,50,6):
            a,b,c=loc(z+6)
            beam(loc(z),(1000-a,b,c),.34,'e26845' if z%4==1 else 'faf6ed')
for z in (17,35,49):cyl(500,500,z,5,1.5,'ea713a',n=12)
cyl(500,500,48,1.35,6,'f4f5e8')
begin('06 • Forest')
def tree(x,y,z,s,conifer):
    if conifer:
        cyl(x,y,z,1.25*s,.1,'668252',6)
        cyl(x,y,z,s,2.65*s,pick(['387462','437b59','527f57','37695a','60895e']),6,.07)
        cyl(x,y,z+s,.73*s,2.01*s,pick(['598b61','497e5b','598561','658c59']),6,.04)
    else:
        c=pick(['6b9a5e','578458','5e915d','73965e','a1ac58','749758','518873'])
        cyl(x,y,z,1.2,1.15*s,'766c54',5)
        cyl(x,y,z+.35*s,.64*s,.78*s,tint(c,.86),7,s)
        cyl(x,y,z+1.13*s,s,.85*s,c,7,.45*s,tint(c,1.1))
for x,y,s in treepos:tree(x,y,.2,s,r()<.22)
for i in range(1850):
    x,y=r()*2450-725,r()*2280-640
    if -20<x<1020 and -20<y<1020:continue
    if abs(x-river(y))<54:continue
    h=altitude(x,y)
    tree(x,y,h-6,7+r()*13,True)
for i in range(170):
    y=r()*1040-20
    if min(abs(y-b) for b in (200,500,800))<17:continue
    x=river(y)+pick([-1,1])*(36+r()*4)
    if abs(x-400)<7 or abs(x-500)<7:continue
    tree(x,y,.24,3+r()*4,False)

begin('07 • Kestrel quadrotor')
ink='23363e'; white='fafbf6';teal='14cfad'
# Local body spans 2.16 m. Cosmetic enlargement is done by the browser.
cyl(0,0,-.11,.39,.18,ink,8,.44,base=True)
cyl(0,0,.07,.435,.14,white,8,.32)
rect(0,0,.2,.16,.245,.05,'36575e',base=True)
rect(0,.14,.256,.13,.052,.02,teal)
cyl(0,.23,-.27,.16,.17,ink,8,base=True)
for a in (-1,1):
    beam((a*.22,-.2,-.06),(a*.36,-.26,-.34),.031,ink)
    beam((a*.22,.2,-.06),(a*.36,.26,-.34),.031,ink)
    beam((a*.36,-.42,-.34),(a*.36,.42,-.34),.035,ink)
    for b in (-1,1):
        x,y=.69*a,.63*b
        beam((0,0,0),(x,y,.02),.1,ink,.062)
        beam((a*.17,b*.16,.08),(x,y,.08),.068,white,.04)
        cyl(x,y,-.09,.13,.25,ink,8,base=True)
        cyl(x,y,.16,.14,.073,teal if b>0 else 'ed8456',8)
        for i in range(16):
            ring=lambda q:(x+.389*cos(pi*q/8),y+.389*sin(pi*q/8),.21)
            beam(ring(i),ring(i+1),.019,ink)
begin('08 • Rotor')
rect(0,0,.24,.36,.036,.035,'344751',base=True)
cyl(0,0,.27,.075,.027,white,8,base=True)
payload={}
for idx,(name,(vs,fs,cs)) in enumerate(batches.items()):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([(x,-y,z) for x,y,z in vs],[],[f[::-1] for f in fs])
    lookup={}
    for c in dict.fromkeys(cs):
        lookup[c]=len(lookup)
        mesh.materials.append(mat(c))
    mesh.polygons.foreach_set('material_index',[lookup[c] for c in cs])
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    sc.collection.objects.link(obj)
    # Export the evaluated Blender triangle list with shared positions and face colours.
    mesh.calc_loop_triangles()
    positions=bytearray()
    triangles=bytearray()
    for v in mesh.vertices:
        positions.extend(struct.pack('<fff',v.co.x,-v.co.y,v.co.z))
    for tri in mesh.loop_triangles:
        triangles.extend(struct.pack('<III3B',*tri.vertices,*rgb(cs[tri.polygon_index])))
    data=struct.pack('<II',len(vs),len(mesh.loop_triangles))+positions+triangles
    payload[name[:2]]=base64.b64encode(gzip.compress(data,compresslevel=5,mtime=0)).decode()
    print(name,len(vs),len(mesh.loop_triangles))
    if idx>=6:
        obj.location=(500,-500,68)
        obj.hide_render=True
        obj.scale=(13,13,13)
        if idx==7:
            for a,b in [(-1,-1),(-1,1),(1,-1),(1,1)]:
                extra=obj.copy()
                extra.location.x+=a*13*.69;extra.location.y+=b*13*.63
                sc.collection.objects.link(extra)
            obj.hide_set(True)
sc.camera=bpy.data.objects.new('Overview',bpy.data.cameras.new('Orthographic'))
sc.collection.objects.link(sc.camera)
cam=sc.camera
cam.data.type='ORTHO';cam.data.ortho_scale=2340
cam.data.clip_end=10000
def look(ob,to):
    ob.rotation_euler=(Vector(to)-ob.location).to_track_quat('-Z','Y').to_euler()
def pose(yaw,pitch):
    cam.location=(500+sin(yaw)*cos(pitch)*3200,-500-cos(yaw)*cos(pitch)*3200,sin(pitch)*3200)
    look(cam,(500,-500,0))
pose(-.43,.84)
light=bpy.data.lights.new('Morning','SUN');light.energy=3.2;light.angle=.085
light.color=(1,.93,.80)
sun=bpy.data.objects.new('Morning light',light)
sc.collection.objects.link(sun)
sun.location=(-560,820,1200);look(sun,(0,0,0))
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
        area.spaces.active.clip_end=10000
        area.spaces.active.shading.color_type='MATERIAL'
sc.render.filepath='//preview.png'
sc.render.image_settings.file_format='PNG'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'RiverValley.blend'),compress=True)
geo=json.dumps(blocks,separators=(',',':'))
(HERE/'blocks.json').write_text(geo+'\n')
(ROOT/'frontend/valley.js').write_text("globalThis.Swarm ||= {};\nSwarm.buildings="+geo+";\nSwarm.landscape="+json.dumps(payload,separators=(',',':'))+";\n")
print('Export done',len(blocks),flush=True)
import sys
if '--preview' in sys.argv:
    sc.render.resolution_x=2720;sc.render.resolution_y=2160
    sc.cycles.samples=6
    sc.render.image_settings.file_format='JPEG'
    sc.render.image_settings.quality=89
    cam.data.ortho_scale=2560
    sc.render.filepath=str(ROOT/'frontend/valley-view.jpg')
    bpy.ops.render.render(write_still=True)

    pose(0,pi/2-.000001)
    sc.render.filepath=str(ROOT/'frontend/valley-plan.jpg')
    bpy.ops.render.render(write_still=True)
