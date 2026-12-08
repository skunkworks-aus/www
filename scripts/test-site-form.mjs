import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../site-form.js',import.meta.url),'utf8');
function node(value=''){return {value,textContent:'',hidden:true,disabled:false,listeners:{},attributes:{},addEventListener(type,fn){this.listeners[type]=fn},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},focus(){this.focused=true}}}
function setup({response={ok:true,json:async()=>({success:'true'})},fetcher,contact='0400 000 000',town='Colac',tools=['Xero','Microsoft 365']}={}){
 const fields={name:node('Setup test'),contact:node(contact),town:node(town),message:node('I know several farm businesses.')};
 const entries=()=>[['name',fields.name.value],['contact',fields.contact.value],['town',fields.town.value],['message',fields.message.value],...tools.map(t=>['tools',t]),['abn','Yes'],['_honey',''],['_next','https://example.invalid/']];
 const submit=node(),result=node(),error=node();submit.textContent='Send ↗';
 const form=node();form.dataset={subject:'Sales partner application',success:'Thanks, sent.',sentLabel:'Application sent',requiredMessage:'Please fill in your town.'};
 form.reportValidity=()=>true;form.querySelector=s=>({'button[type="submit"]':submit,'[data-form-result]':result,'[data-form-error]':error})[s];form.querySelectorAll=()=>[fields.name,fields.contact,fields.town,fields.message];
 const calls=[];
 vm.runInNewContext(source,{document:{querySelectorAll:()=>[form]},AbortController,setTimeout:()=>1,clearTimeout(){},FormData:class{entries(){return entries()}get(k){return (entries().find(e=>e[0]===k)||[])[1]??null}},fetch:async(url,options)=>{calls.push({url,payload:JSON.parse(options.body)});return fetcher?fetcher():response}});
 return {fields,submit,result,error,calls,send:()=>form.listeners.submit({preventDefault(){}})};
}
test('sends once with every field, joins repeated answers and confirms only on acceptance',async()=>{
 const s=setup();await s.send();await s.send();assert.equal(s.calls.length,1);const p=s.calls[0].payload;assert.equal(p.town,'Colac');assert.equal(p.abn,'Yes');assert.equal(p.tools,'Xero, Microsoft 365');assert.equal(p._subject,'Sales partner application');assert.equal(p._next,undefined);assert.equal(p._replyto,undefined);assert.equal(s.result.hidden,false);assert.equal(s.submit.textContent,'Application sent');assert.equal(s.submit.disabled,true);
});
test('email contact supplies Reply-To',async()=>{const s=setup({contact:'setup@example.com'});await s.send();assert.equal(s.calls[0].payload._replyto,'setup@example.com')});
test('blank required field is caught without sending',async()=>{const s=setup({town:'   '});await s.send();assert.equal(s.calls.length,0);assert.match(s.error.textContent,/your town/);assert.equal(s.fields.town.focused,true)});
for(const [label,response] of [['activation required',{ok:true,json:async()=>({success:'false'})}],['HTTP error',{ok:false}]]){
 test(label+' never reports success, keeps answers and shows no phone number',async()=>{const s=setup({response});await s.send();assert.equal(s.result.hidden,true);assert.match(s.error.textContent,/could not be confirmed/);assert.doesNotMatch(s.error.textContent,/\d{4} \d{3} \d{3}/);assert.equal(s.fields.message.value,'I know several farm businesses.');assert.equal(s.submit.disabled,false)});
}
test('timeout offers email only',async()=>{const error=new Error('timeout');error.name='AbortError';const s=setup({fetcher:async()=>{throw error}});await s.send();assert.match(s.error.textContent,/could not confirm delivery/);assert.doesNotMatch(s.error.textContent,/call/i);assert.equal(s.submit.disabled,false)});
