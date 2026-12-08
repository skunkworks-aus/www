(()=>{
const form=document.querySelector('#partner-form');if(!form)return;
const result=document.querySelector('#partner-result'),errors=document.querySelector('#form-error'),submit=form.querySelector('button[type="submit"]');
const originalLabel=submit.textContent;let sending=false,completed=false;
form.addEventListener('input',()=>{if(!completed){result.hidden=true;errors.textContent=''}});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(sending||completed)return;errors.textContent='';result.hidden=true;
 if(!form.reportValidity())return;
 const missing=[...form.querySelectorAll('[required]')].find(el=>!el.value.trim());
 if(missing){errors.textContent='Please enter your name, a way to contact you, your town and a little about yourself.';missing.focus();return;}
 const v=new FormData(form);if(v.get('_honey'))return;
 const field=k=>String(v.get(k)||'').trim(),contact=field('contact');
 const payload={name:field('name'),contact,town:field('town'),message:field('message'),industries:field('industries'),abn:field('abn')||'Not sure',_subject:'Sales partner application',_template:'table',_honey:''};
 if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))payload._replyto=contact;
 sending=true;submit.disabled=true;submit.textContent='Sending…';form.setAttribute('aria-busy','true');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch('https://formsubmit.co/ajax/info@skunkworksau.com',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),signal:controller.signal});
  if(!response.ok)throw new Error('service-unavailable');const data=await response.json();
  if(data.success!==true&&data.success!=='true')throw new Error('not-accepted');
  completed=true;result.textContent='Thanks, your application has been sent. Luca will be in touch to arrange a chat.';result.hidden=false;result.focus();submit.textContent='Application sent';
 }catch(error){
  errors.textContent=error.name==='AbortError'?'We could not confirm delivery. Your details are still here. Please call 0493 240 070 or email info@skunkworksau.com before trying again.':'Your application could not be confirmed. Your details are still here. Please try again, call 0493 240 070 or email info@skunkworksau.com.';
  submit.disabled=false;submit.textContent=originalLabel;
 }finally{clearTimeout(timeout);sending=false;form.removeAttribute('aria-busy')}
});
})();
