"""Build the editable cutaway from the saved DEM. No imports from a network service."""
from math import hypot,ceil
import bpy
from algorithms.terrain import Surface


def build(city,meshes,place):
    geo=city['geo']
    land=Surface(geo)
    low,high=min(land.h),max(land.h)
    centre=(high+low)/2
    scale=min(1000/land.size,420/max(1,high-low))
    def z(x,y):
        return (land.sample(x*land.size/1000,y*land.size/1000)-centre)*scale
    def layer(title,swatches,quads):
        vertices,faces,indices=[],[],[]
        for points,color in quads:
            first=len(vertices)
            vertices.extend((x,-y,h) for x,y,h in points)
            faces.append(tuple(first+i for i in reversed(range(len(points)))))
            indices.append(color)
        if not vertices:
            return
        mesh=bpy.data.meshes.new(title)
        mesh.from_pydata(vertices,[],faces)
        for name in swatches:
            mat=bpy.data.materials.new(name)
            mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(name))+(1,)
            mat.use_nodes=True
            mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=mat.diffuse_color
            mesh.materials.append(mat)
        for f,i in zip(mesh.polygons,indices):
            f.material_index=i
        meshes[title]=mesh
        place(title,title)
    d=1000/land.n
    n=land.n
    def terrain():
        points=[[(i*d,j*d,z(i*d,j*d)) for i in range(n+1)] for j in range(n+1)]
        bottom=(low-centre)*scale-35
        for j in range(n):
            for i in range(n):
                a,b=points[j][i:i+2]
                v,k=points[j+1][i:i+2]
                t=.5+sum(r[2] for r in (a,b,k,v))/(4*max(10,(high-low)*scale))
                yield (a,b,k,v),max(0,min(9,int(t*10)))
                for p,q,edge in [(a,b,j==0),(b,k,i==n-1),(k,v,j==n-1),(v,a,i==0)]:
                    if edge:
                        yield (q,p,(*p[:2],bottom),(*q[:2],bottom)),10
    def strips(rows,river):
        for x,y,u,v,w in rows:
            r=hypot(u-x,v-y)
            if not r:
                continue
            width=min(32,max(3,w*1000/land.size)) if river else max(2.3,min(12,6*1000/land.size))*(1.65 if w==2 else 1)
            m=min(120,ceil(r/min(9,d/2)))
            for breadth,rise,color in ([(width,1.2,0)] if river else [(width+1.1,1.65,0),(width,2,1)]):
                a,b=(y-v)*breadth/r/2,(u-x)*breadth/r/2
                for i in range(m+1):
                    X=x+(u-x)*i/m
                    Y=y+(v-y)*i/m
                    l=(X+a,Y+b,z(X+a,Y+b)+rise)
                    right=(X-a,Y-b,z(X-a,Y-b)+rise)
                    if i:
                        yield (last_l,last_r,right,l),color
                    last_l,last_r=l,right
    def buildings():
        for index,(x,y,u,v,h,tag) in enumerate(geo['buildings']):
            roof=z((x+u)/2,(y+v)/2)+h*scale
            box=[(x,y),(u,y),(u,v),(x,v)]
            if 'context' in geo:
                ring=geo['context']['outlines'][index]
                box=list(zip(ring[::2],ring[1::2]))
            upper=[(*p,roof) for p in box]
            base=[(*p,min(roof-1,z(*p)-1)) for p in box]
            yield upper,1 if h>=25 else 2 if (x+y)%3 else 3
            for i in range(len(box)):
                yield (upper[i],upper[i-1],base[i-1],base[i]),0
    layer('地形剖面',['82ad77','70a474','619769','50865f','457c5c','41795b','5d885e','889d6e','a5ad87','cfcaaf','594e42'],terrain())
    layer('水系示意',['3299b4'],strips(geo['water'],True))
    streets=geo['context']['roads'] if 'context' in geo else city['streets']
    layer('道路',['e3d5b1','4c5c61'],strips(streets,False))
    layer('建筑包络',['c3bfb3','91acb9','e1d9c6','c58862'],buildings())
    return z,scale
