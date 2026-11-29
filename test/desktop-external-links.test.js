import {test} from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
test('Electron só encaminha URLs web sem credenciais de página confiável',async()=>{
 const {openExternalLink}=require('../desktop/external-links.cjs'),opened=[],shell={openExternal:async url=>opened.push(url)};
 for(const url of ['javascript:alert(1)','file:///etc/passwd','data:text/html,oi','https://user:pass@example.com','não é URL'])assert.deepEqual(openExternalLink({url},{shell,allowed:true}),{action:'deny'});
 openExternalLink({url:'https://example.org/'},{shell,allowed:false});assert.deepEqual(opened,[]);
 assert.deepEqual(openExternalLink({url:'https://example.org/a?q=1'},{shell,allowed:true}),{action:'deny'});await Promise.resolve();assert.deepEqual(opened,['https://example.org/a?q=1']);
 openExternalLink({url:'http://example.org/'},{shell:{openExternal:async()=>{throw Error('sem navegador');}},allowed:true});await Promise.resolve();
});
