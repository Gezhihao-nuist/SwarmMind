"""W10-C modular city. Uses the same modelling primitives and vertex encoding as W09."""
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
def tent(x,y,a=0):
    rect(x,y,.1,9,6,3.7,'f9f4e9')
    for sign in [-1,1]:
        polygon([(x-10,y+sign*7,3.7),(x+10,y+sign*7,3.7),(x+10,y,7),(x-10,y,7)],'fff9ec')
        polygon([(x+sign*9,y-6,3.7),(x+sign*9,y+6,3.7),(x+sign*9,y,7)],'f6ebdc')
    rect(x,y+6.05,.1,2.3,.05,3.5,'405b69')
    rect(x,y,7.2,3,1,0,'e14b32');rect(x,y,7.21,1,3,0,'e14b32')
def ruin(x,y):
    rect(x,y,0,20,18,.82,'aea18b')
    for j in range(4):
        beam((x-13,y,2+4*j),(x+12,y,2+j),12,'c3b6a4',.7)
    for j in range(21):
        rect(x-15+r()*30,y-15+r()*30,.7,r()*5+1,r()*3+1,2+r()*4,pick(['ae9480','aeafa6','8e8b81','c5aa8e']),a=r()*3)
    for j in [-11,0,11]:
        rect(x-12,y+j,0,.72,.72,15,'857c6e')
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

# Each asset is created around its pivot. Radio boxes use the same local geometry.
random.seed(390)
boxes={}
for terrain in ('harbor','valley','plain'):
    begin(terrain)
    if terrain=='harbor':
        # A forested island with a working harbour, quays and a sheltered lagoon.
        rect(500,500,-4,3500,3500,0,'35959f')
        def shore(a):
            return (554+18*sin(6*a)+22*cos(3*a)+12*sin(13*a))/max(abs(sin(a)),abs(cos(a)))
        def coast(a,s,z):
            return (500+cos(a)*(shore(a)+s),500+sin(a)*(shore(a)+s),z)
        for j in range(220):
            a,b=j*pi/110,(j+1)*pi/110
            prev=None
            for dist,z,c in [(0,-.2,''),(10,-.3,'c4c68a'),(18,-.8,'e2ce99'),(25,-1,'f3e2bc'),(29,-1.1,'afdfd1'),(46,-1.6,'74c9bf'),(80,-2.1,'4db5ae'),(144,-2.5,'3ba5a9'),(310,-3.6,'33969f')]:
                pair=(coast(a,dist,z),coast(b,dist,z))
                if prev: polygon([*prev,pair[1],pair[0]],tint(c,.975+.042*r()))
                prev=pair
            polygon([(500,500,-.2),coast(a,0,-.2),coast(b,0,-.2)],tint('a4bd80',.985+.026*r()))
        for i in range(2300):
            x,y=r()*2600-800,r()*2600-800
            if max(abs(x-500),abs(y-500))<567: continue
            rect(x,y,-.98,.6+2*r(),1+r()*13,0,pick(['61bdb9','78c7be','47b2af']),a=-1.2)
        for i in range(600):
            a=r()*2*pi
            x,y,_=coast(a,-9-r()*32,0)
            if min(x,y,1000-x,1000-y)>-19:continue
            tree(x,y,-.4,4+r()*9,False)
        for xx in [112,185,254,334,775,816]:
            rect(xx,1090,-3,6,84,4.5,'6b776e','bb9e80')
            for k in range(5):
                x=xx+pick([-15,15]);y=1092+k*17
                cyl(x,y,1,5,4,'40677d',8,5,'f2f4e2')
                rect(x,y,4.9,2,3,1.5,'769aaa')
        for x,y in [(-120,780),(610,-190),(1175,620),(-180,0),(1160,900),(1350,256),(210,1280)]:
            rect(x,y,-3,8,24,6,'364961','f7f3dd',.3)
            rect(x,y+1,3,6,14,5,'e1eaed','f7f3df',.3)
            rect(x,y,8,5,6,3,'456882','eaf3ed',.3)
            cyl(x,y,11,.55,9,'eef7ff')
        for x,y,h in [(-240,278,69),(1190,60,98),(-225,1220,86),(650,1410,70),(140,-285,74)]:
            cyl(x,y,-4,h*1.8,7,'78cabc',12,h*1.65,'e0d4a6')
            cyl(x,y,3,h*1.6,h*.55,'779568',11,.8*h,'7c9e62')
            for i in range(42):
                tree(x+(r()-.5)*h,y+(r()-.5)*h,h*.55,6+8*r(),True)
        for i in range(6):cyl(1025,944,9*i,11-i,9,'fff7dc' if i%2==0 else 'e7633a',12,10-i)
        cyl(1025,944,54,10,3,'334457');cyl(1025,944,57,6,7,'ffce66');cyl(1025,944,64,9,7,'d65139',8,1)
    else:
        for i in range(1800):
            x,y=r()*2450-725,r()*2280-640
            if -20<x<1020 and -20<y<1020:continue
            if terrain=='valley' and abs(x-river(y))<52:continue
            tree(x,y,altitude(x,y)-5,6+14*r(),terrain=='valley' or r()<.38)

begin('road')
rect(0,0,.30,50,8.1,0,'dbd6be')
rect(0,0,.36,50,6.15,0,'6c7b82')
for y in [-5.2,5.2]:rect(0,y,.4,45,.23,0,'dfe1d1')
for x in range(-35,36,10):rect(x,0,.43,2,.28,0,'fff2be')
for s in [-1,1]:
    for y in range(-4,5,2):rect(39*s,y,.45,1.6,.53,0,'faf6e7')
begin('junction')
rect(0,0,.5,6.2,6.2,0,'6c7b82')
begin('car')
rect(0,0,.5,3.8,1.65,1.2,'e67d47','f2f0e3')
rect(0,0,1.7,2.1,1.53,1,'3b535c','f8f9e9')
begin('bridge')
for y in [-7,7]:
    rect(0,y,.6,46,.6,1.2,'f1f1e2')
    for x in (-31,31):rect(x,y,1,1.1,1,16,'f7faf1')
    for x in range(-42,42,6):
        z=lambda u: 4+11*(min(1,abs(u)/31))**2
        beam((x,y,z(x)),(x+6,y,z(x+6)),.54,'f3ede3')
        rect(x,y,1,.3,.3,z(x)-1,'b4c1bd')
begin('gateway')
for x in (-1,1):
    for y in (-1,1):
        loc=lambda z:(x*(7-z*.053),y*(7-z*.053),z)
        beam(loc(0),loc(104),.72,'f8fbef')
        for z in range(2,99,8):
            a,b,c=loc(z+8);beam(loc(z),(-a,b,c),.52,'dc4c36' if z%16==2 else 'fffce5')
for z in (29,62,90):cyl(0,0,z,7,2,'ed6633')
cyl(0,0,95,2.1,12,'f05d3c')
for x in (-1,1):
    rect(x*4,0,88,1.4,2.5,11,'eff6e9')
    cyl(x*5,0,60,2,8,'edf6fd')
def building(x,y,u,v,h,col,glass):
    blocks.append([x,y,u,v,h])
    rect(x,y,.21,u,v,h-.21,col,'dbe5dd')
    for z in range(3,h-2,5):
        rect(x,y,z,u+.07,v+.07,2.9,glass)
    for k in (-1,1):
        for j in (-.89,.89):
            rect(x+j*u,y+k*v,.3,.87,.54,h,col)
            rect(x+k*u,y+j*v,.3,.55,.87,h,col)
    rect(x,y,h,u+.56,v+.56,1.2,'c8cec8','f2f1e5')
    rect(x,y,h+1.21,u-1.6,v-1.6,0,'b7c3c4')
    rect(x-u*.25,y-v*.2,h+1.25,4,4,1.5,'8a9da0','ebe7d9')
    for j in [-1,1]:rect(x+u*.45,y+3*j,h+1.27,2.3,2.2,1.1,'6c8d9c')
def pine_row():
    for a in range(6):tree(-34+13*a,36,.22,3.6+1.9*r(),False)
for kind in 'rtbipshd':
    for variant in range(3):
        name=kind+str(variant)
        begin(name);blocks=[];boxes[name]=blocks
        rect(0,0,.05,41.8,41.8,0,{'p':'8fb06f','s':'dfcba5','i':'acb4ae','d':'baa98c','r':'acc28e'}.get(kind,'d2d6cc'))
        if kind=='r':
            for x in [-21,20]:
                for y in [-20,16]:
                    h=pick([8,11,13]);u=pick([10,13,14]);v=pick([9,11])
                    blocks.append([x,y,u,v,h])
                    rect(x,y,.1,u,v,h-.1,pick(['eee4cf','e4d9c6','f1d8bc']))
                    color=pick(['c36847','984f39','ce7552','58737c','dc9358'])
                    for sign in [-1,1]:
                        polygon([(x-u-1,y+sign*(v+1),h),(x+u+1,y+sign*(v+1),h),(x+u+1,y,h+6),(x-u-1,y,h+6)],color)
                        polygon([(x+u*sign,y-v,h),(x+u*sign,y+v,h),(x+u*sign,y,h+6)],'f2e9d9')
                        for k in [-1,0,1]:rect(x+u*.6*k,y+sign*(v+.06),3,2,.09,3,'4a7283')
                    tree(x-16,y-8,.3,4+r()*3,False)
                    rect(x,y+v+3,.13,1.5,3,0,'ddd7bf')
            rect(0,-1,.14,2,40,0,'efe5d3')
        if kind=='t':
            for x,y in [(-20,-17),(20,-17),(-20,16),(20,16)]:
                building(x,y,13,11,pick([28,33,38,43,48,53]),pick(['e4dacc','e9dfce','d7d8ce']),'7593a4')
        if kind=='b':
            for i,(x,y,u,v) in enumerate([(-15,-5,16,22),(20,11,11,17),(20,-23,12,10)]):
                h=([98,77,88][variant] if i==0 else pick([32,42,57,63]))
                building(x,y,u,v,h,'bdcfd6',pick(['4c7388','527d89','4e7088','32657d']))
                for j in [-.58,-.29,0,.29,.58]:
                    for sign in [-1,1]:rect(x+j*u,y+v*sign,.32,.31,.47,h,'a4c3d0')
                if not i:rect(x,y,h+1.5,7,10,3,'537484','e6eae4')
        if kind=='i':
            for j in [-1,1]:
                x=j*17;rect(x,-9,.2,15,24,14,'c6beb2','d2e0df')
                blocks.append([x,-9,15,24,14])
                for k in range(-29,15,6):rect(x,k,14.3,15,.7,.67,'7895a1')
                for k in range(4):rect(x-11+7*k,15,1,2.6,.2,6,'677d83')
            for x in (22,32):
                cyl(x,-25,14,3.1,24,'eddac0',10,2.3);cyl(x,-25,33,2.6,4,'cc523e')
            for x in (-27,-5,16):rect(x,24,.4,8,3,4,pick(['d26c46','426979','587aa3']))
        if kind=='p':
            for j in [-1,1]:rect(0,0,.15,50,2,0,'eddcb0',a=j*.79)
            cyl(0,0,.2,11,1,'dedad3',20,top='72bbca');cyl(0,0,1,1,4,'d2f0eb')
            for i in range(23):
                x=r()*74-37;y=r()*74-37
                if abs(abs(x)-abs(y))>6:tree(x,y,.2,4+6*r(),i%3==1)
        if kind=='s':
            for a in (-24,0,24):
                for b in (-24,-3,18):tent(a,b)
        if kind=='h':
            building(0,-10,33,14,27,'eaf4f0','79aaba')
            building(0,16,12,11,16,'ebebe0','6197ab')
            rect(0,-10,31,10,3,0,'dd513e');rect(0,-10,31.1,3,10,0,'dd513e')
        if kind=='d':
            ruin(-18,-18);ruin(18,16)
            for x,y in [(18,-21),(-22,18)]:building(x,y,12,9,12,'c0b4a6','756e63')
        if kind!='p':pine_row()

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
    payload[name]=base64.b64encode(gzip.compress(data,compresslevel=5,mtime=0)).decode()
    print(name,len(vs),len(mesh.loop_triangles))

    if idx<3:
        obj.hide_render=True
        obj.hide_set(True)
    else:
        obj.location=(((idx-3)%6)*128,-((idx-3)//6)*128,0)
geo=json.dumps(boxes,separators=(',',':'))
(HERE/'blocks.json').write_text(geo+'\n')
(ROOT/'frontend/city-kit.js').write_text("Swarm.cityBoxes="+geo+";\nSwarm.kit="+json.dumps(payload,separators=(',',':'))+";\n")
cam=bpy.data.objects.new('Catalogue',bpy.data.cameras.new('Camera'))
sc.collection.objects.link(cam);sc.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=1050
cam.data.clip_end=5000
def pose(pos,aim):
    cam.location=pos
    cam.rotation_euler=(Vector(aim)-cam.location).to_track_quat('-Z','Y').to_euler()
pose((1080,-2030,1700),(320,-250,0))
sun=bpy.data.lights.new('Sun','SUN');sun.energy=3.6;sun.angle=.095
o=bpy.data.objects.new('Sun',sun);sc.collection.objects.link(o)
o.rotation_euler=(.62,-.56,-.4)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
        area.spaces.active.clip_end=5000
        area.spaces.active.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
sc.render.film_transparent=True
sc.render.resolution_x=1600;sc.render.resolution_y=1350
sc.render.filepath='//catalogue.png'
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'CityKit.blend'),compress=True)
sc.render.resolution_x=160;sc.render.resolution_y=160
sc.cycles.samples=6
for ob in list(sc.objects):
    if ob.type=='MESH':ob.hide_render=True
for name in ['r0','t1','b0','i0','p2','s0','d0','h0','gateway','road','bridge']:
    ob=bpy.data.objects[name];ob.hide_render=False;ob.location=(0,0,0)
    if name=='bridge':bpy.data.objects['road'].hide_render=False
    cam.data.ortho_scale=142 if name not in ('road','bridge') else 108
    z=42 if name in ('gateway','b0') else 14 if name=='t1' else 4
    pose((150,-270,215+z),(0,0,z))
    sc.render.filepath=str(ROOT/('frontend/tile-'+name+'.png'))
    bpy.ops.render.render(write_still=True)
    ob.hide_render=True
