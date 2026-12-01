import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {withLocalIdentity} from './local-identity.mjs';
import {demoTarget} from './common.mjs';
// --name=chaski-demo-x selects another registered demo (default: chaski-demo-items-free).
const target=demoTarget();
let protectedId;
await withLocalIdentity('developer',async(token,{page})=>{
 const base=`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;const headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
 const list=await fetch(`${base}/repositories`,{headers});assert.equal(list.status,200);
 const repo=(await list.json()).items.find(r=>r.name===target.name);assert(repo);
 const runs=[];
 for(const scenario of ['success','failure','error']){
  const request={method:'POST',headers:{...headers,'Idempotency-Key':`sim-demo-${scenario}-v1`},body:JSON.stringify({repositoryId:repo.id,scenario})};
  const response=await fetch(`${base}/simulations`,request);assert.equal(response.status,200);const run=await response.json();assert.equal(run.origin,'SIMULATED');assert.equal(run.deploymentAllowed,false);
  const replay=await fetch(`${base}/simulations`,request);assert.equal((await replay.json()).id,run.id);
  const evidence=await fetch(`${base}/simulations/${run.id}/evidence`,{headers});assert.equal(evidence.status,200);assert.equal((await evidence.json()).manifest.origin,'SIMULATED');runs.push(run);
 }
 protectedId=runs[0].id;
 await page.reload();await page.getByRole('heading',{name:'Laboratorio de calidad · SIMULATED'}).waitFor();
 const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:`Verificar y descargar manifiesto ${protectedId.slice(0,8)}`}).click();const download=await downloadPromise;assert(download.suggestedFilename().startsWith('SIMULATED-'));
 await fs.mkdir('chaski/evidence/dev-sessions/H06-demo',{recursive:true});await fs.writeFile('chaski/evidence/dev-sessions/H06-demo/runs.json',JSON.stringify(runs,null,2));
 console.log('Tres escenarios persistidos, replay, integridad y descarga de manifiesto desde UI comprobados.');
});
await withLocalIdentity('viewer',async token=>{
 const base=`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;const headers={authorization:`Bearer ${token}`,'content-type':'application/json'};
 assert.equal((await fetch(`${base}/simulations/${protectedId}/evidence`,{headers})).status,404);
 assert.equal((await fetch(`${base}/simulations`,{method:'POST',headers,body:'{}'})).status,403);
 console.log('Viewer: lectura ajena 404 y ejecución 403 comprobadas.');
});
