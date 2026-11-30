import { withLocalIdentity } from './local-identity.mjs';

const [name, key] = process.argv.slice(2);
if (!name || !key) {
  console.error('Uso: yarn chaski:bootstrap:reserve chaski-demo-nombre clave-idempotente');
  process.exitCode = 1;
} else {
  await withLocalIdentity('developer', async token => {
    const response = await fetch(`http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski/bootstrap/reservations`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ name, groupOwner: 'group:default/chaski-development' }),
    });
    console.log(JSON.stringify(await response.json(), null, 2));
    if (!response.ok) process.exitCode = 1;
  });
}
