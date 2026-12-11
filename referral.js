(()=>{
// Remembers which sales partner sent a visitor (?ref=jane-smith) for 30 days, and fills it into any
// "partner" field so the check-up request credits them. Also fills ad campaign names into [data-campaign].
const KEY='swPartnerRef',DAYS=30,valid=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9 .'-]{0,59}$/i.test(v.trim());
const params=new URLSearchParams(location.search);let ref=params.get('ref');
try{
 if(valid(ref)){ref=ref.trim();localStorage.setItem(KEY,JSON.stringify({ref,at:Date.now()}))}
 else{const saved=JSON.parse(localStorage.getItem(KEY)||'null');ref=saved&&valid(saved.ref)&&Date.now()-saved.at<DAYS*864e5?saved.ref:null}
}catch{ref=valid(ref)?ref.trim():null}
if(ref)document.querySelectorAll('input[name="partner"]').forEach(input=>{if(!input.value)input.value=ref});
const campaign=[params.get('utm_source'),params.get('utm_campaign')].filter(valid).map(v=>v.trim()).join(' / ').slice(0,100);
if(campaign)document.querySelectorAll('[data-campaign]').forEach(input=>{input.value=campaign});
})();
