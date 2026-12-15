
import sys; sys.path.insert(0,'/workspace/yvo-branding/src')
from avatar_frames import *
st=sys.argv[1]; ts=[float(x) for x in sys.argv[3:]]
n=len(ts); cols=6; rows=[[(st,T) for T in ts[i:i+cols]] for i in range(0,n,cols)]
shot(page(rows),sys.argv[2],cols*220,len(rows)*220)

