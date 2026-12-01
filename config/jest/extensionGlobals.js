// Imported first by tests that need the extension build's globals in place before
// the modules under test read them at load time.
global.__IS_EXTENSION__ = true
global.chrome = { runtime: { getURL: path => `moz-extension://5a3e2b1c-0000-4000-8000-123456789abc/${path}` } }
