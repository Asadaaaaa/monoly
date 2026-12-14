module.exports = {
  apps: [
    {
      name: 'monopoly-3d-server',
      cwd: '/home/asada/app/monopoly/server',
      script: 'src/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 4010,
      },
    },
  ],
};
