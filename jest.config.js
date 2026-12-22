/**
 * jest.config.js
 * ---------------------------------------------------------------------------
 * Phase 26 — raised coverage thresholds and longer timeout for the new
 * end-to-end journey tests.
 * ---------------------------------------------------------------------------
 */

module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  verbose: true,
  testTimeout: 60000, // raised from 30000 — journey tests hit Atlas multiple times
  detectOpenHandles: true,
  forceExit: true,
  collectCoverageFrom: [
    'config/**/*.js',
    'controllers/**/*.js',
    'services/**/*.js',
    'utils/**/*.js',
    'middleware/**/*.js',
    '!**/node_modules/**',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'text-summary', 'lcov', 'html'],
  coverageThreshold: {
    global: {
      statements: 55,
      branches: 45,
      functions: 55,
      lines: 55,
    },
  },
};
