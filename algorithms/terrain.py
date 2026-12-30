"""Elevation snapshot and line profiles. All propagation distances are in metres."""
import re
from math import floor

INTERVALS={500:16,1000:32,2000:64,5000:128}


def validate(g):
    def num(n,a,b):
        return type(n) is int and a<=n<=b
    if not (isinstance(g,dict) and set(g)==set('lonE6 latE6 size heights buildings water layout source stamp'.split())
            and num(g['lonE6'],72000000,136000000) and num(g['latE6'],3000000,55000000)
            and type(g['size']) is int and g['size'] in INTERVALS
            and g['source']=='terrarium-13' and g['layout'] in ('model','osm','empty')
            and isinstance(g['stamp'],str) and re.fullmatch('[0-9]{4}-[0-9]{2}-[0-9]{2}',g['stamp'])
            and isinstance(g['heights'],list) and len(g['heights'])==(INTERVALS[g['size']]+1)**2
            and all(num(z,-11000,9000) for z in g['heights'])):
        raise ValueError('terrain snapshot')
    for rows,cap,width in [(g['buildings'],900,6),(g['water'],1000,5)]:
        if not (isinstance(rows,list) and len(rows)<=cap):
            raise ValueError('feature count')
        for r in rows:
            if not (isinstance(r,list) and len(r)==width and all(num(p,0,1000) for p in r[:4])
                    and num(r[4],1,600) and (width==5 or (r[0]<r[2] and r[1]<r[3] and num(r[5],0,1)))):
                raise ValueError('terrain feature')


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
