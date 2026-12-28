import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
const port = process.env.AUDIT_PORT || '5185';
const dir = mkdtempSync(path.join(tmpdir(), 'crawlix-audit-'));
const dbPath = path.join(dir,'db.json');
const server = spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,CRAWLIX_DB_PATH:dbPath},windowsHide:true,stdio:'pipe'});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error(`Server exited ${code}`)));});
let checks=0;
const check=(name,fn)=>{fn();checks++;console.log(`PASS ${name}`);};
async function req(route,method='GET',body,token){const r=await fetch(`http://127.0.0.1:${port}`+route,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:r.status===202?null:await r.json()};}
try {
 check('health',(awaitable=>()=>assert.equal(awaitable.status,200))(await req('/api/health')));
 let r=await req('/api/auth/register','POST',{name:'Local UI Audit',email:'audit@example.test',password:'Local-Audit-123!'});const token=r.data.token;
 check('register',()=>assert.equal(r.status,201));
 r=await req('/api/auth/register','POST',{email:'audit@example.test',password:'Local-Audit-123!'});check('duplicate register',()=>assert.equal(r.status,409));
 r=await req('/api/auth/login','POST',{email:'audit@example.test',password:'wrong'});check('wrong password',()=>assert.equal(r.status,401));
 r=await req('/api/auth/login','POST',{email:'AUDIT@example.test',password:'Local-Audit-123!'});check('login email normalization',()=>assert.equal(r.status,200));
 r=await req('/api/auth/me','GET',undefined,token);check('session restore',()=>assert.equal(r.data.user.email,'audit@example.test'));
 await req('/api/auth/logout','POST',{},token);r=await req('/api/auth/me','GET',undefined,token);check('logout invalidates session',()=>assert.equal(r.status,401));
 for(const planId of ['free','starter','scale','business']){r=await req('/api/billing/checkout','POST',{planId});check('paid plan is unavailable '+planId,()=>assert.equal(r.status,501));}
 r=await req('/api/billing/checkout','POST',{planId:'unknown'});check('unknown plan error',()=>assert.equal(r.status,400));
 r=await req('/api/settings','PATCH',{dailyCapUsd:30});check('save settings',()=>assert.equal(r.data.dailyCapUsd,30));
 r=await req('/api/tokens','POST',{label:'Disposable audit token'});check('local mode refuses unenforced token creation',()=>assert.equal(r.status,501));
 r=await req('/api/tokens/legacy','DELETE');check('local token management requires team mode',()=>assert.equal(r.status,501));
 r=await req('/api/kv-store','POST',{key:'AUDIT/key',value:'{"nested":true}'});check('save KV',()=>assert.equal(r.data['AUDIT/key'],'{"nested":true}'));
 r=await req('/api/kv-store/'+encodeURIComponent('AUDIT/key'),'DELETE');check('delete encoded KV key',()=>assert.equal(r.data['AUDIT/key'],undefined));
 r=await req('/api/kv-store','POST',{key:'  ',value:'invalid'});check('blank KV rejected',()=>assert.equal(r.status,400));
 r=await req('/api/schedules','POST',{name:'Disposable audit schedule'});const scheduleId=r.data.id;check('add schedule',()=>assert.equal(r.status,201));
 r=await req('/api/schedules/'+scheduleId,'PATCH',{enabled:false});check('pause schedule',()=>assert.equal(r.data.enabled,false));
 r=await req('/api/schedules/'+scheduleId,'PATCH',{enabled:true});check('enable schedule',()=>assert.equal(r.data.enabled,true));
 await req('/api/schedules/'+scheduleId,'DELETE');r=await req('/api/schedules/'+scheduleId,'PATCH',{enabled:true});check('deleted schedule returns 404',()=>assert.equal(r.status,404));
 r=await req('/api/webhooks','POST',{targetUrl:'invalid'});check('invalid webhook rejected',()=>assert.equal(r.status,400));
 r=await req('/api/webhooks','POST',{targetUrl:'https://example.com/audit-hook'});const hookId=r.data[0].id;check('add webhook definition',()=>assert.equal(r.status,201));
 r=await req('/api/webhooks/'+hookId,'DELETE');check('delete webhook before any run',()=>assert.equal(r.data.length,0));
 const rpc=(method,params,id=1)=>req('/api/mcp','POST',{jsonrpc:'2.0',id,method,params});
 r=await rpc('initialize',{});check('MCP initialize handshake',()=>assert.equal(r.data.result.serverInfo.name,'crawlix-local'));
 r=await req('/api/mcp','POST',{jsonrpc:'2.0',method:'notifications/initialized'});check('MCP initialized notification',()=>assert.equal(r.status,202));
 r=await rpc('ping');check('MCP ping',()=>assert.deepEqual(r.data.result,{}));
 r=await rpc('tools/list');check('MCP tools list',()=>assert.equal(r.data.result.tools.length,5));
 r=await rpc('tools/call',{name:'list-datasets',arguments:{}});check('MCP dataset tool',()=>assert.ok(Array.isArray(JSON.parse(r.data.result.content[0].text))));
 r=await rpc('tools/call',{name:'website-content-crawler',arguments:{url:'brandmintai.io'}});check('MCP live crawl',()=>assert.match(JSON.parse(r.data.result.content[0].text).title,/BrandMint/i));
 r=await rpc('tools/call',{name:'website-content-crawler',arguments:{url:'https://nonexistent-crawlix-audit.invalid'}});check('MCP tool failure uses isError',()=>assert.equal(r.data.result.isError,true));
 r=await rpc('unknown');check('MCP unknown method',()=>assert.equal(r.data.error.code,-32601));
 const {ACTORS}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(readFileSync('src/data/catalog.ts','utf8'))).toString('base64'));
 for(const actor of ACTORS){r=await req('/api/runs','POST',{actorId:actor.id,actorSlug:actor.slug,input:actor.defaultInput,useLiveCrawl:false,fallbackOutput:[{marker:'must-not-be-returned'}]});check('sample execution rejected '+actor.id,()=>{assert.equal(r.status,400);assert.equal(r.data.dataset,undefined);});}
 r=await req('/api/runs','POST',{input:{url:'brandmintai.io'},useLiveCrawl:true});const runId=r.data.run.id, datasetId=r.data.dataset.id;check('live run and persisted dataset',()=>assert.match(r.data.dataset.items[0].title,/BrandMint/));
 r=await req('/api/datasets/'+datasetId);check('get dataset',()=>assert.equal(r.data.id,datasetId));
 r=await req('/api/runs/'+runId,'DELETE');check('delete run',()=>assert.equal(r.status,200));
 r=await req('/api/datasets/'+datasetId,'DELETE');check('delete dataset',()=>assert.equal(r.status,200));
 r=await req('/api/queue','POST',{url:'brandmintai.io'});const queueId=r.data[0].id;check('enqueue normalizes domain',()=>assert.equal(r.data[0].url,'https://brandmintai.io/'));
 r=await req('/api/queue/'+queueId+'/run','POST',{});check('process queue',()=>assert.equal(r.data.queue[0].status,'HANDLED'));
 r=await req('/api/queue/'+queueId,'DELETE');check('delete queued item',()=>assert.ok(!r.data.some(q=>q.id===queueId)));
 r=await req('/api/runs','POST',{input:[],useLiveCrawl:true});check('array actor input rejected',()=>assert.equal(r.status,400));
 r=await req('/api/runs','POST',{actorId:'youtube-scraper',input:{searchKeywords:'web scraping'},useLiveCrawl:true});check('unsupported keyword search gives explicit 422',()=>assert.equal(r.status,422));
 await req('/api/settings','PATCH',{dailyCapUsd:1});
 r=await req('/api/runs','POST',{input:{url:'https://example.com'},useLiveCrawl:true,estCost:0.75});check('estimated budget first run',()=>assert.equal(r.status,201));
 r=await req('/api/runs','POST',{input:{url:'https://example.com'},useLiveCrawl:true,estCost:0.5});check('daily budget blocks cumulative excess',()=>assert.equal(r.status,429));
 // Results and the temporary database are retained for inspection.
 writeFileSync(path.join(dir,'audit-results.json'),JSON.stringify({checks,dbPath,pid:server.pid},null,2));
 console.log(JSON.stringify({checks,dbPath,pid:server.pid}));
 if(process.env.KEEP_AUDIT_SERVER==='1'){server.unref();server.stdout.destroy();server.stderr.destroy();}else server.kill();
} catch(err){server.kill();throw err;}
