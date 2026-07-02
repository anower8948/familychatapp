/**
 * PM2 process file. From the project root on your server:
 *   pm2 start ecosystem.config.js
 *   pm2 save
 */
module.exports = {
  apps: [
    {
      name: 'family-chat',
      cwd: './server',
      script: 'dist/index.js',
      instances: 1,            // Socket.IO presence is in-memory: keep 1 instance
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
