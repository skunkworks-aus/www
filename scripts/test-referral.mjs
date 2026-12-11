import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../referral.js',import.meta.url),'utf8');
function run({search='',store={},now=Date.now()}={}){
 const partner={value:''},campaign={value:''};
 const localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}};
 vm.runInNewContext(source,{location:{search},URLSearchParams,localStorage,JSON,Date:{now:()=>now},document:{querySelectorAll:s=>s==='input[name="partner"]'?[partner]:s==='[data-campaign]'?[campaign]:[]}});
 return {partner,campaign,store};
}
test('a partner link fills the field and is remembered for later visits',()=>{
 const first=run({search:'?ref=jane-smith'});assert.equal(first.partner.value,'jane-smith');
 const later=run({store:first.store});assert.equal(later.partner.value,'jane-smith');
});
test('the remembered partner expires after 30 days',()=>{
 const first=run({search:'?ref=jane'});const later=run({store:first.store,now:Date.now()+31*864e5});assert.equal(later.partner.value,'');
});
test('odd values are ignored',()=>{
 for(const bad of ['?ref=<script>','?ref=','?ref='+'a'.repeat(80)])assert.equal(run({search:bad}).partner.value,'');
});
test('ad campaign tags fill the hidden campaign field',()=>{
 assert.equal(run({search:'?utm_source=facebook&utm_campaign=dec-sales'}).campaign.value,'facebook / dec-sales');
});
