"""Open a saved SwarmMind city as an editable Blender project without altering its input."""
import bpy
import json
import sys
from pathlib import Path
from math import sin,cos,pi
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

if city['terrain']!='harbor':
    land=load(ROOT/'models/valley/RiverValley.blend',{'01','02'} if city['terrain']=='valley' else {'01'})
    meshes.update(land)
    for name in land:
        place('地形',name)
place('地形',city['terrain'])
nodes=set()
for i in city['roads']:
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
for i,k in enumerate(city['zones']):
    if k!='.':
        place('街区',k+str(i%3),i%10*100+50,i//10*100+50)
place('通信','gateway',*xy(city['gateway']))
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
cam.data.ortho_scale=1610
cam.data.clip_end=10000
yaw,pitch=-.54,.70
target=Vector((500,-500,12))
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
