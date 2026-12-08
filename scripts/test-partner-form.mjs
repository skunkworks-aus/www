import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../partner-form.js',import.meta.url),'utf8');
function node(value=''){return {value,textContent:'',hidden:true,disabled:false,listeners:{},attributes:{},addEventListener(type,fn){this.listeners[type]=fn},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},focus(){this.focused=true}}}
function setup({response={ok:true,json:async()=>({success:'true'})},fetcher,contact='0400 000 000',town='Colac'}={}){
 const fields={name:node('Setup test'),contact:node(contact),town:node(town),message:node('I know several farm businesses.'),industries:node('Farms'),abn:node('Yes'),_honey:node('')};
 const form=node(),submit=node();submit.textContent='Send my application ↗';
 form.reportValidity=()=>true;form.querySelector=()=>submit;form.querySelectorAll=()=>[fields.name,fields.contact,fields.town,fields.message];
 const elements={'#partner-form':form,'#partner-result':node(),'#form-error':node()};const calls=[];
 vm.runInNewContext(source,{document:{querySelector:s=>elements[s]},AbortController,setTimeout:()=>1,clearTimeout(){},FormData:class{get(k){return fields[k]?.value??null}},fetch:async(url,options)=>{calls.push({url,payload:JSON.parse(options.body)});return fetcher?fetcher():response}});
 return {fields,submit,elements,calls,send:()=>form.listeners.submit({preventDefault(){}})};
}
test('application sends once with all fields and confirms only on provider acceptance',async()=>{
 const s=setup();await s.send();await s.send();assert.equal(s.calls.length,1);const p=s.calls[0].payload;assert.equal(p.town,'Colac');assert.equal(p.abn,'Yes');assert.equal(p.industries,'Farms');assert.equal(p._subject,'Sales partner application');assert.equal(p._replyto,undefined);assert.equal(s.elements['#partner-result'].hidden,false);assert.equal(s.submit.disabled,true);
});
test('email contact supplies Reply-To',async()=>{const s=setup({contact:'setup@example.com'});await s.send();assert.equal(s.calls[0].payload._replyto,'setup@example.com')});
test('blank required field is caught without sending',async()=>{const s=setup({town:'   '});await s.send();assert.equal(s.calls.length,0);assert.match(s.elements['#form-error'].textContent,/your town/);assert.equal(s.fields.town.focused,true)});
for(const [label,response] of [['activation required',{ok:true,json:async()=>({success:'false'})}],['HTTP error',{ok:false}]]){
 test(label+' never reports success or loses details',async()=>{const s=setup({response});await s.send();assert.equal(s.elements['#partner-result'].hidden,true);assert.match(s.elements['#form-error'].textContent,/could not be confirmed/);assert.equal(s.fields.message.value,'I know several farm businesses.');assert.equal(s.submit.disabled,false)});
}
test('timeout offers direct contact',async()=>{const error=new Error('timeout');error.name='AbortError';const s=setup({fetcher:async()=>{throw error}});await s.send();assert.match(s.elements['#form-error'].textContent,/could not confirm delivery/);assert.equal(s.submit.disabled,false)});
