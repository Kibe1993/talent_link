process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
await import('../node_modules/node-pg-migrate/bin/node-pg-migrate.js');