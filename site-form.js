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
  const payload={};
  for(const [key,value] of v.entries()){if(key==='_honey'||key==='_next')continue;const text=String(value).trim();if(!text)continue;payload[key]=payload[key]?payload[key]+', '+text:text}
  payload._subject=d.subject;payload._template='table';payload._honey='';
  if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.contact||''))payload._replyto=payload.contact;
  sending=true;submit.disabled=true;submit.textContent='Sending…';form.setAttribute('aria-busy','true');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),60000),slow=setTimeout(()=>{submit.textContent='Still sending, this can take a minute…'},8000);
  try{
   const response=await fetch('https://formsubmit.co/ajax/info@skunkworksau.com',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),signal:controller.signal});
   if(!response.ok)throw new Error('service-unavailable');const data=await response.json();
   if(data.success!==true&&data.success!=='true')throw new Error('not-accepted');
   completed=true;result.textContent=d.success;result.hidden=false;result.focus();submit.textContent=d.sentLabel||'Sent';
  }catch(error){
   errors.textContent=error.name==='AbortError'?'We could not confirm delivery, but your form may still have arrived, so please do not send it again straight away. If you do not hear from us within a few days, email info@skunkworksau.com.':'Your form could not be confirmed. Your answers are still here. Please try again in a few minutes or email info@skunkworksau.com.';
   submit.disabled=false;submit.textContent=originalLabel;
  }finally{clearTimeout(timeout);clearTimeout(slow);sending=false;form.removeAttribute('aria-busy')}
 });
});
})();
