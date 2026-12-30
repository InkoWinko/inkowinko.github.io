const additive=['games','wins','frags','deaths','totalDamage','flagsScored','flagsReturned','flagCarryKills','flagCarryDamage','accuracySum','accuracyCount'];

export function summarize(entries){
 const total={games:0,wins:0}, averages=new Map();
 for(const entry of entries){
  for(const key of additive){
   if(Number.isFinite(entry[key]))total[key]=(total[key]??0)+entry[key];
  }
  for(const [key,value] of Object.entries(entry.extra??{})){
   if(Array.isArray(value)){
    const [sum,count]=averages.get(key)??[0,0];
    averages.set(key,[sum+value[0],count+value[1]]);
   }else if(Number.isFinite(value))total[key]=(total[key]??0)+value;
  }
 }
 for(const [key,[sum,count]] of averages)total[key]=count?sum/count:null;
 total.accuracy=total.accuracyCount ? total.accuracySum/total.accuracyCount : null;
 total.kd=total.deaths ? total.frags/total.deaths : total.frags>0 ? '∞' : null;
 return total;
}
