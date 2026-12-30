import { summarize } from './player-totals.js';
import { buildColumnPicker, columnLabel } from './stat-columns.js';

const root = new URL('./', import.meta.url);
const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const number = value => value==null ? '—' : typeof value==='number' ? fmt.format(value) : value;
const normalize = value => value.normalize('NFC').toLowerCase().trim();
const metrics = [
 ['games','Games'], ['wins','Wins'], ['frags','Frags'], ['deaths','Deaths'], ['kd','K/D'],
 ['totalDamage','Damage'], ['accuracy','Accuracy (%)'], ['flagsScored','Captures'],
 ['flagsReturned','Returns'], ['flagCarryKills','Flag carry kills'], ['flagCarryDamage','Flag carry damage']
];
const node = (tag,text,css) => {
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(css)el.className=css;
 return el;
};
const link = (text,href) => {
 const a=node('a',text);a.href=new URL(href,root);return a;
};
function playerUrl(player,scope='',query=''){
 const url=new URL('players/',root);
 if(player)url.searchParams.set('name',player.id);
 if(scope)url.searchParams.set('series',scope);
 if(query)url.searchParams.set('q',query);
 return url.href;
}
function playerMatches(player,query){
 return normalize(player.name).includes(query)||player.aliases.some(alias=>normalize(alias).includes(query));
}
function table(headers,rows,sorting){
 if(!rows.length)return node('p','No results.');
 if(sorting){
  const index=headers.indexOf(sorting.column);
  if(index>=0)rows=[...rows].sort((a,b)=>{
   const key=value=>value instanceof Node?value.textContent:value==='∞'?Infinity:value;
   const x=key(a[index]),y=key(b[index]);
   if(x==null||y==null)return x==null?(y==null?0:1):-1;
   const compare=typeof x==='number'&&typeof y==='number'?(x===y?0:x<y?-1:1):String(x).localeCompare(String(y),undefined,{numeric:true});
   return sorting.direction*compare;
  });
 }
 const t=node('table'),head=t.createTHead().insertRow();
 headers.forEach((title,i)=>{
  const th=node('th',sorting?null:title,i>0?'numeric':'');th.scope='col';
  if(sorting){
   const current=sorting.column===title;
   if(current)th.setAttribute('aria-sort',sorting.direction===1?'ascending':'descending');
   const button=node('button',title+(current?(sorting.direction===1?' ↑':' ↓'):''),'sort-header');
   button.type='button';
   button.onclick=()=>sorting.change(title,i);
   th.append(button);
  }
  head.append(th);
 });
 const body=t.createTBody();
 for(const row of rows){
  const tr=body.insertRow();
  row.forEach((value,i)=>{
   const td=tr.insertCell();
   if(i>0)td.className='numeric';
   if(value instanceof Node)td.append(value);else td.textContent=number(value);
  });
 }
 return t;
}
function sortControls(container,render,column){
 return {column,direction:-1,change(label,index){
  this.direction=this.column===label?-this.direction:index===0?1:-1;
  this.column=label;
  render();
  $(container).querySelectorAll('.sort-header')[index]?.focus({preventScroll:true});
 }};
}
function resultPanel(title,items){
 const panel=node('section',null,'panel');
 panel.append(node('h3',title));
 if(!items.length){panel.append(node('p','No matches.'));return panel;}
 const list=node('ul');
 for(const [a,description] of items){
  const li=node('li');li.append(a,node('span',description));list.append(li);
 }
 panel.append(list);
 return panel;
}
function clanUrl(clan){
 const url=new URL('clans/',root);
 if(clan)url.searchParams.set('name',clan.id);
 return url.href;
}
function clanMatches(clan,q){
 return [clan.id,clan.name,...clan.aliases].some(alias=>normalize(alias).includes(q));
}
function initHub({series,events,players,clans=[]}){
 const bySeries=new Map(series.map(s=>[s.key,s.name]));
 const query=$('query');
 for(const group of series.filter(s=>s.key!=='standalone')){
  const count=events.filter(e=>e.series===group.key).length;
  const playerCount=players.filter(p=>p.events.some(([id])=>events[id].series===group.key)).length;
  const card=node('article',null,'card');
  const links=node('div',null,'card-links');
  links.append(link('Browse events',group.href),link('Player stats',playerUrl(null,group.key)));
  card.append(node('strong',group.name),node('span',count+' events · '+playerCount+' players','meta'),links);
  $('series').append(card);
 }
 for(const event of events.filter(e=>e.series==='standalone')){
  const card=node('article',null,'card');
  const title=node('strong');title.append(link(event.name,event.href));
  card.append(title,node('span',event.mode+' · '+event.games+' recorded games','meta'));
  $('standalone').append(card);
 }
 function render(){
  const q=normalize(query.value);
  $('browse').hidden=Boolean(q);
  $('resultsSection').hidden=!q;
  if(!q){
   $('status').textContent=events.length+' events and divisions · '+players.length+' players';
   return;
  }
  const matchedPlayers=players.filter(p=>playerMatches(p,q));
  const matchedTeams=clans.filter(team=>clanMatches(team,q)).sort((a,b)=>Number(b.id===q)-Number(a.id===q)||a.name.localeCompare(b.name));
  const matchedEvents=events.filter(e=>normalize([e.name,e.mode,bySeries.get(e.series)].join(' ')).includes(q));
  const people=resultPanel('Players',matchedPlayers.slice(0,20).map(p=>[
   link(p.name,playerUrl(p)),p.events.length+' events · '+summarize(p.events.map(([,s])=>s)).games+' recorded games. '+
   ((p.teams??[]).length?'Played for '+[...new Set(p.teams.map(entry=>entry.team))].join(', '):'No recorded team appearances.')
  ]));
  if(matchedPlayers.length>20)people.append(link('View all '+matchedPlayers.length+' matching players',playerUrl(null,'',query.value.trim())));
  const teamPanel=node('section',null,'panel team-results');
  teamPanel.append(node('h3','Teams'));
  if(!matchedTeams.length)teamPanel.append(node('p','No matches.'));
  for(const team of matchedTeams){
   const details=node('details');
   const title=node('strong');title.append(link(team.name,clanUrl(team)));
   teamPanel.append(title);
   details.append(node('summary',team.events.length+' '+(team.events.length===1?'tournament':'tournaments')));
   const list=node('ul');
   for(const id of team.events){
    const event=events[id];
    const item=node('li');item.append(link(event.name,event.href),node('span',bySeries.get(event.series)+' · '+event.mode));list.append(item);
   }
   details.append(list);teamPanel.append(details);
  }
  $('results').replaceChildren(people,teamPanel,resultPanel('Tournaments',matchedEvents.map(e=>[
   link(e.name,e.href),bySeries.get(e.series)+' · '+e.mode+' · '+e.games+' recorded games'
  ])));
  $('status').textContent=matchedPlayers.length+' matching players · '+matchedTeams.length+' matching teams · '+matchedEvents.length+' matching tournaments';
 }
 $('searchForm').addEventListener('submit',event=>{event.preventDefault();render();});
 query.addEventListener('input',render);
 render();
}
function initPlayers({series,events,players}){
 const params=new URLSearchParams(location.search);
 const requested=params.get('series')??'';
 const scope=series.find(item=>item.key===requested);
 const title=scope?.name??'All tournaments';
 const person=players.find(p=>p.id===params.get('name'));
 const eventRows=p=>p.events.filter(([id])=>!scope||events[id].series===scope.key);
 const addOptions=(select,options,value)=>{
  select.replaceChildren(...options.map(([key,name])=>new Option(name,key)));
  select.value=value;
 };
 const scopes=[['','All tournaments'],...series.map(s=>[s.key,s.name])];
 if(params.has('name')&&!person){
  $('status').textContent='Player profile not found.';
  return;
 }
 if(scope)$('nav').append(link(scope.name+' events',scope.href),link(scope.name+' players',playerUrl(null,scope.key)));
 const directory=!person;
 const relevantPlayers=directory?players.filter(p=>eventRows(p).length):[person];
 let recordedDetails=null;
 function entries(p){
  const list=eventRows(p);
  if(!recordedDetails||!Object.hasOwn(recordedDetails.details,p.id))return list;
  const {fields,details}=recordedDetails;
  return list.map(([id,stats])=>{
   const extra={};
   (details[p.id][id]??[]).forEach((value,index)=>{if(value!=null)extra[fields[index]]=value;});
   return [id,{...stats,extra}];
  });
 }
 if(directory){
  $('directory').hidden=false;
  $('directoryColumns').append($('statColumns'));
  $('title').textContent=scope?scope.name+' player stats':'All player stats';
  $('intro').textContent='Choose your stats and click a column heading to sort the player table.';
  addOptions($('scope'),scopes,scope?.key??'');
  $('scope').onchange=()=>{location.href=playerUrl(null,$('scope').value,$('playerQuery').value.trim());};
  $('playerQuery').value=params.get('q')??'';
 }else{
  document.title=person.name+' · '+title+' · Player Stats';
  $('profile').hidden=false;
  $('title').textContent=person.name;
  $('intro').textContent=title+' · Recorded tournament stats';
  $('nav').append(link('Back to player directory',playerUrl(null,scope?.key)));
  const modes=[...new Set(eventRows(person).map(([id])=>events[id].mode))].sort();
  addOptions($('mode'),[['','All modes'],...modes.map(mode=>[mode,mode])],'');
  const participated=new Set(person.events.map(([id])=>events[id].series));
  addOptions($('profileScope'),scopes.filter(([key])=>!key||participated.has(key)||key===scope?.key),scope?.key??'');
  $('profileScope').onchange=()=>{location.href=playerUrl(person,$('profileScope').value);};
 }
 const defaultColumns=metrics.map(([key])=>key);
 const available=new Map(metrics);
 const preferenceKey='sauerbraten-player-profile-columns-v1';
 let saved=null;
 try{
  const stored=JSON.parse(localStorage.getItem(preferenceKey));
  if(Array.isArray(stored))saved=stored;
 }catch{}
 const selectedColumns=new Set(saved??defaultColumns);
 function updateColumns(){
  try{localStorage.setItem(preferenceKey,JSON.stringify([...selectedColumns]));}catch{}
  render();
 }
 function renderPicker(){
  buildColumnPicker($('columnGroups'),available,selectedColumns,updateColumns);
 }
 $('resetColumns').onclick=()=>{
  selectedColumns.clear();
  for(const key of defaultColumns)selectedColumns.add(key);
  renderPicker();updateColumns();
 };
 const sorting={column:'Games',direction:-1,change(title,index){
  sorting.direction=sorting.column===title?-sorting.direction:index===0?1:-1;
  sorting.column=title;
  render();
  $('playerList').querySelectorAll('.sort-header')[index]?.focus({preventScroll:true});
 }};
 function renderDirectory(){
  const query=normalize($('playerQuery').value);
  const matched=relevantPlayers.filter(p=>playerMatches(p,query));
  const totals=matched.map(p=>[p,summarize(entries(p).map(([,stats])=>stats))]);
  const visible=[...available].filter(([key])=>selectedColumns.has(key)&&(!key.startsWith('flag')||totals.some(([,total])=>total[key]!=null)));
  const headers=['Player','Events',...visible.map(([,label])=>label)];
  if(!headers.includes(sorting.column)){sorting.column='Player';sorting.direction=1;}
  $('playerList').replaceChildren(table(headers,totals.map(([p,total])=>[
   link(p.name,playerUrl(p,scope?.key)),eventRows(p).length,...visible.map(([key])=>total[key])
  ]),sorting));
  $('status').textContent=matched.length+' players · '+title;
 }
 function render(){
  if(directory){renderDirectory();return;}
  const selected=entries(person).filter(([id])=>!$('mode').value||events[id].mode===$('mode').value);
  const selectedIds=new Set(selected.map(([id])=>id));
  const teamList=(person.teams??[]).filter(entry=>entry.events.some(id=>selectedIds.has(id)));
  const teamPanel=$('playerTeams');
  teamPanel.hidden=!teamList.length;
  teamPanel.replaceChildren(document.createTextNode('Played for '));
  teamList.forEach((entry,index)=>{
   if(index)teamPanel.append(document.createTextNode(', '));
   teamPanel.append(link(entry.team,clanUrl({id:entry.clan})));
  });
  const total=summarize(selected.map(([,s])=>s));
  const visible=[...available].filter(([key])=>selectedColumns.has(key)&&(!key.startsWith('flag')||total[key]!=null));
  const summaries=visible.filter(([key])=>defaultColumns.includes(key)).map(([key,label])=>{
   const box=node('div',null,'fact');box.append(node('span',label),node('strong',number(total[key])));return box;
  });
  $('facts').replaceChildren(...summaries);
  $('status').textContent=selected.length+' events · '+total.games+' recorded games';
  $('accuracyNote').hidden=!total.games;
  const groupByMode=new Map();
  for(const [id,stats] of selected){
   const mode=events[id].mode;
   if(!groupByMode.has(mode))groupByMode.set(mode,[]);
   groupByMode.get(mode).push(stats);
  }
  const labels=visible.map(([,label])=>label);
  const values=stats=>{const summary=summarize(stats);return visible.map(([key])=>summary[key]);};
  $('modeStats').replaceChildren(table(['Mode',...labels],[...groupByMode].sort().map(([mode,stats])=>[mode,...values(stats)])));
  $('eventStats').replaceChildren(table(['Tournament',...labels],selected.map(([id,stats])=>[
   link(events[id].name,events[id].href),...values([stats])
  ])));
 }
 if(directory)$('playerQuery').oninput=render;else $('mode').onchange=render;
 renderPicker();
 render();
 fetch(new URL('players/stat-columns.json',root)).then(response=>{
  if(!response.ok)throw Error('Additional stats columns could not load.');
  return response.json();
 }).then(({fields,details})=>{
  recordedDetails={fields,details};
  const present=new Set();
  for(const p of relevantPlayers)for(const [,stats] of entries(p))for(const key of Object.keys(stats.extra??{}))present.add(key);
  for(const key of fields)if(present.has(key))available.set(key,columnLabel(key));
  renderPicker();render();
 }).catch(()=>{
  $('columnStatus').hidden=false;
  $('columnStatus').textContent='Additional stats columns could not load.';
 });
}
async function initClans({clans,events,players}){
 const selected=new URLSearchParams(location.search).get('name');
 if(selected&&!clans.some(clan=>clan.id===selected)){
  $('status').textContent='Clan profile not found.';
  return;
 }
 const response=await fetch(new URL('clans/stats.json?v=2',root));
 if(!response.ok)throw Error('Could not load clan stats.');
 const payload=await response.json();
 const details=payload.clans??payload;
 const fields=payload.fields??[];
 const relevant=selected?[details[selected]]:Object.values(details);
 const present=new Set();
 const statRows=entries=>entries.map(([id,stats])=>{
  const {columns,...core}=stats;
  const extra={};
  columns?.forEach((value,index)=>{
   if(value==null)return;
   extra[fields[index]]=value;
   present.add(fields[index]);
  });
  return [id,{...core,extra}];
 });
 for(const record of relevant){
  record.events=statRows(record.events);
  if(selected)record.players=record.players.map(([player,entries])=>[player,statRows(entries)]);
 }
 const available=new Map(metrics);
 for(const field of fields)if(present.has(field))available.set(field,columnLabel(field));
 const defaults=metrics.map(([key])=>key);
 const preferenceKey='sauerbraten-clan-columns-v1';
 const readSetting=key=>{
  try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
 };
 const saveSetting=(key,value)=>{
  try{localStorage.setItem(key,JSON.stringify(value));}catch{}
 };
 const saved=readSetting(preferenceKey);
 const checked=new Set(Array.isArray(saved)?saved:defaults);
 const chosen=()=>[...available].filter(([key])=>checked.has(key));
 function mountPicker(render){
  const update=()=>{saveSetting(preferenceKey,[...checked]);render();};
  const build=()=>buildColumnPicker($('columnGroups'),available,checked,update);
  $('resetClanColumns').onclick=()=>{checked.clear();for(const key of defaults)checked.add(key);build();update();};
  build();
 }
 if(!selected){
  $('intro').textContent='Search for a clan or team to see its tournament history and stats.';
  $('clanDirectory').hidden=false;
  $('clanDirectoryColumns').append($('clanColumns'));
  const viewKey='sauerbraten-clan-full-table-v1';
  const toggle=$('clanFullTable');
  toggle.checked=readSetting(viewKey)===true;
  toggle.onchange=()=>{saveSetting(viewKey,toggle.checked);render();};
  const sorting=sortControls('clanList',render,'Games');
  function render(){
   const query=normalize($('clanQuery').value);
   const matched=clans.filter(clan=>clanMatches(clan,query));
   const full=toggle.checked;
   $('clanColumns').hidden=!full;
   const columns=full?chosen():[['games','Recorded games']];
   const headers=['Clan','Events',...columns.map(([,label])=>label)];
   if(full&&!headers.includes(sorting.column)){sorting.column='Clan';sorting.direction=1;}
   $('clanList').replaceChildren(table(headers,matched.map(clan=>{
    const total=summarize(details[clan.id].events.map(([,stats])=>stats));
    return [link(clan.name,clanUrl(clan)),clan.events.length,...columns.map(([key])=>total[key])];
   }),full?sorting:undefined));
   $('status').textContent=matched.length+' clans and teams';
  }
  $('clanQuery').oninput=render;
  mountPicker(render);
  render();
  return;
 }
 const clan=clans.find(clan=>clan.id===selected);
 const recorded=details[clan.id];
 const byPlayer=new Map(players.map(player=>[player.id,player]));
 const modes=[...new Set(recorded.events.map(([id])=>events[id].mode))].sort();
 $('clanMode').replaceChildren(new Option('All modes',''),...modes.map(mode=>new Option(mode,mode)));
 $('clanMode').onchange=render;
 document.title=clan.name+' · Clan Stats';
 $('title').textContent=clan.name;
 $('intro').textContent='Global clan stats across recorded tournaments.';
 $('clanProfile').hidden=false;
 const sorters=new Map(['clanModes','clanEvents','clanPlayers'].map(id=>[id,sortControls(id,render,'Games')]));
 function sortedTable(id,headers,rows){
  const sorting=sorters.get(id);
  if(!headers.includes(sorting.column)){sorting.column=headers[0];sorting.direction=1;}
  $(id).replaceChildren(table(headers,rows,sorting));
 }
 function render(){
  const mode=$('clanMode').value;
  const filter=entries=>entries.filter(([id])=>!mode||events[id].mode===mode);
  const selected=filter(recorded.events);
  const total=summarize(selected.map(([,stats])=>stats));
  const visible=chosen();
  const labels=visible.map(([,label])=>label);
  const values=rows=>{
   const summary=summarize(rows);
   return visible.map(([key])=>summary[key]);
  };
  $('status').textContent=selected.length+' tournaments · '+total.games+' recorded games';
  $('clanFacts').replaceChildren(...visible.filter(([key])=>defaults.includes(key)).map(([key,label])=>{
   const box=node('div',null,'fact');box.append(node('span',label),node('strong',number(total[key])));return box;
  }));
  const groups=new Map();
  for(const [id,stats] of selected){
   const name=events[id].mode;
   if(!groups.has(name))groups.set(name,[]);
   groups.get(name).push(stats);
  }
  sortedTable('clanModes',['Mode',...labels],[...groups].map(([name,rows])=>[name,...values(rows)]));
  sortedTable('clanEvents',['Tournament',...labels],selected.map(([id,stats])=>[
   link(events[id].name,events[id].href),...values([stats])
  ]));
  const members=recorded.players.map(([id,all])=>[byPlayer.get(id),filter(all).map(([,stats])=>stats)])
   .filter(([player,rows])=>player&&rows.length)
   .sort(([a,x],[b,y])=>summarize(y).games-summarize(x).games||a.name.localeCompare(b.name));
  sortedTable('clanPlayers',['Player',...labels],members.map(([player,rows])=>[
   link(player.name,playerUrl(player)),...values(rows)
  ]));
 }
 mountPicker(render);
 render();
}
try {
 const response=await fetch(new URL('players/index.json?v=team-history',root));
 if(!response.ok)throw Error('Could not load tournament stats.');
 const data=await response.json();
 if(document.body.dataset.page==='clans')await initClans(data);
 else if(document.body.dataset.page==='players')initPlayers(data);else initHub(data);
} catch(error){
 $('status').textContent=error.message;
}
