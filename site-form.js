(()=>{
document.querySelectorAll('form[data-site-form]').forEach(form=>{
 const result=form.querySelector('[data-form-result]'),errors=form.querySelector('[data-form-error]'),submit=form.querySelector('button[type="submit"]');
 const originalLabel=submit.textContent,d=form.dataset;let sending=false,completed=false;
 form.addEventListener('input',()=>{if(!completed){result.hidden=true;errors.textContent=''}});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(sending||completed)return;errors.textContent='';result.hidden=true;
  if(!form.reportValidity())return;
  const missing=[...form.querySelectorAll('[required]')].find(el=>!el.value.trim());
  if(missing){errors.textContent=d.requiredMessage||'Please fill in the required fields.';missing.focus();return;}
  const v=new FormData(form);if(v.get('_honey'))return;
  const fields={};
  for(const [key,value] of v.entries()){if(key.startsWith('_'))continue;const text=String(value).trim();if(!text)continue;fields[key]=key in fields?[].concat(fields[key],text):text}
  form.querySelectorAll('input[type="checkbox"][name]').forEach(box=>{const values=fields[box.name];if(values!==undefined&&!Array.isArray(values))fields[box.name]=[values]});
  const payload={form:d.siteForm,page:location.pathname,fields,_honey:''};
  sending=true;submit.disabled=true;submit.textContent='Sending…';form.setAttribute('aria-busy','true');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetch('https://forms.skunkworksau.com/api/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
   if(!response.ok)throw new Error('service-unavailable');const data=await response.json();
   if(data.success!==true)throw new Error('not-accepted');
   completed=true;result.textContent=d.success;result.hidden=false;result.focus();submit.textContent=d.sentLabel||'Sent';
   if(d.next)setTimeout(()=>location.assign(d.next),1500);
  }catch(error){
   errors.textContent=error.name==='AbortError'?'We could not confirm delivery. Your answers are still here. Please email info@skunkworksau.com before trying again.':'Your form could not be confirmed. Your answers are still here. Please try again in a few minutes or email info@skunkworksau.com.';
   submit.disabled=false;submit.textContent=originalLabel;
  }finally{clearTimeout(timeout);sending=false;form.removeAttribute('aria-busy')}
 });
});
})();
