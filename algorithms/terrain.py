"""Elevation snapshot and line profiles. All propagation distances are in metres."""
import re
from math import floor

INTERVALS={500:16,1000:32,2000:64,5000:128}


def validate(g):
    def num(n,a,b):
        return type(n) is int and a<=n<=b
    if not (isinstance(g,dict) and set(g)-{'context'}==set('lonE6 latE6 size heights buildings water layout source stamp'.split())
            and num(g['lonE6'],72000000,136000000) and num(g['latE6'],3000000,55000000)
            and type(g['size']) is int and g['size'] in INTERVALS
            and g['source']=='terrarium-13' and g['layout'] in (('field','osm') if 'context' in g else ('model','osm','empty'))
            and isinstance(g['stamp'],str) and re.fullmatch('[0-9]{4}-[0-9]{2}-[0-9]{2}',g['stamp'])
            and isinstance(g['heights'],list) and len(g['heights'])==(INTERVALS[g['size']]+1)**2
            and all(num(z,-11000,9000) for z in g['heights'])):
        raise ValueError('terrain snapshot')
    if 'context' in g:
        c=g['context']
        if not (isinstance(c,dict) and set(c)-{'custom','capped','detail'}=={'roads','green','lakes','outlines','version'}
                and isinstance(c['version'],str) and re.fullmatch('[a-zA-Z0-9_-]{1,48}',c['version'])
                and isinstance(c['roads'],list) and len(c['roads'])<=12000
                and all(isinstance(r,list) and len(r)==5 and all(num(n,0,1000) for n in r[:4])
                        and num(r[4],1,2) for r in c['roads'])):
            raise ValueError('map data')
        def point(n):
            return type(n) in (int,float) and 0<=n<=1000
        if any(key in c and c[key] is not True for key in ('custom','capped')):
            raise ValueError('map flags')
        total=0
        for layer,cap,width in [('outlines',3200,256),('green',1600,6000),('lakes',1600,6000)]:
            rows=c[layer]
            if not isinstance(rows,list) or len(rows)>cap:
                raise ValueError('ring count')
            for r in rows:
                if not (isinstance(r,list) and 6<=len(r)<=width and not len(r)%2 and all(point(n) for n in r)):
                    raise ValueError('ring data')
                total+=len(r)
        if total>170000 or not isinstance(g['buildings'],list) or len(g['buildings'])!=len(c['outlines']):
            raise ValueError('building geometry')
    for rows,cap,width in [(g['buildings'],3200 if 'context' in g else 900,6),(g['water'],1000,5)]:
        if not (isinstance(rows,list) and len(rows)<=cap):
            raise ValueError('feature count')
        for r in rows:
            if not (isinstance(r,list) and len(r)==width and all(num(p,0,1000) for p in r[:4])
                    and num(r[4],1,600) and (width==5 or (r[0]<r[2] and r[1]<r[3] and num(r[5],0,1)))):
                raise ValueError('terrain feature')
    if 'context' in g and 'detail' in c:
        if not isinstance(c['detail'],dict):
            raise ValueError('building details')
        for i,parts in c['detail'].items():
            if not (isinstance(i,str) and re.fullmatch('0|[1-9][0-9]{0,3}',i) and int(i)<len(g['buildings'])
                    and isinstance(parts,list) and 1<=len(parts)<=257
                    and num(parts[0],0,g['buildings'][int(i)][4]-1)):
                raise ValueError('building base')
            for ring in parts[1:]:
                if not (isinstance(ring,list) and 6<=len(ring)<=256 and not len(ring)%2 and all(point(x) for x in ring)):
                    raise ValueError('building holes')
                total+=len(ring)
        if total>170000:
            raise ValueError('building detail size')


class Surface:
    def __init__(self,g):
        self.n=INTERVALS[g['size']]
        self.size=g['size']
        self.h=g['heights']
        self.cache={}
        self.links={}

    def at(self,x,y):
        k=(x,y)
        if k not in self.cache:
            if len(self.cache)>160000:
                self.cache.clear()
            self.cache[k]=self.sample(x,y)
        return self.cache[k]

    def sample(self,x,y,den=1):
        n=self.n
        d=den*self.size
        x,y=max(0,min(x*n,d*n)),max(0,min(y*n,d*n))
        i,j=min(n-1,int(x//d)),min(n-1,int(y//d))
        u,v=x-i*d,y-j*d
        a=j*(n+1)+i
        b=a+n+1
        h=self.h
        z=((d-u)*h[a]+u*h[a+1])*(d-v)+((d-u)*h[b]+u*h[b+1])*v
        return floor(z/(d*d)+.5)

    def blocked(self,a,b,z0,z1):
        x,y=a[:2]
        dx,dy=b[0]-x,b[1]-y
        m=max(2,(2*self.n*max(abs(dx),abs(dy))+self.size-1)//self.size)
        return any(self.sample(x*m+dx*i,y*m+dy*i,m)*m>=z0*(m-i)+z1*i for i in range(1,m))

    def relay(self,a,b,node,limit):
        k=(*a,*b,bool(node))
        if k not in self.links:
            if len(self.links)>60000:
                self.links.clear()
            z0=self.at(*a)+(112 if node else 104)
            z1=self.at(*b)+112
            self.links[k]=((a[0]-b[0])**2+(a[1]-b[1])**2+(z1-z0)**2<=limit
                           and not self.blocked(a,b,z0,z1))
        return self.links[k]
