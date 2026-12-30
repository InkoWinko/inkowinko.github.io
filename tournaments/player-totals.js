const additive=['games','wins','frags','deaths','totalDamage','flagsScored','flagsReturned','flagCarryKills','flagCarryDamage','accuracySum','accuracyCount'];

export function summarize(entries){
 const total={games:0,wins:0};
 for(const entry of entries)for(const key of additive){
  if(Number.isFinite(entry[key]))total[key]=(total[key]??0)+entry[key];
 }
 total.accuracy=total.accuracyCount ? total.accuracySum/total.accuracyCount : null;
 total.kd=total.deaths ? total.frags/total.deaths : total.frags>0 ? '∞' : null;
 return total;
}
