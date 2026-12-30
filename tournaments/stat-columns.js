const weapons={fi:'Fist',sg:'Shotgun',cg:'Chaingun',rl:'Rocket launcher',ri:'Rifle',gl:'Grenade launcher',pi:'Pistol'};
const weaponStats={
 acc:['Accuracy','accuracy (%)'],dmg:['Damage','damage'],kills:['Kills','kills'],hit:['Hits','hits'],
 usg:['Damage share','damage share (%)'],net:['Net damage','net damage'],tms:['Missed attacks','missed attacks']
};

export function columnLabel(key){
 const [weapon,stat]=key.split('_');
 if(weapons[weapon]&&weaponStats[stat])return weapons[weapon]+' '+weaponStats[stat][1];
 return key[0].toUpperCase()+key.slice(1).replace(/([a-z])([A-Z])/g,'$1 $2');
}

export function buildColumnPicker(container,metrics,selected,update){
 container.replaceChildren();
 const inputs=[];
 function element(tag,text){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  return node;
 }
 function group(title){
  const fieldset=element('fieldset');
  fieldset.append(element('legend',title));container.append(fieldset);
  return fieldset;
 }
 function control(container,label,keys){
  const field=element('label'),input=element('input');
  input.type='checkbox';inputs.push({input,keys});
  input.onchange=()=>{
   for(const key of keys){if(input.checked)selected.add(key);else selected.delete(key);}
   sync();update();
  };
  field.append(input,document.createTextNode(label));container.append(field);
 }
 function sync(){
  for(const {input,keys} of inputs){
   const count=keys.filter(key=>selected.has(key)).length;
   input.checked=count===keys.length;
   input.indeterminate=count>0&&count<keys.length;
  }
 }
 const weaponKeys=new Set();
 const weaponFields=group('Weapon stats');
 for(const [suffix,[title]] of Object.entries(weaponStats)){
  const keys=Object.keys(weapons).map(weapon=>weapon+'_'+suffix).filter(key=>metrics.has(key));
  if(!keys.length)continue;
  for(const key of keys)weaponKeys.add(key);
  control(weaponFields,'Show '+title+' (all weapons)',keys);
  const individual=element('details');
  individual.append(element('summary','Choose weapons for '+title.toLowerCase()));
  for(const key of keys)control(individual,metrics.get(key),[key]);
  weaponFields.append(individual);
 }
 weaponFields.hidden=!weaponKeys.size;
 const groups=new Map();
 for(const [key,label] of metrics){
  if(weaponKeys.has(key))continue;
  const title=/flag/i.test(key)?'Flag stats':
   /speed|distance|ground|inair|jump|teleport/i.test(key)?'Movement':
    /pickup|picked|quad|armour|health/i.test(key)?'Items and power-ups':'Overall stats';
  if(!groups.has(title))groups.set(title,group(title));
  control(groups.get(title),label,[key]);
 }
 if(groups.has('Overall stats'))container.prepend(groups.get('Overall stats'));
 sync();
}
