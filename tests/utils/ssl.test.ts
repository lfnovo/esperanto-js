import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getSslVerify } from '../../src/utils/ssl.js';

afterEach(() => {
  delete process.env.ESPERANTO_SSL_VERIFY;
  delete process.env.ESPERANTO_SSL_CA_BUNDLE;
});

describe('getSslVerify', () => {
  test('defaults to true', () => {
    expect(getSslVerify({})).toBe(true);
  });

  test('config verifySsl false wins', () => {
    expect(getSslVerify({ verifySsl: false })).toBe(false);
  });

  test('string boolean values are normalized', () => {
    expect(getSslVerify({ verifySsl: 'false' })).toBe(false);
    expect(getSslVerify({ verifySsl: 'no' })).toBe(false);
    expect(getSslVerify({ verifySsl: 'true' })).toBe(true);
  });

  test('invalid verifySsl type throws', () => {
    expect(() => getSslVerify({ verifySsl: 'maybe' })).toThrow(/verifySsl must be a boolean/);
  });

  test('config CA bundle takes priority over verifySsl', () => {
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-ssl-'));
    const caPath = join(dir, 'ca.pem');
    writeFileSync(caPath, 'fake-cert');
    expect(getSslVerify({ sslCaBundle: caPath, verifySsl: false })).toBe(caPath);
  });

  test('missing CA bundle file throws', () => {
    expect(() => getSslVerify({ sslCaBundle: '/nonexistent/ca.pem' })).toThrow(
      /CA bundle file not found/,
    );
  });

  test('env ESPERANTO_SSL_VERIFY=false disables verification', () => {
    process.env.ESPERANTO_SSL_VERIFY = 'false';
    expect(getSslVerify({})).toBe(false);
  });

  test('env CA bundle takes priority over env verify', () => {
    const dir = mkdtempSync(join(tmpdir(), 'esperanto-ssl-'));
    const caPath = join(dir, 'ca.pem');
    writeFileSync(caPath, 'fake-cert');
    process.env.ESPERANTO_SSL_CA_BUNDLE = caPath;
    process.env.ESPERANTO_SSL_VERIFY = 'false';
    expect(getSslVerify({})).toBe(caPath);
  });

  test('config verifySsl beats env settings', () => {
    process.env.ESPERANTO_SSL_VERIFY = 'false';
    expect(getSslVerify({ verifySsl: true })).toBe(true);
  });
});
