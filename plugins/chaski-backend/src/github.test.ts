import { githubPreflight } from './github';

const config = {
  enabled: true,
  owner: 'demo',
  repoPrefix: 'chaski-demo-',
  token: 'fixture-secret',
};
describe('GitHub preflight (FIXTURE_TEST)', () => {
  const request = jest.fn();
  beforeEach(() => request.mockReset());
  it('does not contact GitHub when disabled or incomplete', async () => {
    expect((await githubPreflight({ enabled: false }, request)).status).toBe(
      'DISABLED',
    );
    expect((await githubPreflight({ enabled: true }, request)).status).toBe(
      'BLOCKED',
    );
    expect(request).not.toHaveBeenCalled();
  });
  it('rejects unsafe owners and prefixes before sending credentials', async () => {
    expect(
      (await githubPreflight({ ...config, owner: '../escape' }, request))
        .status,
    ).toBe('BLOCKED');
    expect(
      (await githubPreflight({ ...config, repoPrefix: 'arbitrary-' }, request))
        .status,
    ).toBe('BLOCKED');
    expect(request).not.toHaveBeenCalled();
  });
  it('verifies identity without claiming untested write capabilities', async () => {
    request
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ login: 'demo' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ type: 'User' }),
      });
    const result = await githubPreflight(config, request);
    expect(result.status).toBe('IDENTITY_VERIFIED');
    expect(result.capabilities.repositoryCreation).toBe('PENDING');
    expect(JSON.stringify(result)).not.toContain(config.token);
  });
  it('rejects mismatched personal owners', async () => {
    request
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ login: 'someone-else' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ type: 'User' }),
      });
    expect((await githubPreflight(config, request)).status).toBe('BLOCKED');
  });
  it('fails closed and redacts network errors', async () => {
    request.mockRejectedValue(new Error('fixture-secret'));
    const result = await githubPreflight(config, request);
    expect(result.status).toBe('BLOCKED');
    expect(JSON.stringify(result)).not.toContain(config.token);
  });
  it('requires active organization membership', async () => {
    request
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ login: 'demo' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ type: 'Organization' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ state: 'pending' }),
      });
    expect((await githubPreflight(config, request)).status).toBe('BLOCKED');
  });
});
