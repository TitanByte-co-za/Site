"""Authorise a read-only Search Console session via Google's loopback OAuth flow."""
import argparse
import base64
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
from secrets import compare_digest, token_urlsafe
import sys
from time import monotonic
from urllib.error import HTTPError
from urllib.parse import parse_qs, quote, urlencode, urlsplit
from urllib.request import Request, urlopen
import webbrowser

GOOGLE_AUTH='https://accounts.google.com/o/oauth2/v2/auth'
GOOGLE_TOKEN='https://oauth2.googleapis.com/token'
API='https://www.googleapis.com/webmasters/v3/'
INSPECTION='https://searchconsole.googleapis.com/v1/urlInspection/index:inspect'
SCOPE='https://www.googleapis.com/auth/webmasters.readonly'
PROPERTY='sc-domain:titanbyte.co.za'

def request_json(url, payload=None, token=None, form=False):
    headers={'Accept':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    if payload is not None:
        headers['Content-Type']='application/x-www-form-urlencoded' if form else 'application/json'
        payload=(urlencode(payload) if form else json.dumps(payload)).encode()
    try:
        with urlopen(Request(url,data=payload,headers=headers),timeout=20) as response:
            return json.load(response)
    except HTTPError as error:
        raise RuntimeError(f'Google returned HTTP {error.code}. Check API enablement, scopes and access to the TitanByte property.') from None

def connect(client):
    state=token_urlsafe(32)
    verifier=token_urlsafe(64)
    challenge=base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip('=')
    result={}
    class Callback(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def do_GET(self):
            path=urlsplit(self.path)
            fields=parse_qs(path.query)
            state_values=fields.get('state',[])
            if path.path!='/oauth/callback' or len(state_values)!=1 or not compare_digest(state_values[0],state):
                self.send_error(400)
                return
            code=fields.get('code',[])
            result['code']=code[0] if len(code)==1 else None
            self.send_response(200)
            self.send_header('Content-Type','text/plain; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            self.wfile.write(b'Google sign-in returned to TitanByte. You can close this tab.')
    with HTTPServer(('127.0.0.1',0),Callback) as listener:
        listener.timeout=1
        uri=f'http://127.0.0.1:{listener.server_port}/oauth/callback'
        url=GOOGLE_AUTH+'?'+urlencode({'client_id':client['client_id'],'response_type':'code','redirect_uri':uri,
             'scope':SCOPE,'code_challenge':challenge,'code_challenge_method':'S256','state':state,'access_type':'online'})
        if not webbrowser.open(url): raise RuntimeError('Could not open the official Google sign-in in a browser.')
        cutoff=monotonic()+180
        while not result and monotonic()<cutoff: listener.handle_request()
    if not result.get('code'): raise RuntimeError('Google authorisation was declined or timed out.')
    body={'grant_type':'authorization_code','code':result['code'],'client_id':client['client_id'],'redirect_uri':uri,
          'code_verifier':verifier}
    if client.get('client_secret'): body['client_secret']=client['client_secret']
    return request_json(GOOGLE_TOKEN,body,form=True)['access_token']

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--client-file',default=os.getenv('TITANBYTE_GOOGLE_OAUTH_CLIENT_FILE'),
                        help='Private Google Desktop OAuth client JSON file, stored outside the workspace')
    parser.add_argument('operation',choices=['properties','sitemaps','performance','inspect'])
    parser.add_argument('--start',help='Performance start date, YYYY-MM-DD')
    parser.add_argument('--end',help='Performance end date, YYYY-MM-DD')
    parser.add_argument('--url',help='Canonical titanbyte.co.za URL to inspect')
    args=parser.parse_args()
    if not args.client_file:
        parser.error('Set TITANBYTE_GOOGLE_OAUTH_CLIENT_FILE to a private Google Desktop OAuth client JSON file.')
    client=json.loads(Path(args.client_file).read_text(encoding='utf-8-sig')).get('installed',{})
    if not client.get('client_id','').endswith('.apps.googleusercontent.com'): parser.error('A Google Desktop OAuth client file is required.')
    if args.operation=='performance' and (not args.start or not args.end): parser.error('Performance requires --start and --end.')
    if args.operation=='inspect' and not (args.url and urlsplit(args.url).scheme=='https' and urlsplit(args.url).netloc=='titanbyte.co.za'):
        parser.error('Inspect requires a canonical https://titanbyte.co.za URL.')
    token=connect(client)
    property_path=API+'sites/'+quote(PROPERTY,safe='')
    if args.operation=='properties':
        result=request_json(API+'sites',token=token)
        result={'siteEntry':[entry for entry in result.get('siteEntry',[]) if entry.get('siteUrl') in {PROPERTY,'https://titanbyte.co.za/'}]}
    elif args.operation=='sitemaps': result=request_json(property_path+'/sitemaps',token=token)
    elif args.operation=='performance': result=request_json(property_path+'/searchAnalytics/query',
        {'startDate':args.start,'endDate':args.end,'dimensions':['page'],'rowLimit':2500},token)
    else: result=request_json(INSPECTION,{'inspectionUrl':args.url,'siteUrl':PROPERTY},token)
    print(json.dumps(result,indent=2))

if __name__=='__main__':
    try: main()
    except (OSError,ValueError,RuntimeError,KeyError) as error:
        sys.exit(str(error))
