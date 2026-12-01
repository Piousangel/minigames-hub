# 노을 새총 G1-2 규칙 v2 참조 시뮬(문서 증거용, 제품 코드 아님). 실행: python3 docs/team/specs/tools/dusk_sling_stats.py
# Dusk Sling G1-2 rules v2 reference sim (scratch, not product code)
import math, sys
S=256; W=15; H=18; G=8; K=16; LX=7*S+S//2; LY=1*S+S//2
MAT={'petal':(1,14),'earth':(3,20),'pot':(6,28)}  # (push P, break B)
COS=[round(1024*math.cos(math.radians(a))) for a in range(181)]
SIN=[round(1024*math.sin(math.radians(a))) for a in range(181)]
def vel(a,p):
    v=K*p
    vx=(v*abs(COS[a]))>>10; vx=vx if COS[a]>=0 else -vx
    vy=(v*SIN[a])>>10
    return vx,vy
def shots():
    return [(a,p) for a in range(10,171) for p in range(3,16)]
class Body:
    def __init__(s,i,kind,mat,cells): s.id=i;s.kind=kind;s.mat=mat;s.cells=list(cells)
def mk(spec):
    bodies=[Body(i,*b) for i,b in enumerate(spec['bodies'])]
    return set(spec['fixed']), bodies
def occ(bodies):
    m={}
    for b in bodies:
        for c in b.cells: m[c]=b
    return m
def is_fixed(fixed,c):
    x,y=c
    return y<=0 or c in fixed
def flight(qx,qy,fixed,bodies,trace=None):
    x,y=LX,LY; vx,vy=vel(qx,qy)
    m=occ(bodies)
    for t in range(1,601):
        cx0,cy0=x//S,y//S
        x+=vx; y+=vy
        cx1,cy1=x//S,y//S
        if trace is not None: trace.append((t,x,y,vx,vy,cx1,cy1))
        if x<0 or x>=W*S: return None
        cand=[]
        if cx1!=cx0 and cy1!=cy0: cand=[((cx1,cy0),'side'),((cx0,cy1),'vert'),((cx1,cy1),'side')]
        elif cx1!=cx0: cand=[((cx1,cy1),'side')]
        elif cy1!=cy0: cand=[((cx1,cy1),'vert')]
        for c,face in cand:
            if is_fixed(fixed,c): return ('fixed',c,face,vx,vy,t)
            if c in m: return ('body',m[c],c,face,vx,vy,t)
        vy-=G
    return None
def supports_of(b,m,fixed):
    res=set(); fix=False
    for (x,y) in b.cells:
        c=(x,y-1)
        if c in b.cells: continue
        if is_fixed(fixed,c): fix=True
        elif c in m and m[c] is not b: res.add(m[c])
    return res,fix
def carried(b,bodies,fixed):
    grp={b}; changed=True
    while changed:
        changed=False; m=occ(bodies)
        for o in bodies:
            if o in grp: continue
            sup,fix=supports_of(o,m,fixed)
            if sup and not fix and sup<=grp: grp.add(o); changed=True
    return grp
def push(b,I,d_,bodies,fixed,log,depth=0):
    """side push of body b with impact I in direction d_ (+1/-1). returns True if moved."""
    P,B=MAT[b.mat] if b.kind!='sun' else (1,10**9)
    if I<P: log.append(('nopush',b.id,I)); return False
    steps=1 if (b.kind=='sun' or I<P+8) else 2
    grp=carried(b,bodies,fixed); moved=False
    for s in range(steps):
        ok=step(grp,d_,I,bodies,fixed,log,depth)
        if not ok: break
        moved=True
    return moved
def step(grp,d_,I,bodies,fixed,log,depth):
    for attempt in range(2):
        m=occ(bodies); blocker=None; fixblk=False
        cells=sorted([c for b in grp for c in b.cells],key=lambda c:(c[1],-c[0]*d_))  # 아래 줄부터, 같은 줄은 밀린 방향 앞 칸부터
        fixblk=any(0<=x+d_<W and is_fixed(fixed,(x+d_,y)) for (x,y) in cells)  # 고정 막힘을 먼저 본다
        if not fixblk:
            for (x,y) in cells:
                t=(x+d_,y)
                if t in m and m[t] not in grp: blocker=m[t]; break
        if fixblk: log.append(('blocked_fixed',)); return False
        if blocker is None:
            for b in grp: b.cells=[(x+d_,y) for x,y in b.cells]
            for b in list(grp):
                if any(not(0<=x<W) for x,y in b.cells):  # 한 칸이라도 판 밖이면 몸 전체가 사라짐
                    log.append(('out',b.id,b.kind)); bodies.remove(b); grp.discard(b)
            return True
        if attempt==1 or depth>=8: return False
        I2=I*7//10; log.append(('transfer',blocker.id,I2))
        if not push(blocker,I2,d_,bodies,fixed,log,depth+1): return False
    return False
def topple(p,I,d_,bodies,fixed,log):
    x=p.cells[0][0]; y=min(c[1] for c in p.cells)
    for attempt in range(2):
        m=occ(bodies); tg=[(x+d_*k,y) for k in (1,2,3)]
        blk=None
        for t in tg:
            if not(0<=t[0]<W) or is_fixed(fixed,t): log.append(('topple_fixed',)); return False
            if t in m and m[t] is not p: blk=m[t]; break
        if blk is None:
            p.cells=tg; p.kind='lying'; log.append(('topple',p.id)); return True
        if attempt==1: return False
        I2=I*7//10; log.append(('transfer',blk.id,I2)); push(blk,I2,d_,bodies,fixed,log,1)
    return False
def settle(bodies,fixed):
    moved=True
    while moved:
        moved=False
        for b in sorted(bodies,key=lambda b:(min(c[1] for c in b.cells),min(c[0] for c in b.cells))):
            m=occ(bodies); sup,fix=supports_of(b,m,fixed)
            if not sup and not fix:
                b.cells=[(x,y-1) for x,y in b.cells]; moved=True
def resolve(hit,bodies,fixed,log):
    if hit is None or hit[0]=='fixed': return None
    _,b,c,face,vx,vy,t=hit
    I=(abs(vx)+abs(vy))//16
    d_=1 if vx>0 else -1
    first=b.kind if b.kind!='block' else 'block@%d'%c[1]
    if b.kind!='sun':
        P,B=MAT[b.mat]
        if I>=B: bodies.remove(b); log.append(('break',b.id)); return first
    if face!='side': log.append(('vert_nothing',b.id,I)); return first
    if b.kind=='pillar' and c[1]>=min(cc[1] for cc in b.cells)+1 and I>=MAT[b.mat][0]:
        topple(b,I,d_,bodies,fixed,log)
    else:
        push(b,I,d_,bodies,fixed,log)
    return first
def ledge_min(fixed): return min(y for x,y in fixed)
def run(spec,qx,qy,trace=None):
    fixed,bodies=mk(spec); log=[]
    hit=flight(qx,qy,fixed,bodies,trace)
    first=resolve(hit,bodies,fixed,log)
    settle(bodies,fixed)
    sun=[b for b in bodies if b.kind=='sun']
    ok=bool(sun) and sun[0].cells[0][1]<ledge_min(fixed)
    return ok,first,hit,log,bodies
T1={'fixed':[(10,7)],'bodies':[('block','petal',[(10,8)]),('block','petal',[(10,9)]),('block','petal',[(10,10)]),('sun',None,[(10,11)])]}
T5={'fixed':[(1,9),(2,9),(3,9),(4,9)],'bodies':[('pillar','earth',[(4,10),(4,11),(4,12)]),('block','petal',[(1,10)]),('sun',None,[(1,11)])]}
