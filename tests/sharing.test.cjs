const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
function setup(total=47){
 const elements=new Map(),saved=new Map(),queued=[];let state={theme:'mint',target:2,condition:'フォロー',layout:'map',counts:{},conditionImage:'',rescueImage:'',obstacleImage:''},writes=0;
 const element=()=>({value:'',hidden:false,children:[],classList:{toggle(){},add(){}},querySelector(){return element()},setAttribute(){},querySelectorAll(){return []},append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},showModal(){},close(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)};
 const app={project:'prefecture',names:Array.from({length:total},(_,i)=>'項目'+i),total,title:'耐久企画',getState:()=>structuredClone(state),applyShared:value=>{state=structuredClone(value)},persistProgress(){writes++},redraw(){},status(){}};
 const storage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)};
 const sandbox={window:{endurance:app},document:{getElementById:get,createElement:element,querySelector:element,querySelectorAll:()=>[],body:{classList:{toggle(){},add(){}}}},location:{href:'https://miso-eg.github.io/endurance-project-tool/'},URL,URLSearchParams,localStorage:storage,sessionStorage:storage,structuredClone,crypto:webcrypto,AbortController,setTimeout,clearTimeout,clearInterval,setInterval:()=>1,Image:class{},confirm:()=>true,fetch:async(url,options)=>{const handler=queued.shift();assert(handler,'Unexpected request');return handler(url,options)}};
 const source=fs.readFileSync('sharing.js','utf8').replace("if(window.endurance)start().catch(report);else document.addEventListener('endurance-ready',()=>start().catch(report),{once:true});","app=window.endurance;window.test={makePacket,decode,accept,mutate,sync,endSharing,controls,getRoom:()=>room,setToken:value=>{token=value}};");
 vm.createContext(sandbox);vm.runInContext(source,sandbox);return{test:sandbox.window.test,share:sandbox.window.enduranceSharing,app,queued,get,state:()=>state,writes:()=>writes,saved};
}
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
(async()=>{
 for(const total of [12,16,31,47]){const t=setup(total),packet=await t.test.makePacket();assert.equal(packet.payload.board.panels.length,total);assert.equal(packet.payload.board.rows.reduce((a,b)=>a+b,0),total);assert(packet.payload.board.rows.every(n=>n<=12));assert.equal(packet.payload.board.theme,'blue');const meta={id:webcrypto.randomUUID(),role:'admin',revision:1,board:packet.payload.board,supporters:[],history:[],expires:Date.now()+10000};
  assert.equal(t.test.decode(meta).target,2);assert.equal(t.test.decode(meta).theme,'mint');meta.board.panels[0].text=JSON.stringify({...JSON.parse(meta.board.panels[0].text),project:'wrong'});assert.throws(()=>t.test.decode(meta));}
 const t=setup(12),packet=await t.test.makePacket(),meta={id:webcrypto.randomUUID(),role:'supporter',name:'test',actorId:'s1',revision:1,board:packet.payload.board,supporters:[],history:[],expires:Date.now()+10000};t.test.setToken('test-only');await t.test.accept(meta);assert(t.share.active);assert.equal(t.writes(),0);assert(t.get('download').hidden);assert(t.get('sharing-admin').hidden);
 t.queued.push((url,options)=>{const op=JSON.parse(options.body);assert.equal(op.action,'increment');assert.equal(op.delta,1);assert.equal(op.panel,0);assert(op.requestId);assert.equal(options.headers.Authorization,'Bearer test-only');const next=structuredClone(meta);next.revision=2;next.board.panels[0].used=1;return response({room:next});});
 await t.test.mutate({action:'increment',panel:0,delta:1});assert.equal(t.state().counts['項目0'],1);assert.equal(t.writes(),0);
 t.queued.push(()=>response({error:'conflict'},409));t.queued.push(()=>{const next=structuredClone(meta);next.revision=3;next.board.panels[0].used=2;return response({room:next});});
 await t.test.mutate({action:'setUsed',panel:0,value:4,expected:1});assert.equal(t.state().counts['項目0'],2);assert(t.get('sharing-status').textContent.includes('最新の人数'));
 t.queued.push(()=>response({error:'expired'},410));await t.test.sync();assert.equal(t.get('sharing-ended-message').textContent,'共有は終了しました');assert(t.get('sharing-admin').hidden);
 const admin=setup(12),p=await admin.test.makePacket();await admin.test.accept({...meta,role:'admin',board:p.payload.board});assert.equal(admin.writes(),1);assert(!admin.get('download').hidden);assert.equal(admin.queued.length,0);
 console.log('PASS: 4 board sizes, metadata validation, supporter restrictions, atomic increments, conflict recovery, expired-room lock, admin-only persistence.');
})().catch(error=>{console.error(error);process.exitCode=1});
