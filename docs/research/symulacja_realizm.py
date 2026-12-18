import numpy as np
from scipy import stats
rng=np.random.default_rng(20261217)
def one(n=10,k=12,mu=np.log(1.35),su=0.25,se=0.45):
    u=rng.normal(0,su,n)
    est=rng.lognormal(np.log(45),0.6,(n,k))           # minutes
    lr=mu+u[:,None]+rng.normal(0,se,(n,k))            # log(actual/estimate)
    act=est*np.exp(lr)
    return est,act,lr
R=3000; cov_t=cov_b=0; w_t=w_b=0
B=1000
for r in range(R):
    est,act,lr=one()
    m=lr.mean(1); x=m.mean()
    se=m.std(ddof=1)/np.sqrt(10); tq=stats.t.ppf(.975,9)
    cov_t+= abs(x-np.log(1.35))<=tq*se; w_t+=2*tq*se
    bs=rng.choice(m,(B,10)).mean(1); lo,hi=np.percentile(bs,[2.5,97.5])
    cov_b+= lo<=np.log(1.35)<=hi; w_b+=hi-lo
print("coverage t",cov_t/R,"width",w_t/R," bootstrap-percentile",cov_b/R,"width",w_b/R)
# backtest of realism coefficient: first 6 tasks per person = training (median of past ratios), last 6 = test; also expanding
mae0=[];mae1=[]
for r in range(2000):
    est,act,lr=one()
    tr=slice(0,6); te=slice(6,12)
    c=np.median(np.exp(lr[:,tr]),axis=1,keepdims=True)  # per-person realism coefficient
    mae0.append(np.median(np.abs(act[:,te]-est[:,te])/1)); mae1.append(np.median(np.abs(act[:,te]-c*est[:,te])))
print("median AE (min) raw",np.mean(mae0),"corrected",np.mean(mae1),"reduction %",100*(1-np.mean(mae1)/np.mean(mae0)))
# MAPE sensitivity: asymmetry
est,act,lr=one(); 
# power-ish: Wilcoxon sign test min p for n=10
from scipy.stats import wilcoxon
print("min exact two-sided Wilcoxon p, n=10:",wilcoxon(np.arange(1,11),method='exact').pvalue)
