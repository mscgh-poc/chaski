import { ServiceInput, validateService } from './chaski-generate';

const owner = 'group:default/chaski-development';
const valid: ServiceInput = {
  name: 'chaski-demo-service',
  description: 'Demo',
  owner,
  system: 'system:default/chaski-demo',
  runtime: 'node24',
  visibility: 'public',
};
describe('server-side service validation', () => {
  it('accepts an authorized owner', () =>
    expect(() => validateService(valid, [owner])).not.toThrow());
  it.each([
    '../escape',
    'demo',
    'chaski-UPPER',
    'chaski-a--b',
    'chaski-a-',
    `chaski-${'a'.repeat(49)}`,
  ])('rejects unsafe name %s', name => {
    expect(() => validateService({ ...valid, name }, [owner])).toThrow(
      'Nombre',
    );
  });
  it('rejects forged ownership even for a valid group', () => {
    expect(() =>
      validateService(valid, ['group:default/chaski-operations']),
    ).toThrow('grupo propio');
  });
  it.each([
    { runtime: 'node18' },
    { visibility: 'private' },
    { system: 'system:default/unknown' },
    { description: '' },
    { description: 'bad\ntext' },
  ])('rejects unsupported parameters %j', changes => {
    expect(() => validateService({ ...valid, ...changes }, [owner])).toThrow();
  });
});
