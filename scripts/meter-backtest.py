# Meter backtest (S25). Input: /api/sheets?action=data JSON saved to /home/user/mt/data.json.
# Prices are month-end closes hard-coded from digrin.com (2026-12-05); see the S25 handover entry.
import json
d=json.load(open('/home/user/mt/data.json'))
Q=['Q2 2024','Q3 2024','Q4 2024','Q1 2025','Q2 2025','Q3 2025','Q4 2025','Q1 2026','Q2 2026','Q3 2026']
dem=d['demandByQuarter']; sup={q:d['supplyByQuarter'][q]['leading'] for q in Q}
gap={q:round(dem[q]-sup[q],1) for q in Q}
tf=d['tfPricingByQuarter']
FC=[79.0,76.0]  # Q4'26, Q1'27 forecast gaps (approx, inside range either way)
def zone(g,mn,mx):
    p=round(5+(g-mn)/((mx-mn) or 1)*90)
    return 'safe' if p>66 else 'monitor' if p>33 else 'act'
allg=[gap[q] for q in Q]+FC
hind={q:zone(gap[q],min(allg),max(allg)) for q in Q}
real={}
for i,q in enumerate(Q):
    h=[gap[x] for x in Q[:i+1]]
    real[q]='n/a (1 pt)' if i==0 else zone(gap[q],min(h),max(h))
# month-end prices; WDC pre-spin, SNDK post (8:1 split Nov 2026 -> x8)
WDC={'2024-08':65.59,'2024-11':72.99,'2025-02':48.93,'2025-05':51.55}
SNDK={'2025-02':46.85,'2025-05':37.69,'2025-08':52.47,'2025-11':223.28,'2026-02':635.36,'2026-05':1694.98,'2026-08':1566.70,'2026-11':90.09*8}
SOXX={'2024-08':231.14,'2024-11':215.40,'2025-02':208.52,'2025-05':204.94,'2025-08':245.32,'2025-11':296.74,'2026-02':352.29,'2026-05':569.08,'2026-08':511.04}
months=['2024-08','2024-11','2025-02','2025-05','2025-08','2025-11','2026-02','2026-05','2026-08','2026-11','2027-02','2027-05']
def px(entry,m):
    if entry<'2025-02': # WDC holder: WDC + 1/3 SNDK after spin
        if m<'2025-02': return WDC.get(m)
        return WDC[m]+SNDK[m]/3 if m in WDC and m in SNDK else None
    return SNDK.get(m)
def ret(a,b): return None if a is None or b is None else round((b/a-1)*100)
rows=[]
for i,q in enumerate(Q):
    e=months[i]; r={}
    for k in (1,2):
        x=months[i+k]; r[k]=ret(px(e,e),px(e,x)); r['s%d'%k]=ret(SOXX.get(e),SOXX.get(x))
    nq=[tf.get(Q[i+k]) if i+k<len(Q) else None for k in (1,2)]
    g=gap[q]; prev=gap[Q[i-1]] if i else None; prev2=gap[Q[i-2]] if i>1 else None
    narrow2 = i>1 and g<prev<prev2
    conv = i>1 and sup[q]>sup[Q[i-1]]>sup[Q[i-2]] and dem[q]<dem[Q[i-2]]
    rows.append(dict(q=q,dem=dem[q],sup=sup[q],gap=g,hind=hind[q],real=real[q],lt0=g<0,lt25=g<25,narrow2=narrow2,conv=conv,entry=e,r1=r[1],r2=r[2],s1=r['s1'],s2=r['s2'],tf1=nq[0],tf2=nq[1]))
for r in rows: print(r)
json.dump(rows,open('/home/user/mt/rows.json','w'))
