import hmac,json,os,tempfile,subprocess,socket,sys,time
from http.cookiejar import CookieJar
from pathlib import Path
from secrets import token_hex
from urllib.error import HTTPError
from urllib.request import Request,build_opener,HTTPCookieProcessor

root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='titanbyte-revenue-http-') as folder:
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
 secret=token_hex(32)
 env=os.environ|{'PORT':str(port),'DATA_DIR':folder,'REVENUE_MODE':'sandbox','REVENUE_WEBHOOK_SECRET':secret,
  'NODE_ENV':'development','REVENUE_ADMIN_USERS':'fixture-operator','STUDIO_JOB_INTERVAL_MS':'0'}
 origin=f'http://127.0.0.1:{port}'
 child=subprocess.Popen(['node','server.mjs'],cwd=root/'invoice-studio',env=env,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
 client=build_opener(HTTPCookieProcessor(CookieJar()))
 def api(path,body=None,headers=None):
  if body is not None and not isinstance(body,bytes): body=json.dumps(body).encode()
  try:
   with client.open(Request(origin+path,data=body,headers={'Content-Type':'application/json',**(headers or {})}),timeout=4) as response:
    data=response.read()
    return response.status,json.loads(data) if data else None
  except HTTPError as error: return error.code,None
 try:
  for attempt in range(30):
   try:
    if api('/api/revenue/status')[1]['sandbox']: break
   except OSError:
    if child.poll() is not None: raise AssertionError(child.stderr.read().decode())
    time.sleep(.2)
  subprocess.run([sys.executable,'scripts/validate-search.py','--base',origin],cwd=root,check=True)
  status,_=api('/api/revenue/enquiry',{'email':'example@example.test','service':'web-design','key':'http-test-fixture','requirement':'Map a test enquiry to the website project.'})
  assert status==201
  assert api('/api/revenue/admin/overview')[0]==404
  assert api('/api/auth/register',{'username':'fixture-operator','password':'fictional-fixture-password'})[0]==200
  metrics={'service':'web-design','event':'service_page_view','key':'fixture-deduplication','allowMeasurement':True}
  assert api('/api/revenue/funnel',metrics)[0]==204
  assert api('/api/revenue/funnel',metrics)[0]==204
  assert api('/api/revenue/funnel',{**metrics,'key':'fixture-without-opt-in','allowMeasurement':False})[0]==204
  status,ops=api('/api/revenue/admin/overview')
  assert status==200 and any(row['event']=='service_page_view' and row['total']==1 for row in ops['funnel'])
  event=json.dumps({'type':'contact.replied','contactId':1,'subject':'fixture-thread','key':'fixture-webhook'}).encode()
  at=str(int(time.time()*1000))
  signature=hmac.digest(secret.encode(),at.encode()+b'.'+event,'sha256').hex()
  headers={'X-TitanByte-Timestamp':at,'X-TitanByte-Signature':signature}
  assert api('/api/revenue/webhook',event+b' ',headers)[0]==401
  assert api('/api/revenue/webhook',event,headers)==(202,{'accepted':True})
  assert api('/api/revenue/webhook',event,headers)==(200,{'accepted':False})
  print('Synthetic intake, protected controls, analytics deduplication, opt-in and authenticated webhook replay passed.')
 finally:
  child.terminate()
  child.wait(timeout=10)
