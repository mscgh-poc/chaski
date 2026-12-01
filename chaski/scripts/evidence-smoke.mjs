import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {withLocalIdentity} from './local-identity.mjs';
import {verifyArchive,verifyAudit} from './verify-evidence.mjs';
const directory='chaski/evidence/dev-sessions/H07-demo';
await fs.mkdir(directory,{recursive:true});
const saved=await fs.readFile(`${directory}/checks.json`,'utf8').then(JSON.parse).catch(()=>null);
const checks=[];
let firstId;
await withLocalIdentity('developer',async(token,{page})=>{
 const base=`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;const headers={authorization:`Bearer ${token}`};
 const response=await fetch(`${base}/simulations`,{headers});assert.equal(response.status,200);const runs=(await response.json()).items;
 for(const scenario of ['success','failure','error']){
  const run=runs.find(r=>r.scenario===scenario&&!r.purged_at);assert(run,`Falta escenario ${scenario}; ejecutar simulation-smoke`);firstId??=run.id;
  const download=await fetch(`${base}/simulations/${run.id}/archive`,{headers});assert.equal(download.status,200);const zip=Buffer.from(await download.arrayBuffer());
  const receiptResponse=await fetch(`${base}/simulations/${run.id}/evidence`,{headers});assert.equal(receiptResponse.status,200);const receipt=await receiptResponse.json();assert.equal(verifyArchive(zip,receipt).origin,'SIMULATED');
  const changed=Buffer.from(zip);changed[40]^=1;assert.throws(()=>verifyArchive(changed,receipt));
  const prior=saved?.find(c=>c.id===run.id);if(prior)assert.equal(prior.zipHash,receipt.zipHash,'El ZIP debe permanecer idéntico tras reinicio');
  await fs.writeFile(`${directory}/${scenario}.zip`,zip);await fs.writeFile(`${directory}/${scenario}-receipt.json`,JSON.stringify(receipt,null,2));checks.push({id:run.id,scenario,zipHash:receipt.zipHash});
 }
 await page.reload();const downloading=page.waitForEvent('download');await page.getByRole('button',{name:`Descargar ZIP ${firstId.slice(0,8)}`,exact:true}).click();assert((await downloading).suggestedFilename().endsWith('.zip'));
 console.log('ZIP éxito/fallo/error: verificador independiente, alteración rechazada y descarga UI comprobados.');
});
await withLocalIdentity('operator',async token=>{
 const base=`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;const headers={authorization:`Bearer ${token}`};
 const response=await fetch(`${base}/evidence/audit`,{headers});assert.equal(response.status,200);const audit=await response.json();verifyAudit(audit);await fs.writeFile(`${directory}/audit.json`,JSON.stringify(audit,null,2));
 const changed=structuredClone(audit);changed.head.hash='f'.repeat(64);assert.throws(()=>verifyAudit(changed));
 assert.equal((await fetch(`${base}/evidence/retention?days=30`,{headers})).status,200);console.log('Auditoría verificada; cabecera alterada rechazada; plan de retención accesible al operador.');
});
await withLocalIdentity('viewer',async token=>{
 const base=`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski`;const headers={authorization:`Bearer ${token}`};
 assert.equal((await fetch(`${base}/simulations/${firstId}/archive`,{headers})).status,404);
 assert.equal((await fetch(`${base}/evidence/audit`,{headers})).status,403);
 assert.equal((await fetch(`${base}/evidence/retention`,{headers})).status,403);console.log('Acceso ajeno al ZIP y operaciones administrativas rechazado.');
});
await fs.writeFile(`${directory}/checks.json`,JSON.stringify(checks,null,2));
if(saved)console.log('Comparación con ejecución anterior: hashes ZIP conservados.');
