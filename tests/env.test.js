/**
 * tests/env.test.js
 * Validates that config/env.js loads and exposes the expected shape.
 */

// Force test mode before loading env so the "placeholder" warning stays quiet.
process.env.NODE_ENV = 'test';

const env = require('../config/env');

describe('config/env.js', () => {
  test('exports an object', () => {
    expect(env).toBeDefined();
    expect(typeof env).toBe('object');
  });

  test('nodeEnv is set to "test"', () => {
    expect(env.nodeEnv).toBe('test');
    expect(env.isTest).toBe(true);
    expect(env.isProduction).toBe(false);
  });

  test('port is a positive number', () => {
    expect(typeof env.port).toBe('number');
    expect(env.port).toBeGreaterThan(0);
  });

  test('appName has a default value', () => {
    expect(typeof env.appName).toBe('string');
    expect(env.appName.length).toBeGreaterThan(0);
  });

  test('gemini config exposes all expected keys', () => {
    expect(env.gemini).toBeDefined();
    expect(typeof env.gemini.model).toBe('string');
    expect(typeof env.gemini.timeoutMs).toBe('number');
    expect(typeof env.gemini.maxRetries).toBe('number');
  });

  test('rateLimit config exposes numeric windowMs and max', () => {
    expect(env.rateLimit).toBeDefined();
    expect(typeof env.rateLimit.windowMs).toBe('number');
    expect(typeof env.rateLimit.max).toBe('number');
  });

  test('cors config exposes origin', () => {
    expect(env.cors).toBeDefined();
    expect(typeof env.cors.origin).toBe('string');
  });

  test('boolean helper flags are booleans', () => {
    expect(typeof env.isProduction).toBe('boolean');
    expect(typeof env.isDevelopment).toBe('boolean');
    expect(typeof env.isTest).toBe('boolean');
  });
});
