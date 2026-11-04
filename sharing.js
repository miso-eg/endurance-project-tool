/* Shared progress adapter for the existing MISSION PANEL MAKER sharing API. */
(()=>{'use strict';
const API='https://mission-panel-progress.miso-eg.workers.dev';
const $=id=>document.getElementById(id);
let app,room=null,token='',busy=false,connected=false,ended=false,poll=null,syncing=null,original=null;
let imageCache=null,prepared=null,mode='settings';
const share=window.enduranceSharing={active:false};
const prefix='endurance-room-';
const status=message=>{$('sharing-status').textContent=message;};
function storageKey(){return prefix+'last-'+app.project;}
function roomLink(id,key){const url=new URL(location.href);url.hash=new URLSearchParams({room:id,key}).toString();return url.href;}
function showLink(title,value){$('sharing-link-title').textContent=title;$('sharing-link').value=value;$('sharing-link-dialog').showModal();}
function uuid(value){return typeof value==='string'&&/^[0-9a-f-]{36}$/.test(value);}
async function request(path,options={}){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 try{const response=await fetch(API+path,{...options,signal:controller.signal,cache:'no-store',headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})}});const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'共有サーバーに接続できません'),{status:response.status});return data;}finally{clearTimeout(timeout);}
}
function showEnded(){ended=true;connected=false;clearInterval(poll);poll=null;document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());let message=$('sharing-ended-message');if(!message){message=document.createElement('p');message.id='sharing-ended-message';message.setAttribute('role','status');document.body.append(message);}message.textContent='共有は終了しました';document.body.classList.add('sharing-ended');}
function report(error){connected=false;if(error.status===410){showEnded();return;}status(error.name==='AbortError'?'通信できません。更新を停止しています。':error.message||'共有通信に失敗しました');if(error.status===403){ended=true;clearInterval(poll);poll=null;}controls();}
function controls(){
 if(!app)return;const active=share.active,supporter=room?.role==='supporter';
 document.body.classList.toggle('supporter-view',supporter);$('supporter-banner').hidden=!supporter;$('sharing-banner').hidden=!active||supporter;
 if(active&&!ended)$('sharing-banner').innerHTML='<strong><span aria-hidden="true">●</span> サポーターと共有中</strong><span>人数・達成状態は自動で共有されます。設定変更は共有終了後に行えます。</span>';
 if(active)mode='progress';
 document.querySelector('.operation-tabs').hidden=supporter;
 $('settings-mode').classList.toggle('active',mode==='settings');$('settings-mode').classList.toggle('settings-locked',active&&!supporter);$('settings-mode').disabled=supporter;
 $('progress-mode').classList.toggle('active',mode==='progress');
 $('sharing-panel').querySelector('h2').textContent=supporter?'共有状況':'サポーターと共有';
 const settings=document.querySelector('.editor > .panel');settings.querySelectorAll('input,select,button').forEach(el=>el.disabled=active);settings.hidden=supporter||mode==='progress';
 document.querySelectorAll('.projects a').forEach(el=>{el.setAttribute('aria-disabled',String(active));el.tabIndex=active?-1:0;});
 $('all').disabled=active;$('clear').disabled=active;
 $('regions').querySelectorAll('button,input').forEach(el=>el.disabled=active&&(busy||!connected||ended));
 $('download').hidden=supporter;$('download').disabled=active&&(busy||!connected||ended);
 $('sharing-create').hidden=active;$('sharing-create').disabled=busy;
 $('sharing-active').hidden=!active;$('sharing-admin').hidden=!room||supporter||ended;$('sharing-end').hidden=!room||supporter||ended;
 $('sharing-resume').hidden=active||!safeRead(storageKey());
 for(const id of ['sharing-invite','sharing-recovery','sharing-end'])$(id).disabled=busy||!connected||ended;
 if(room)$('sharing-room').textContent=(supporter?'サポーター：'+room.name:'管理者')+' ／ 期限 '+new Date(room.expires).toLocaleString('ja-JP');
}
function safeRead(key){try{return localStorage.getItem(key);}catch{return null;}}
function remember(){try{sessionStorage.setItem(prefix+room.id,token);sessionStorage.setItem(prefix+'active-'+app.project,room.id);localStorage.setItem(storageKey(),room.id);localStorage.setItem(prefix+room.id,token);}catch{status('この端末では共有の再開情報を保存できません。管理用リンクを保管してください。');}}
async function loadImage(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('画像を読み込めません'));image.src=src;});}
async function thumbnail(src){const image=await loadImage(src);for(const [size,quality] of [[96,.72],[96,.5],[64,.5],[48,.4]]){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,size,size);const ratio=Math.min(size/image.naturalWidth,size/image.naturalHeight);g.drawImage(image,(size-image.naturalWidth*ratio)/2,(size-image.naturalHeight*ratio)/2,image.naturalWidth*ratio,image.naturalHeight*ratio);const result=c.toDataURL('image/jpeg',quality);if(result.length<=3500)return result;}throw Error('共有用画像を縮小できません');}
const IMAGE_FIELDS=['conditionImage','rescueImage','obstacleImage'];
async function makePacket(){
 const source=app.getState(),settings={...source};delete settings.counts;delete settings.version;const images={};for(const field of IMAGE_FIELDS){images[field]=settings[field]||'';delete settings[field];}
 const panels=app.names.map((name,i)=>({sharedId:crypto.randomUUID(),type:'gift',text:JSON.stringify(i===0?{app:'endurance-v1',project:app.project,label:name,settings}:{label:name}),price:0,required:source.target,used:source.counts[name]||0,done:false}));
 if(panels[0].text.length>2000)throw Error('設定の文字数が共有上限を超えています');
 const rows=[];for(let n=panels.length;n>0;n-=12)rows.push(Math.min(n,12));
 const giftImages={};for(let i=0;i<IMAGE_FIELDS.length;i++){const src=images[IMAGE_FIELDS[i]];if(src)giftImages[panels[i].sharedId]=await thumbnail(src);}
 return{payload:{board:{version:2,rows,panels,displayMode:'normal',theme:source.theme==='mint'?'blue':source.theme},giftImages},images};
}
function decode(meta){
 const panels=meta?.board?.panels;if(!Array.isArray(panels)||panels.length!==app.total)throw Error('この企画の共有ルームではありません');
 const first=JSON.parse(panels[0].text);if(first.app!=='endurance-v1'||first.project!==app.project||!first.settings)throw Error('共有リンクの企画が一致しません');
 for(let i=0;i<panels.length;i++){const p=panels[i];if(JSON.parse(p.text).label!==app.names[i]||p.type!=='gift'||!Number.isSafeInteger(p.used)||p.used<0||p.used>99999)throw Error('共有データが不正です');}
 return{...first.settings,counts:Object.fromEntries(panels.map((p,i)=>[app.names[i],p.used]))};
}
async function sharedImages(meta){
 const localImages=safeRead(prefix+'images-'+meta.id);$('sharing-images-notice').hidden=meta.role!=='admin'||!!localImages||!!imageCache;
 $('sharing-images-notice').textContent='この端末には管理者の元画像がありません。元の端末で画像を保存してください。別の画像を使う場合は共有を終了してから設定してください。';
 if(imageCache?.id===meta.id)return imageCache.images;
 let images={};try{images=JSON.parse(safeRead(prefix+'images-'+meta.id)||'{}');}catch{}
 if(meta.hasGiftImages&&IMAGE_FIELDS.some(key=>!images[key])){const data=await request('/api/rooms/'+meta.id+'/gift-images');for(let i=0;i<IMAGE_FIELDS.length;i++){const key=IMAGE_FIELDS[i],src=data.giftImages[meta.board.panels[i].sharedId];if(src&&!images[key]){const image=await loadImage(src),c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(image,0,0,128,128);images[key]=c.toDataURL('image/png');}}}
 imageCache={id:meta.id,images};return images;
}
function historyList(){
 $('sharing-people').replaceChildren();for(const person of room.supporters||[]){const row=document.createElement('div'),name=document.createElement('span'),button=document.createElement('button');name.textContent=person.name;button.textContent='招待を解除';button.className='';button.disabled=busy;button.onclick=()=>{if(confirm(person.name+'さんの招待リンクを無効にしますか？'))mutate({action:'revoke',supporterId:person.id});};row.append(name,button);$('sharing-people').append(row);}
 $('sharing-history').replaceChildren();for(const item of room.history||[]){const row=document.createElement('li'),label=document.createElement('span');const kinds={invite:'サポーター招待',revoke:'招待解除',undo:'操作を取り消し'};label.textContent=new Date(item.at).toLocaleTimeString('ja-JP')+' '+item.actor+'：'+(item.kind==='progress'?(app.names[item.panel]||'項目')+' '+item.before+' → '+item.after:(kinds[item.kind]||item.kind))+(item.undone?'（取消済み）':'');row.append(label);if(item.kind==='progress'&&!item.undone&&!item.obsolete&&(room.role==='admin'||item.actorId===room.actorId)){const button=document.createElement('button');button.textContent='取り消す';button.className='';button.disabled=busy||!connected;button.onclick=()=>mutate({action:'undo',entryId:item.id});row.append(button);}$('sharing-history').append(row);}
}
async function accept(meta){
 const incoming=decode(meta);if(room?.id===meta.id&&meta.revision<room.revision)return;
 const images=await sharedImages(meta);if(!original)original=app.getState();room=meta;share.active=true;connected=true;ended=false;if(!poll)poll=setInterval(()=>{if(!document.hidden)sync();},10000);Object.assign(incoming,images);for(const key of IMAGE_FIELDS)if(!(key in incoming))incoming[key]='';
 app.applyShared(incoming);if(room.role==='admin')app.persistProgress();remember();status('最新の状態です（10秒ごとに確認）');historyList();controls();
}
async function sync(){
 if(syncing)return syncing;if(!room||busy||ended)return;
 const id=room.id;syncing=(async()=>{try{const data=await request('/api/rooms/'+id);if(room?.id!==id)return;if(data.room.revision!==room.revision)await accept(data.room);connected=true;status('最新の状態です（10秒ごとに確認）');}catch(error){report(error);}finally{controls();}})();try{await syncing;}finally{syncing=null;}
}
async function mutate(operation){
 if(!room||busy||ended)return null;
 if(syncing)await syncing;
 if(!connected){await sync();if(!connected)return null;}
 busy=true;status('共有に送信中…');controls();
 try{const result=await request('/api/rooms/'+room.id,{method:'POST',body:JSON.stringify({...operation,requestId:crypto.randomUUID(),settingsNotice:room.settingsNotice})});if(result.room)await accept(result.room);return result;}
 catch(error){report(error);if(!ended){try{const result=await request('/api/rooms/'+room.id);await accept(result.room);status('最新の人数に戻しました。履歴を確認してから再操作してください。');}catch(next){report(next);}}return null;}
 finally{busy=false;controls();historyList();}
}
share.changeCount=(name,value,delta)=>{
 if(!room||busy||ended||!connected){status('接続と送信状況を確認してから操作してください。');app.redraw();controls();return;}
 const panel=app.names.indexOf(name);if(panel<0)return;
 const before=room.board.panels[panel].used;
 if(delta!==null){if(delta===1&&before>=99999||delta===-1&&before<=0)return;mutate({action:'increment',panel,delta});}
 else mutate({action:'setUsed',panel,value,expected:before});
};
share.beforeExport=async()=>{if(!share.active)return;if(room?.role==='supporter')throw Error('画像の出力は管理者の端末で行ってください');await sync();if(!connected||busy||ended)throw Error('最新の人数を取得できないため画像出力を停止しました');};
async function join(id,key){if(!uuid(id))throw Error('共有リンクが不正です');token=key||sessionStorage.getItem(prefix+id)||safeRead(prefix+id)||'';if(!token)throw Error('共有リンクから開いてください');busy=true;controls();try{const result=await request('/api/rooms/'+id);await accept(result.room);}finally{busy=false;controls();}}
async function endSharing(){
 if(!room||room.role!=='admin'||busy)return;
 await sync();if(!connected||ended)return;
 try{app.persistProgress();}catch{status('人数を端末に保存できないため、共有を終了していません。');return;}
 const result=await mutate({action:'end',revision:room.revision});if(!result?.ended)return;
 const id=room.id;share.active=false;room=null;ended=false;token='';connected=false;try{localStorage.removeItem(storageKey());localStorage.removeItem(prefix+id);sessionStorage.removeItem(prefix+id);sessionStorage.removeItem(prefix+'active-'+app.project);}catch{}
 if(original){const latest=app.getState();app.applyShared({...original,counts:latest.counts});app.persistProgress();}original=null;mode='settings';status('共有を終了しました。最新の盤面はこの端末に保存されています');controls();
}
async function start(){
 app=window.endurance;
 document.addEventListener('endurance-refresh',controls);
 document.querySelectorAll('.projects a').forEach(link=>link.addEventListener('click',event=>{if(share.active){event.preventDefault();status('別の企画へ移る前に、共有を終了するか共有画面を閉じてください。');}}));
 $('settings-mode').onclick=()=>{if(share.active){$('sharing-settings-dialog').showModal();return;}mode='settings';controls();};
 $('progress-mode').onclick=()=>{mode='progress';controls();};
 $('sharing-settings-close').onclick=()=>$('sharing-settings-dialog').close();
 $('sharing-create').onclick=async()=>{if(busy||room)return;busy=true;controls();try{prepared=await makePacket();$('sharing-confirm').showModal();}catch(error){report(error);}finally{busy=false;controls();}};
 $('sharing-cancel').onclick=()=>{prepared=null;$('sharing-confirm').close();};$('sharing-confirm').oncancel=()=>{prepared=null;};
 $('sharing-start').onclick=async()=>{if(busy||!prepared)return;const packet=prepared;prepared=null;busy=true;$('sharing-confirm').close();controls();status('共有に送信中…');try{const result=await request('/api/rooms',{method:'POST',body:JSON.stringify(packet.payload)});token=result.token;try{localStorage.setItem(prefix+'images-'+result.room.id,JSON.stringify(packet.images));}catch{}imageCache={id:result.room.id,images:packet.images};await accept(result.room);}catch(error){report(error);}finally{busy=false;controls();}};
 $('sharing-invite').onclick=async()=>{const name=$('sharing-name').value.trim();if(!name){status('サポーターの表示名を入力してください。');return;}const result=await mutate({action:'invite',name});if(result?.token)showLink(name+'さんのサポーター用リンク',roomLink(room.id,result.token));};
 $('sharing-recovery').onclick=()=>{if(room?.role==='admin')showLink('管理用リンク（本人だけで保管）',roomLink(room.id,token));};
 $('sharing-end').onclick=()=>$('sharing-end-dialog').showModal();
 $('sharing-end-cancel').onclick=()=>$('sharing-end-dialog').close();
 $('sharing-end-confirm').onclick=()=>{$('sharing-end-dialog').close();endSharing();};
 $('sharing-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('sharing-link').value);status('リンクをコピーしました');}catch{$('sharing-link').select();status('リンクを選択してコピーしてください。');}};
 $('sharing-link-close').onclick=()=>$('sharing-link-dialog').close();
 $('sharing-resume').onclick=()=>{const id=safeRead(storageKey());if(id)join(id).catch(report);};
 const params=new URLSearchParams(location.hash.slice(1)),id=params.get('room')||sessionStorage.getItem(prefix+'active-'+app.project),key=params.get('key');
 if(id){history.replaceState(null,'',location.pathname+location.search);share.active=true;busy=true;controls();try{await join(id,key);}catch(error){report(error);}finally{busy=false;controls();}}
 if(!poll)poll=setInterval(()=>{if(!document.hidden)sync();},10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});controls();
}
if(window.endurance)start().catch(report);else document.addEventListener('endurance-ready',()=>start().catch(report),{once:true});
})();
