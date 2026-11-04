const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const [project,total] of [['',47],['zodiac',12],['eto',12],['month',12],['birthday',31],['mbti',16]]){
 const els=new Map(),stored=new Map(),ctx=new Proxy({measureText:s=>({width:String(s).length*10})},{get:(o,k)=>k in o?o[k]:()=>{}});
 function el(){return {value:'',style:{},handlers:{},append(){},replaceChildren(){},setAttribute(){},addEventListener(k,f){this.handlers[k]=f},getContext(){return ctx},getBoundingClientRect(){return {left:0,top:0,width:this.width,height:this.height}}}}
 const window={addEventListener(){}};
 const sandbox={structuredClone,window,document:{body:{dataset:{project}},getElementById(id){if(!els.has(id))els.set(id,el());return els.get(id)},createElement:el,dispatchEvent(){}},Event,localStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)},Path2D:class{arc(){}moveTo(){}lineTo(){}closePath(){}},Image:class{}};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync('map-data.js','utf8')+'\n'+fs.readFileSync('app.js','utf8'),sandbox);
 const app=window.endurance;assert.equal(app.total,total);const name=app.names[0],key=vm.runInContext('STORAGE_KEY',sandbox);vm.runInContext(`changeCount(${JSON.stringify(name)},2)`,sandbox);assert.equal(app.getState().counts[name],2);
 const local=stored.get(key),common=stored.get('endurance-shared-settings-v1');let operation;
 window.enduranceSharing={active:true,changeCount(...args){operation=args}};
 vm.runInContext(`changeCount(${JSON.stringify(name)},3,1)`,sandbox);assert.equal(operation[2],1);assert.equal(app.getState().counts[name],2);
 const shared=app.getState();shared.counts[name]=5;shared.target=3;shared.condition='shared';app.applyShared(shared);assert.equal(vm.runInContext('selected.size',sandbox),1);assert.equal(stored.get(key),local);assert.equal(stored.get('endurance-shared-settings-v1'),common);
 app.persistProgress();assert.equal(JSON.parse(stored.get(key)).counts[name],5);assert.equal(stored.get('endurance-shared-settings-v1'),common);
}
console.log('PASS: all 6 modes, shared count interception, remote progress, separate local/common state, explicit owner persistence.');
