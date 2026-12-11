import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../site-form.js',import.meta.url),'utf8');
function node(value=''){return {value,textContent:'',hidden:true,disabled:false,listeners:{},attributes:{},addEventListener(type,fn){this.listeners[type]=fn},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},focus(){this.focused=true}}}
function setup({next,response={ok:true,json:async()=>({success:true})},fetcher,contact='0400 000 000',town='Colac',tools=['Xero','Microsoft 365']}={}){
 const fields={name:node('Setup test'),contact:node(contact),town:node(town),message:node('I know several farm businesses.')};
 const entries=()=>[['name',fields.name.value],['contact',fields.contact.value],['town',fields.town.value],['message',fields.message.value],...tools.map(t=>['tools',t]),['abn','Yes'],['_honey',''],['_next','https://example.invalid/']];
 const submit=node(),result=node(),error=node();submit.textContent='Send ↗';
 const form=node();form.dataset={siteForm:'sales_partner',subject:'Sales partner application',success:'Thanks, sent.',sentLabel:'Application sent',requiredMessage:'Please fill in your town.'};if(next)form.dataset.next=next;
 form.reportValidity=()=>true;form.querySelector=s=>({'button[type="submit"]':submit,'[data-form-result]':result,'[data-form-error]':error})[s];form.querySelectorAll=()=>[fields.name,fields.contact,fields.town,fields.message];
 const calls=[],moves=[];
 vm.runInNewContext(source,{location:{pathname:'/forms/sales.html',assign:u=>moves.push(u)},document:{querySelectorAll:()=>[form]},AbortController,setTimeout:(fn,ms)=>{if(ms===1500)fn();return 1},clearTimeout(){},FormData:class{entries(){return entries()}get(k){return (entries().find(e=>e[0]===k)||[])[1]??null}},fetch:async(url,options)=>{calls.push({url,payload:JSON.parse(options.body)});return fetcher?fetcher():response}});
 return {fields,submit,result,error,calls,moves,send:()=>form.listeners.submit({preventDefault(){}})};
}
test('sends once with every field, joins repeated answers and confirms only on acceptance',async()=>{
 const s=setup();await s.send();await s.send();assert.equal(s.calls.length,1);const {payload}=s.calls[0];assert.equal(s.calls[0].url,'https://forms.skunkworksau.com/api/submit');assert.equal(payload.form,'sales_partner');assert.equal(payload.page,'/forms/sales.html');assert.equal(payload._honey,'');const p=payload.fields;assert.equal(p.town,'Colac');assert.equal(p.abn,'Yes');assert.deepEqual(p.tools,['Xero','Microsoft 365']);assert.equal(p._next,undefined);assert.equal(p._honey,undefined);assert.equal(s.result.hidden,false);assert.equal(s.submit.textContent,'Application sent');assert.equal(s.submit.disabled,true);
});
test('single answer to a repeatable question is still sent as the answer itself',async()=>{const s=setup({tools:['Xero']});await s.send();assert.equal(s.calls[0].payload.fields.tools,'Xero')});
test('an answer the service does not accept is not reported as sent',async()=>{const s=setup({response:{ok:true,json:async()=>({success:'true'})}});await s.send();assert.equal(s.result.hidden,true)});
test('blank required field is caught without sending',async()=>{const s=setup({town:'   '});await s.send();assert.equal(s.calls.length,0);assert.match(s.error.textContent,/your town/);assert.equal(s.fields.town.focused,true)});
for(const [label,response] of [['rejected answer',{ok:true,json:async()=>({success:false})}],['HTTP error',{ok:false}]]){
 test(label+' never reports success, keeps answers and shows no phone number',async()=>{const s=setup({response});await s.send();assert.equal(s.result.hidden,true);assert.match(s.error.textContent,/could not be confirmed/);assert.doesNotMatch(s.error.textContent,/\d{4} \d{3} \d{3}/);assert.equal(s.fields.message.value,'I know several farm businesses.');assert.equal(s.submit.disabled,false)});
}
test('timeout offers email only',async()=>{const error=new Error('timeout');error.name='AbortError';const s=setup({fetcher:async()=>{throw error}});await s.send();assert.match(s.error.textContent,/could not confirm delivery/);assert.doesNotMatch(s.error.textContent,/call/i);assert.equal(s.submit.disabled,false)});
test('moves to the next page only after the service accepts',async()=>{const s=setup({next:'applied.html'});await s.send();assert.deepEqual(s.moves,['applied.html']);const f=setup({next:'applied.html',response:{ok:false}});await f.send();assert.deepEqual(f.moves,[])});
test('no next page means the visitor stays put',async()=>{const s=setup();await s.send();assert.deepEqual(s.moves,[])});
