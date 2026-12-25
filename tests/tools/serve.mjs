// The built server on the test port, with the test-only "give me this item" message switched on.
process.env.PORT = '8799'; process.env.TEST_HOOKS = '1';
await import('../../dist/server/main.js');
