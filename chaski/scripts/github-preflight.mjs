import { withLocalIdentity } from './local-identity.mjs';

await withLocalIdentity('operator', async token => {
  const response = await fetch(
    `http://localhost:${process.env.CHASKI_BACKEND_PORT}/api/chaski/github/preflight`,
    {
      headers: { authorization: `Bearer ${token}` },
    },
  );
  if (!response.ok) throw new Error(`Preflight HTTP ${response.status}`);
  const result = await response.json();
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'IDENTITY_VERIFIED') process.exitCode = 1;
});
