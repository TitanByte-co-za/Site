const preference='tb-prelaunch-measurement';
let pageEvent;
export function measurementAllowed() {
  try { return sessionStorage.getItem(preference)==='on'; }
  catch { return false; }
}
export function setMeasurement(allowed) {
  try {
    if(allowed) sessionStorage.setItem(preference,'on');
    else sessionStorage.removeItem(preference);
  } catch {}
}
export async function track(service,event,key) {
  if(!measurementAllowed()) return;
  pageEvent ||= crypto.randomUUID?.();
  if(!pageEvent) return;
  try {
    await fetch('/api/revenue/funnel',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({service,event,key:key||pageEvent,allowMeasurement:true})});
  } catch {}
}
const service=document.querySelector('[data-revenue-service]');
if(service) {
  const slug=service.dataset.revenueService;
  void track(slug,'service_page_view');
  for(const link of service.querySelectorAll('a[href$="#quick-enquiry"]'))
    link.addEventListener('click',()=>void track(slug,'primary_cta_click'));
}
