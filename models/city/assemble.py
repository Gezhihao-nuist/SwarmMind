"""Open a saved SwarmMind city as an editable Blender project without altering its input."""
import bpy
import json
import sys
from pathlib import Path
from math import sin,cos,pi,hypot,atan2
from mathutils import Vector

KIT=Path(__file__).resolve().parent
ROOT=KIT.parents[1]
sys.path.insert(0,str(ROOT))
from algorithms.city import validate,xy,edge

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if len(args) not in (2,3):
    raise ValueError('Expected input.json output.blend [preview.jpg]')
raw=json.loads(Path(args[0]).read_text('utf-8-sig'))
city=raw.get('request',raw)['city']
validate(city)
dest=Path(args[1]).resolve()
preview=Path(args[2]).resolve() if len(args)==3 else None
if dest.suffix.lower()!='.blend' or dest.exists() or (preview and (preview.suffix.lower()!='.jpg' or preview.exists())):
    raise FileExistsError('Use new .blend and optional new .jpg output paths')
dest.parent.mkdir(parents=True,exist_ok=True)
if preview:
    preview.parent.mkdir(parents=True,exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
def load(file,keys=None):
    with bpy.data.libraries.load(str(file),link=False) as (src,out):
        out.meshes=[n for n in src.meshes if keys is None or n[:2] in keys]
    return {m.name:m for m in out.meshes}

meshes=load(KIT/'CityKit.blend')
groups={}
def place(group,key,x=0,y=0,angle=0):
    if group not in groups:
        groups[group]=bpy.data.collections.new(group)
        sc.collection.children.link(groups[group])
    obj=bpy.data.objects.new(key,meshes[key])
    groups[group].objects.link(obj)
    obj.location=(x,-y,0)
    obj.rotation_euler.z=-angle
    return obj

geo=city.get('geo')
if geo:
    if raw.get('request',raw).get('size_m')!=geo['size']:
        raise ValueError('terrain scale mismatch')
    from models.city.terrain_mesh import build
    altitude,scale_z=build(city,meshes,place)
    for x,y,a,k in ([] if geo.get('context') else city['lots']):
        z=.95 if k=='b' else .73 if k=='t' else .55
        obj=place('演练地块',k+str((x+y)%3),x,y,a*pi/180)
        obj.location.z=altitude(x,y)
        obj.scale=(.42,.42,z*scale_z)
if not geo and city['terrain']!='harbor':
    land=load(ROOT/'models/valley/RiverValley.blend',{'01','02'} if city['terrain']=='valley' else {'01'})
    meshes.update(land)
    for name in land:
        place('地形',name)
if not geo:
    place('地形',city['terrain'])
nodes=set()
for i in city.get('roads',[]):
    a,b=edge(i)
    x,y=xy(a)
    nodes.update((a,b))
    v=i>=110
    place('街道','road',x+(0 if v else 50),y+(50 if v else 0),pi/2 if v else 0)
    if city['terrain']=='valley' and i<110 and i%10==4:
        place('桥梁','bridge',x+50,y)
    elif i%3==1:
        place('车辆','car',x+(3 if v else 36),y+(67 if v else 3),pi/2 if v else 0)
for n in sorted(nodes):
    place('街道','junction',*xy(n))
for i,k in enumerate(city.get('zones','')):
    if k!='.':
        place('街区',k+str(i%3),i%10*100+50,i//10*100+50)
if 'streets' in city and not geo:
    nodes={}
    for i,(x,y,u,v,w) in enumerate(city['streets']):
        a=atan2(v-y,u-x)
        d=hypot(u-x,v-y)
        breadth=1.52 if w==2 else 1
        scale=(d/100,breadth,1)
        mid=((x+u)/2,(y+v)/2)
        road=place('街道','road',*mid,a)
        road.scale=scale
        road.location.z=(i%13)*.001
        road.visible_shadow=False
        for n in [(x,y),(u,v)]:
            nodes[n]=max(nodes.get(n,0),breadth)
        if city['terrain']=='valley' and min(x,u)<487 and max(x,u)>413:
            place('桥梁','bridge',*mid,a).scale=scale
        elif d>20 and i%3==0:
            place('车辆','car',mid[0]-sin(a)*3,mid[1]+cos(a)*3,a)
    for idx,(n,w) in enumerate(nodes.items()):
        plate=place('街道','junction',*n)
        plate.scale=(w,w,1)
        plate.visible_shadow=False
        plate.location.z=.025*(idx%7)
    for x,y,a,k in ([] if geo.get('context') else city['lots']):
        z=.95 if k=='b' else .73 if k=='t' else .55
        place('街区',k+str((x+y)%3),x,y,a*pi/180).scale=(.42,.42,z)
    # Keep decorative assets separate from the building geometry used by the radio model.
    from algorithms.streets import nearest
    seed=1543
    def rnd():
        global seed
        seed=seed*48271%2147483647
        return seed/2147483647
    verts,faces,colors=[],[],[]
    def cone(x,y,z,r,h,color,top):
        start=len(verts)
        for j in range(6):
            a=pi*j/3
            for radius,dz in ((r,0),(top,h)):
                verts.append((x+radius*cos(a),-y+radius*sin(a),z+dz))
        for j in range(6):
            a,b=start+j*2,start+(j+1)%6*2
            faces.append((a,b,b+1,a+1))
        faces.append(tuple(range(start+1,start+12,2)))
        colors.extend([color]*7)
    def tree(x,y):
        h=5+rnd()*8
        color=int(rnd()*5)
        cone(x,y,-.25,.6,h*.51,5,.42)
        cone(x,y,h*.23,h*.32,h*.72,color,h*.11)
    if city['streets']:
        for _ in range(1470):
            x,y=rnd()*1000,rnd()*1000
            if city['terrain']=='valley' and abs(x-450)<47:
                continue
            if any((x-i)**2+(y-j)**2<625 for i,j,_,_ in city['lots']):
                continue
            e=nearest(x,y,city['streets'])
            if e!=-1:
                a,b,u,v,_=city['streets'][e]
                t=max(0,min(1,((x-a)*(u-a)+(y-b)*(v-b))/((u-a)**2+(v-b)**2)))
                if hypot(x-a-t*(u-a),y-b-t*(v-b))<15:
                    continue
            if rnd()<.48:
                tree(x,y)
        for a,b,u,v,w in city['streets']:
            if city['terrain']=='valley' and min(a,u)<488 and max(a,u)>412:
                continue
            d=hypot(u-a,v-b)
            dx,dy=(u-a)/d,(v-b)/d
            r=1.52 if w==2 else 1
            s=17
            while s<d-7:
                x,y=a+s*dx,b+s*dy
                cone(x-7*r*dy,y+7*r*dx,.24,.31,4.7,6,.21)
                cone(x-7*r*dy,y+7*r*dx,4.9,.73,.52,7,.63)
                if w==2:
                    tree(x+10.5*dy,y-10.5*dx)
                s+=30
        deco=bpy.data.meshes.new('Boulevard')
        deco.from_pydata(verts,[],faces)
        for name in ['36704d','618945','7b984c','47845b','96ae56','644e40','394951','ffdb75']:
            mat=bpy.data.materials.new(name)
            mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(name))+(1,)
            mat.use_nodes=True
            mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=mat.diffuse_color
            deco.materials.append(mat)
        for face,color in zip(deco.polygons,colors):
            face.material_index=color
        meshes['Boulevard']=deco
        place('绿化和街灯','Boulevard')
tower=place('通信','gateway',*xy(city['gateway']))
if geo:
    tower.location.z=altitude(*xy(city['gateway']))
    tower.scale.z=scale_z
    sc['attribution']='Mapzen / USGS / NOAA; © OpenStreetMap contributors (ODbL). See docs/TERRAIN.md'
sc['city_name']=city['name']
sc['layout_json']=json.dumps(city,ensure_ascii=False)

sc.world=bpy.data.worlds.new('Skylight')
sc.world.use_nodes=True
bg=sc.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.74,.87,1,1)
bg.inputs[1].default_value=.9
sun=bpy.data.lights.new('Daylight','SUN')
sun.energy=4.1
sun.angle=.074
light=bpy.data.objects.new('Daylight',sun)
sc.collection.objects.link(light)
light.rotation_euler=(Vector((.62,-.72,-1))).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.objects.new('Overview',bpy.data.cameras.new('Axonometric'))
sc.collection.objects.link(cam)
sc.camera=cam
cam.data.type='ORTHO'
cam.data.ortho_scale=1910 if geo else 1520 if city.get("streets") else 1610
cam.data.clip_end=10000
yaw,pitch=-.54,.70
target=Vector((500,-500,-30 if geo else 12))
cam.location=target+Vector((sin(yaw)*cos(pitch),-cos(yaw)*cos(pitch),sin(pitch)))*3500
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'
sc.cycles.samples=8
sc.cycles.use_denoising=True
sc.cycles.max_bounces=2
sc.render.resolution_x=1728
sc.render.resolution_y=1080
sc.render.resolution_percentage=100
sc.view_settings.look='AgX - Medium High Contrast'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        vp=area.spaces.active
        vp.region_3d.view_perspective='CAMERA'
        vp.region_3d.view_location=target
        vp.region_3d.view_distance=920
        vp.overlay.show_overlays=False
        vp.shading.color_type='MATERIAL'
        vp.clip_end=10000
sc.render.filepath='//city-preview.jpg'
sc.render.image_settings.file_format='JPEG'
sc.render.image_settings.quality=92
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
print('Objects',len(sc.objects),'City',city['name'],flush=True)
if preview:
    sc.render.filepath=str(preview)
    bpy.ops.render.render(write_still=True)
