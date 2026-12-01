// For a detailed explanation regarding each configuration property, visit:
// https://jestjs.io/docs/en/configuration.html

module.exports = {
  testEnvironment: 'jsdom',
  clearMocks: true,
  coverageDirectory: 'coverage',
  moduleNameMapper: {
    '\\.css$': 'identity-obj-proxy',
    '\\.woff2$': '<rootDir>/config/jest/fontMock.js'
  },
  automock: false,
  setupFiles: [
    './setupTests.js'
  ],
  transform: {
    '^.+\\.(t|j)sx?$': ['@swc/jest']
  }
}
