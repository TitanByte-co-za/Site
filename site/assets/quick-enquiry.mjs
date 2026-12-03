import { enquiryChoices, enquiryMailbox } from './enquiry-choices.mjs';
import { prefillBundleEnquiry } from './bundle-options.mjs';
import { measurementAllowed, setMeasurement, track } from './revenue-funnel.mjs';

const form = document.querySelector('#enquiry-form');
const panels = [...form.querySelectorAll('[data-step]')];
const progress = [...form.querySelectorAll('[data-jump]')];
const back = document.querySelector('#intake-back');
const submit = form.querySelector('[type=submit]');
const label = document.querySelector('#intake-button-label');
const status = document.querySelector('#form-status');
const result = document.querySelector('#intake-result');
const fallback = document.querySelector('#intake-email-fallback');
const emailLink = document.querySelector('#intake-email-link');
const measurement = document.querySelector('#sandbox-measurement');
const params = new URLSearchParams(location.search);
const fields = form.elements;
const keys = ['Service','Goal','Budget'];
const choices = [enquiryChoices.services,enquiryChoices.goals,enquiryChoices.budgets];
let step = 0;
let busy = false;
let sandbox = false;
let previous = '';
let requestKey;

function navigate(number, focus = true) {
  step = number;
  for(const [index,panel] of panels.entries()) panel.hidden = index !== step;
  for(const [index,button] of progress.entries()){
    button.disabled = index > step;
    if(index === step) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
    button.classList.toggle('is-complete', index < step);
  }
  label.textContent = step === keys.length ? 'Send enquiry' : 'Continue';
  back.hidden = step === 0;
  status.textContent = '';
  fallback.hidden = true;
  if(focus) panels[step].querySelector('legend').focus();
}

function validateContact() {
  const phone = fields.Phone.value.trim();
  fields.Email.required = !phone;
  fields.Phone.setCustomValidity(phone && (!/^\+?[0-9 ()-]+$/.test(phone) || phone.replace(/\D/g,'').length < 7)
    ? 'Enter a phone number with at least seven digits.' : '');
  fields.Name.setCustomValidity(fields.Name.value && !fields.Name.value.trim() ? 'Enter your name.' : '');
  return [fields.Name,fields.Email,fields.Phone,fields.Business,fields.Requirements].every(field=>field.reportValidity());
}

function makeDraft(values) {
  const body = Object.entries(values).filter(([,value])=>value)
    .map(([field,value])=>{
      const index = keys.indexOf(field);
      return field+': '+(index<0?value:choices[index][value]);
    }).join('\r\n\r\n');
  return 'mailto:'+enquiryMailbox+'?subject='+encodeURIComponent('TitanByte project enquiry')+'&body='+encodeURIComponent(body);
}

function screenBusy(value) {
  busy = value;
  submit.disabled = back.disabled = value;
  form.setAttribute('aria-busy',String(value));
  for(const [index,button] of progress.entries()) button.disabled = value || index > step;
  label.textContent = value ? 'Sending…' : 'Send enquiry';
}
function analyticsService(){return ['other','studio-subscription'].includes(fields.Service.value) ? 'general' : fields.Service.value || 'general';}

async function submitBrief(values) {
  const key = JSON.stringify(values);
  if(previous !== key){
    previous = key;
    requestKey = crypto.randomUUID?.();
  }
  if(!requestKey) throw Error('This browser cannot send the form directly.');
  if(sandbox){
    const context = [choices[1][values.Goal],choices[2][values.Budget],values.Requirements].filter(Boolean).join(' · ');
    const response = await fetch('/api/revenue/enquiry',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({service:analyticsService(),requirement:context,email:values.Email,
        source:params.get('source')==='solution'?'solution':params.has('service')?'service':'contact',key:requestKey})
    });
    const data = await response.json();
    if(!response.ok) throw Error(data.error);
    status.textContent = 'Sandbox enquiry recorded. Reference '+data.reference+'. No email was sent.';
    void track(analyticsService(),'lead_form_submit',requestKey);
    return;
  }
  const sendStarted = performance.now();
  const response = await fetch('/api/enquiries',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,key:requestKey})
  });
  const data = await response.json().catch(()=>null);
  if(!response.ok || data?.accepted!==true) throw Error(data?.error||'Online delivery is unavailable. You can send this brief from your email app.');
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,350-(performance.now()-sendStarted))));
  form.hidden = true;
  result.hidden = false;
  document.querySelector('#intake-result-title').focus();
}

prefillBundleEnquiry(form,params);
const incoming = params.get('service');
if(!fields.Service.value && Object.hasOwn(choices[0],incoming)) fields.Service.value=incoming;
if(!fields.Service.value && params.get('product')==='invoice-studio') fields.Service.value='studio-subscription';

form.addEventListener('input',()=>{
  status.textContent = '';
  fallback.hidden = true;
  fields.Phone.setCustomValidity('');
  fields.Name.setCustomValidity('');
});
progress.forEach((button,index)=>button.addEventListener('click',()=>navigate(index)));
back.addEventListener('click',()=>navigate(step-1));
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  if(step<keys.length){
    if(!fields[keys[step]].value){
      status.textContent = ['Choose a service to continue.','Choose a goal to continue.','Choose a budget option to continue.'][step];
      panels[step].querySelector('input').focus();
      return;
    }
    if(step===0) void track(analyticsService(),'lead_form_start');
    navigate(step+1);
    return;
  }
  if(!validateContact()) return;
  const values = Object.fromEntries([...new FormData(form)].map(([field,value])=>[field,value.trim()]));
  fallback.hidden = true;
  status.textContent = '';
  screenBusy(true);
  try { await submitBrief(values); }
  catch(error){
    status.textContent = error.message || 'We could not confirm delivery.';
    if(!sandbox){
      emailLink.href = makeDraft(values);
      fallback.hidden = false;
    }
  } finally { screenBusy(false); }
});

form.hidden = false;
document.querySelector('#intake-initial').hidden = true;
navigate(0,false);
try {
  const response = await fetch('/api/revenue/status',{cache:'no-store'});
  sandbox = response.ok&&(await response.json()).sandbox===true;
  if(sandbox){
    document.querySelector('#intake-measurement').hidden=false;
    document.querySelector('#intake-contact-help').textContent='Sandbox preview. Use a synthetic @example.test email address.';
    measurement.checked=measurementAllowed();
    measurement.addEventListener('change',()=>setMeasurement(measurement.checked));
  }
} catch { /* The contact flow remains available. */ }
