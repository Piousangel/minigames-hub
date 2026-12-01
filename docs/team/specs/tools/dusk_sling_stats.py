import sys,math
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from dusk_sling_refsim import *
from collections import Counter
def Phi(z): return 0.5*(1+math.erf(z/math.sqrt(2)))
def stats(name,spec,sig=6):
    sh=shots(); succ={}; cause=Counter(); hitc=Counter()
    for q in sh:
        ok,first,hit,log,_=run(spec,*q)
        succ[q]=ok; hitc[first]+=1
        if ok: cause[first]+=1
    n=len(sh); s=sum(succ.values())
    best=(0,None)
    for (a,p) in sh:
        L=p*10; sa=math.degrees(math.atan(sig/L)); sp=sig/10
        pr=0
        for da in range(-8,9):
            for dp in (-2,-1,0,1,2):
                q=(a+da,p+dp)
                if succ.get(q):
                    pa=Phi((da+0.5)/sa)-Phi((da-0.5)/sa); pp=Phi((dp+0.5)/sp)-Phi((dp-0.5)/sp)
                    pr+=pa*pp
        if pr>best[0]: best=(pr,(a,p))
    r1=s/n
    print(f"{name}: valid={n} success={s} oneShotRate={r1:.3f} P*={best[0]:.3f} at {best[1]} random3~{1-(1-r1)**3:.3f}")
    print("  success by first hit:",dict(cause)); print("  all hits:",dict(hitc))
    print(f"  snipe share={cause.get('sun',0)/s if s else 0:.3f}")
    return succ
def random3(spec,N=3000,seed=1):
    import random
    rnd=random.Random(seed); sh=shots(); win=0
    for _ in range(N):
        fixed,bodies=mk(spec); ok=False
        for k in range(3):
            log=[]; h=flight(*rnd.choice(sh),fixed,bodies); resolve(h,bodies,fixed,log); settle(bodies,fixed)
            s=[b for b in bodies if b.kind=='sun']
            if not s: break
            if s[0].cells[0][1]<ledge_min(fixed): ok=True; break
        win+=ok
    return win/N
if __name__=='__main__':
    for nm,sp in (('T1',T1),('T5',T5)):
        stats(nm,sp); print(f'  random bot 3 shots (state carried, 3000 runs, seed 1) = {random3(sp):.3f}')
