// Run from the repository with Node.js after adding event data or name fixes.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '../tournaments');
const read = file => JSON.parse(fs.readFileSync(path.join(root,file), 'utf8'));
const applyNames = vm.runInNewContext(fs.readFileSync(path.join(root,'name-fixes.js'),'utf8')+'\napplyTournamentNameFixes;');
const series = [
 { key:'standalone', name:'Standalone tournaments', href:'standalone/' },
 { key:'sauerduels', name:'SauerDuels', href:'sauerduels/' },
 { key:'scl', name:'SCL', href:'series/?id=scl' },
 { key:'ecs', name:'eCS', href:'series/?id=ecs' },
 { key:'sts', name:'STS', href:'series/?id=sts' }
];
const seriesManifest = read('series/events.json');
const lists = [read('standalone/events.json'),read('sauerduels/events.json'),...series.slice(2).map(s=>seriesManifest[s.key])];
const modes = {instagib:'Insta',efficiency:'Effic','efficiency ctf':'Effic CTF','effic ctf':'Effic CTF',ffa:'FFA'};
const events = [];
const players = new Map();
const slug = name => name.trim().normalize('NFC').toLowerCase();
const clans = new Map();
const clanLabels = new Map(Object.entries({
 '!s':'!s',rb:'RB',sp4nk:'sp4nk',sq:'sQ',dk:'DK',dm:'DM',av:'AV',w00p:'w00p',og:'OG'
}));
function clan(team,eventId){
 const tag=slug(team).replace(/^\[|\]/g,'');
 const base=tag.replace(/\s*#?\s*\d+$/,'');
 const temporary=/^(?:mix(?:\s*team)?\s*\d*|mx|xtra)$/.test(tag);
 const id=temporary?tag+':'+eventId:clanLabels.has(base)?base:tag;
 if(!clans.has(id))clans.set(id,{id,name:clanLabels.get(id)??team,aliases:new Set(),events:new Map(),players:new Map()});
 const entry=clans.get(id);
 entry.aliases.add(team);
 return entry;
}
const core = ['frags','deaths','totalDamage'];
const flagStats = ['flagsScored','flagsReturned','flagCarryKills','flagCarryDamage'];
const weapons = ['fi','sg','cg','rl','ri','gl','pi'];
const extraFields = [
 ...['acc','dmg','kills','hit','usg','net','tms'].flatMap(suffix=>weapons.map(weapon=>weapon+'_'+suffix)),
 'suicides','teamkills','totalNet','totalHits','totalTms','flagsStolen','flagsDropped','averageFlagHoldTime',
 'averageLifetime','averagePlayerSpeed','totalDistanceTravelled','totalJumpCount','totalTimeInAir','totalTimeOnGround',
 'teleportUsage','jumppadUsage','totalItemsPickedUp','totalHealthPickedUp','totalHealthBoostsPickedUp',
 'totalGreenArmoursPickedUp','totalYellowArmoursPickedUp','totalQuadDamagesPickedUp','quadDamageTotalTime','quadDamageTotalDamage'
];
const isAverage = key=>key.startsWith('average')||/_(acc|usg)$/.test(key);
const details = Object.create(null);
function collectDetails(slots,rows,isFlagMode){
 extraFields.forEach((key,i)=>{
  if(!isFlagMode&&/flag/i.test(key))return;
  const values=rows.map(r=>r[key]).filter(Number.isFinite);
  if(!values.length)return;
  const sum=values.reduce((a,b)=>a+b,0);
  if(isAverage(key)){
   const [total,count]=slots[i]??[0,0];
   slots[i]=[total+sum/values.length,count+1];
  }else slots[i]=(slots[i]??0)+sum;
 });
}

function player(name,rank=0) {
 if(typeof name!=='string' || !name.trim())return null;
 const id=slug(name);
 if(!players.has(id))players.set(id,{name:name.trim(),rank,aliases:new Set(),events:new Map(),teams:new Map()});
 const entry=players.get(id);
 if(rank>entry.rank){entry.aliases.add(entry.name);entry.name=name.trim();entry.rank=rank;}
 if(name.trim()!==entry.name)entry.aliases.add(name.trim());
 return entry;
}
function statsFor(entry,eventId) {
 if(!entry.events.has(eventId))entry.events.set(eventId,{games:0,wins:0,accuracySum:0,accuracyCount:0});
 return entry.events.get(eventId);
}
function addGame(stats,rows,isFlagMode,hasLoser) {
 stats.games++;
 if(hasLoser&&rows.every(r=>r.winLoss==='win'))stats.wins++;
 const fields=isFlagMode ? [...core,...flagStats] : core;
 for(const key of fields){
  const values=rows.map(r=>r[key]).filter(Number.isFinite);
  if(values.length)stats[key]=(stats[key]??0)+values.reduce((a,b)=>a+b,0);
 }
 const accuracy=rows.map(r=>r.accuracy).filter(Number.isFinite);
 if(accuracy.length){
  stats.accuracySum+=accuracy.reduce((a,b)=>a+b,0)/accuracy.length;
  stats.accuracyCount++;
 }
}
for(const [i,scope] of series.entries()) {
 for(const meta of lists[i]){
  const id=meta.id??meta.number;
  const filename=id.toString().padStart(2,'0')+'.json';
  const source=i<2 ? scope.key+'/data/'+filename : 'series/data/'+scope.key+'-'+id+'.json';
  const raw=read(source);
  const corrected=applyNames(raw);
  const href=i<2 ? scope.key+'/event.html?id='+id : 'standalone/event.html?series='+scope.key+'&id='+id;
  const mode=modes[meta.mode.toLowerCase()]??meta.mode;
  const eventId=events.length;
  const teams=corrected.rosters ? [...new Set([
   ...Object.keys(corrected.rosters),
   ...corrected.rounds.flatMap(round=>round.matches.flatMap(match=>match.players))
  ])] : [];
  events.push({name:meta.name,mode,series:scope.key,href,games:meta.counts.demos,date:meta.date??null,teams});
  for(const name of teams)if(typeof name==='string'&&name.trim())statsFor(clan(name,eventId),eventId);
  for(const roster of Object.values(corrected.rosters??{}))for(const name of roster){
   const entry=player(name,1);
   if(entry)statsFor(entry,eventId);
  }
  for(const round of corrected.rounds)for(const match of round.matches){
   if(!corrected.rosters)for(const name of match.players){
    const entry=player(name,1);
    if(entry)statsFor(entry,eventId);
   }
   for(const game of match.games){
    const participants=new Map();
    for(const row of game.rows){
     const name=row.participant||row.playerName;
     const entry=player(name,2);
     if(!entry)continue;
     if(row.playerName && row.playerName!==entry.name)entry.aliases.add(row.playerName);
     if(!participants.has(entry))participants.set(entry,[]);
     participants.get(entry).push(row);
    }
    const hasLoser=game.rows.some(row=>row.winLoss==='loss');
    const isFlagMode=/ctf/i.test(mode);
    const clanRows=new Map();
    for(const row of game.rows){
     if(!row.tournamentTeam)continue;
     const registered=clan(row.tournamentTeam,eventId);
     const member=players.get(slug(row.participant||row.playerName||''));
     if(member){
      const team=row.tournamentTeam;
      const tag=slug(team).replace(/^\[|\]/g,'');
      const key=registered.id+'\0'+tag;
      if(!member.teams.has(key))member.teams.set(key,{clan:registered.id,team,events:new Set()});
      member.teams.get(key).events.add(eventId);
     }
     if(!clanRows.has(registered))clanRows.set(registered,[]);
     clanRows.get(registered).push(row);
    }
    for(const [registered,rows] of clanRows){
     const stats=statsFor(registered,eventId);
     const oldSum=stats.accuracySum,oldCount=stats.accuracyCount;
     addGame(stats,rows,isFlagMode,hasLoser);
     const perPlayer=new Map();
     for(const row of rows){
      const name=row.participant||row.playerName;
      if(!name?.trim())continue;
      const id=slug(name);
      if(!registered.players.has(id))registered.players.set(id,{events:new Map()});
      if(!perPlayer.has(id))perPlayer.set(id,[]);
      perPlayer.get(id).push(row);
     }
     stats.accuracySum=oldSum;
     stats.accuracyCount=oldCount;
     for(const [id,playerRows] of perPlayer){
      const memberStats=statsFor(registered.players.get(id),eventId);
      const priorSum=memberStats.accuracySum,priorCount=memberStats.accuracyCount;
      addGame(memberStats,playerRows,isFlagMode,hasLoser);
      collectDetails((stats.columns??=[]),playerRows,isFlagMode);
      collectDetails((memberStats.columns??=[]),playerRows,isFlagMode);
      stats.accuracySum+=memberStats.accuracySum-priorSum;
      stats.accuracyCount+=memberStats.accuracyCount-priorCount;
     }
    }
    for(const [entry,rows] of participants){
     addGame(statsFor(entry,eventId),rows,isFlagMode,hasLoser);
     const fields=(details[slug(entry.name)]??=Object.create(null));
     collectDetails((fields[eventId]??=[]),rows,isFlagMode);
    }
   }
  }
 }
}
const directory=[...players.entries()].map(([id,p])=>({
 id,name:p.name,aliases:[...p.aliases].filter(a=>a!==p.name),events:[...p.events],
 teams:[...p.teams.values()].map(entry=>({...entry,events:[...entry.events]})).sort((a,b)=>a.team.localeCompare(b.team))
})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
const clanIndex=[...clans.entries()].map(([id,c])=>({
 id,name:c.name,aliases:[...c.aliases],events:[...c.events.keys()]
})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
const clanEntries=entries=>[...entries].map(([id,stats])=>[id,{
 ...stats,columns:stats.columns?.map(value=>Array.isArray(value)?[round(value[0]),value[1]]:round(value))
}]);
const round=value=>Number.isFinite(value)?Number(value.toFixed(4)):value;
const clanStats=Object.fromEntries([...clans].map(([id,c])=>[id,{
 events:clanEntries(c.events),players:[...c.players].map(([player,entry])=>[player,clanEntries(entry.events)])
}]));
fs.mkdirSync(path.join(root,'clans'),{recursive:true});
fs.writeFileSync(path.join(root,'clans/stats.json'),JSON.stringify({fields:extraFields,clans:clanStats})+'\n');
fs.writeFileSync(path.join(root,'players/index.json'),JSON.stringify({series,events,players:directory,clans:clanIndex})+'\n');
for(const events of Object.values(details))for(const slots of Object.values(events)){
 for(let i=0;i<slots.length;i++){
  if(Array.isArray(slots[i]))slots[i][0]=Number(slots[i][0].toFixed(4));
  else if(Number.isFinite(slots[i]))slots[i]=Number(slots[i].toFixed(4));
 }
}
fs.writeFileSync(path.join(root,'players/stat-columns.json'),JSON.stringify({fields:extraFields,details})+'\n');
console.log(directory.length+' players across '+events.length+' events and divisions.');
