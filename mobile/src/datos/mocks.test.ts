import { usarMocks } from './instancia';

describe('EXPO_PUBLIC_USE_MOCKS', () => {
  const original = process.env.EXPO_PUBLIC_USE_MOCKS;

  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_USE_MOCKS;
    else process.env.EXPO_PUBLIC_USE_MOCKS = original;
  });

  it('usa mocks si no está definida o vale true', () => {
    delete process.env.EXPO_PUBLIC_USE_MOCKS;
    expect(usarMocks()).toBe(true);
    process.env.EXPO_PUBLIC_USE_MOCKS = 'true';
    expect(usarMocks()).toBe(true);
    process.env.EXPO_PUBLIC_USE_MOCKS = ' TRUE ';
    expect(usarMocks()).toBe(true);
  });

  it('usa el API si vale false', () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = 'false';
    expect(usarMocks()).toBe(false);
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    expect(usarMocks()).toBe(false);
    process.env.EXPO_PUBLIC_USE_MOCKS = 'no';
    expect(usarMocks()).toBe(false);
  });
});
