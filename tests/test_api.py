import io
from html.parser import HTMLParser
import json
import unittest
from wsgiref.validate import validator
from wsgiref.util import setup_testing_defaults
from backend.app import app,canonical,VERSION
from algorithms.world import DEFAULT,generate


def request(path,method='GET',payload=b'',mime='application/json',host='127.0.0.1:8848'):
    env={}
    setup_testing_defaults(env)
    env.update(PATH_INFO=path,QUERY_STRING='',REQUEST_METHOD=method,HTTP_HOST=host,
               CONTENT_TYPE=mime,CONTENT_LENGTH=str(len(payload)))
    env['wsgi.input']=io.BytesIO(payload)
    status=[]
    result=validator(app)(env,lambda s,headers:status.append((s,dict(headers))))
    try:
        body=b''.join(result)
    finally:
        result.close()
    code,headers=status[0]
    assert len(body)==int(headers['Content-Length'])
    return int(code[:3]),body


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths=[]
        self.ids=[]

    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:
            self.ids.append(a['id'])
        if tag in ('script','link'):
            self.paths.append(a.get('src',a.get('href')))


class ApiTests(unittest.TestCase):
    def test_static_assets(self):
        code,html=request('/')
        self.assertEqual(code,200)
        a=Assets()
        a.feed(html.decode())
        self.assertEqual(len(a.ids),len(set(a.ids)))
        self.assertGreaterEqual(len(a.paths),6)
        for path in a.paths:
            self.assertTrue(path.startswith('frontend/'))
            self.assertEqual(request('/'+path)[0],200)

    def test_health(self):
        self.assertEqual(json.loads(request('/api/v1/health')[1])['version'],VERSION)

    def test_generation_and_validation(self):
        code,data=request('/api/v1/world','POST',canonical(DEFAULT))
        self.assertEqual(code,200)
        self.assertEqual(json.loads(data),generate(DEFAULT))
        self.assertEqual(request('/api/v1/verify','POST',data)[0],200)
        self.assertEqual(request('/api/v1/verify','POST',b'[]')[0],400)

    def test_invalid_inputs(self):
        for raw in (b'null',b'{"data":1}',b'bad',b'\xff',b'[]'):
            self.assertEqual(request('/api/v1/world','POST',raw)[0],400)
        self.assertEqual(request('/api/v1/world','POST',b'{}','text/plain')[0],415)
        self.assertEqual(request('/api/v1/world','POST',b' ' * 2000001)[0],413)
        self.assertEqual(request('/api/v1/world')[0],405)

    def test_scope(self):
        self.assertEqual(request('/',host='example.org')[0],400)
        for path in ['/backend/app.py','/frontend/../README.md','/.git/config','/api/v5/unknown']:
            self.assertEqual(request(path)[0],404)
