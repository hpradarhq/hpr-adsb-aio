const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('live/console.html','utf8'),s=html.split('<script>')[1].split('</script>')[0];
class El{
 constructor(){this.cells=[];this.dataset={};this.style={};this.classList={toggle(){}};this.children=[];this.clientWidth=1024;this.clientHeight=700}
 set value(v){this.str=String(v)} get value(){return this.str||''}
 get firstChild(){return this.children[0]}
 set innerHTML(v){this.append(new El())}
 querySelector(str){return this.children.flatMap(x=>x.children).find(x=>'[name='+x.name+']'===str)}
 add(x){this.append(x)}
 append(...els){this.children.push(...els)}
 insertRow(){let r=new El();this.append(r);return r}
 insertCell(){let c=new El();this.cells.push(c);return c}
 replaceChildren(){this.children=[]}
 focus(){} setAttribute(){} showModal(){this.open=true} remove(){} close(){}
}
let nodes={},posts=[],alerts=[];
for (let [,id] of html.matchAll(/id="([^"]+)"/g)){assert(!nodes[id]);nodes[id]=new El()}
const document={getElementById:id=>nodes[id],createElement:()=>new El(),querySelectorAll:()=>[],addEventListener(){}};
let port=process.argv[2];
let env={console,document,Option:El,Image:El,ResizeObserver:class{observe(){}},AbortSignal,localStorage:{getItem(){}},innerWidth:1200,alert:m=>alerts.push(m),setTimeout(){},performance,location:{protocol:'http:',reload(){posts.push('reloaded')}},confirm:()=>true,fetch:async(path,args)=>{
 const base='http://127.0.0.1:'+port;
 if(path==='/flightaware/reason'){
  assert.equal(args.method,'POST');assert.equal(args.headers['X-Skyfeed'],'R9.4');
  return {ok:true,text:async()=>'<b>Local message</b>'}
 }
 if(path==='/apply'){posts.push(args.body);args.headers.Origin=base}
 return fetch(base+'/'+path.replace(/^\//,''),args)
}};
env.window=env;env.parent=env;
vm.runInNewContext(s,env);
(async()=>{
 await new Promise(r=>setTimeout(r,500));
 assert.match(nodes.routeSummary.textContent,/2 \/ 2/);assert.equal(nodes.rows.children.length,1);
 if(nodes.q){nodes.q.value='ABC';nodes.q.oninput();assert.equal(nodes.hits.children.length,1);nodes.rows.firstChild.onclick();assert.match(nodes.ident.textContent,/ABC/);assert.equal(nodes.chips.children.length,5)}
 await nodes.edit.onclick();
 assert.deepEqual(alerts,[]);assert.equal(nodes.inputs.children.length,2);
 assert.equal(nodes.outputs.children.length,2);assert.equal(nodes.bridge.firstChild.children[3].firstChild.value,'33755');
 await nodes.form.onsubmit({preventDefault(){}});
 assert.equal(posts[1],'reloaded',nodes.error.textContent);
 await nodes.edit.onclick();nodes.airkey.value='abcdef1234567890'.repeat(2);nodes.airlat.value='20.123';nodes.airlon.value='106.45';nodes.airalt.value='20';nodes.bridge.firstChild.children[0].firstChild.checked=true;await nodes.form.onsubmit({preventDefault(){}});assert.equal(posts[3],'reloaded',nodes.error.textContent);await nodes.edit.onclick();assert.match(nodes.airkey.placeholder,/Đã lưu/);assert.equal(nodes.airkey.value,'');assert.equal(nodes.airlat.value,'20.123');
 nodes.faon.checked=true;nodes.fakey.value='12345678-1234-4567-89ab-0123456789ab';
 if(nodes.fron){nodes.fron.checked=true;nodes.frkey.value='abcdef1234567890'}
 await nodes.form.onsubmit({preventDefault(){}});assert.equal(posts[5],'reloaded',nodes.error.textContent);
 await nodes.edit.onclick();assert.equal(nodes.fakey.value,'');assert(nodes.faon.checked);
 if(nodes.fron){assert(nodes.fron.checked);assert.equal(nodes.frkey.value,'')}
 assert.equal(nodes.famode.value,'0');
 env.faActions({protocol:'adept_2.2',state:'rejected',reason_available:true});
 assert(!nodes.faActions.hidden&&!nodes.faShow.hidden);
 await nodes.faShow.onclick();assert.equal(nodes.faPrivate.textContent,'<b>Local message</b>');
 assert(!nodes.faBox.hidden);env.faActions(null);assert(nodes.faBox.hidden&&nodes.faActions.hidden);
 assert.equal(nodes.faPrivate.textContent,'');
 await nodes.faSwitch.onclick();assert.equal(posts.length,6);
 assert.equal(nodes.famode.value,'1');assert.match(nodes.fahelp.textContent,/32158/);
 await nodes.form.onsubmit({preventDefault(){}});assert.equal(posts[7],'reloaded',nodes.error.textContent);
 await nodes.edit.onclick();assert.equal(nodes.famode.value,'1');assert.equal(nodes.fakey.value,'');assert(nodes.fron.checked);
 const base={enabled:1,source:0,state:'rejected',kbit_s:0,tx_bytes:0,queue_bytes:0,overflows:0};
 assert.match(env.feedStats({...base,login_status:'ok',id_check:'different'},'FA'),/ID khác/);
 assert.match(env.feedStats({...base,protocol:'piaware_docker',relay_ack_ms:5,state:'sending'},'PA'),/ACK nội bộ/);
 console.log('JS mock DOM + HTTP PASS');
})().catch(err=>{console.error(err,posts,alerts);process.exitCode=1})
