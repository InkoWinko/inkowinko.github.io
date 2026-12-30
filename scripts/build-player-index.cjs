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
const core = ['frags','deaths','totalDamage'];
const flagStats = ['flagsScored','flagsReturned','flagCarryKills','flagCarryDamage'];

function player(name,rank=0) {
 if(typeof name!=='string' || !name.trim())return null;
 const id=slug(name);
 if(!players.has(id))players.set(id,{name:name.trim(),rank,aliases:new Set(),events:new Map()});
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
  events.push({name:meta.name,mode,series:scope.key,href,games:meta.counts.demos,date:meta.date??null});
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
    for(const [entry,rows] of participants)addGame(statsFor(entry,eventId),rows,/ctf/i.test(mode),hasLoser);
   }
  }
 }
}
const directory=[...players.entries()].map(([id,p])=>({
 id,name:p.name,aliases:[...p.aliases].filter(a=>a!==p.name),events:[...p.events]
})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
fs.writeFileSync(path.join(root,'players/index.json'),JSON.stringify({series,events,players:directory})+'\n');
console.log(directory.length+' players across '+events.length+' events and divisions.');
