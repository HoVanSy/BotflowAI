import 'dotenv/config';
import { app } from './src/server.js';

async function run() {
  console.log('🚀 Starting BotFlow AI Test Run...');
  
  await app.listen({ port: 3000, host: '127.0.0.1' });
  console.log('✅ Server started on http://127.0.0.1:3000');

  const baseUrl = 'http://127.0.0.1:3000';

  // 1. Health check
  console.log('\n--- 1. Testing GET /health ---');
  const healthRes = await fetch(`${baseUrl}/health`);
  const healthJson = await healthRes.json();
  console.log('Health Response:', healthJson);
  if (healthRes.status !== 200) throw new Error('Health check failed');

  // 2. Register
  console.log('\n--- 2. Testing POST /api/v1/auth/register ---');
  const uniqueEmail = `admin_${Date.now()}@botflow.ai`;
  const registerRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: uniqueEmail,
      password: 'StrongPassword123!',
      fullName: 'Super Admin',
      workspaceName: 'Acme Corp HQ',
    }),
  });
  const registerJson = await registerRes.json();
  console.log('Register Status:', registerRes.status);
  console.log('Register Result:', JSON.stringify(registerJson, null, 2));
  if (registerRes.status !== 201) throw new Error('Register failed');

  const token = registerJson.accessToken;
  const user = registerJson.user;
  const defaultWs = registerJson.defaultWorkspace;

  // 3. Login
  console.log('\n--- 3. Testing POST /api/v1/auth/login ---');
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: uniqueEmail,
      password: 'StrongPassword123!',
    }),
  });
  const loginJson = await loginRes.json();
  console.log('Login Status:', loginRes.status);
  console.log('Login User:', loginJson.user);
  if (loginRes.status !== 200) throw new Error('Login failed');

  // 4. GET /me (Protected)
  console.log('\n--- 4. Testing GET /api/v1/auth/me (Protected with JWT) ---');
  const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const meJson = await meRes.json();
  console.log('Me Status:', meRes.status);
  console.log('Current User:', meJson.user);
  if (meRes.status !== 200) throw new Error('Auth /me failed');

  // 5. GET /workspaces (Protected)
  console.log('\n--- 5. Testing GET /api/v1/workspaces ---');
  const wsRes = await fetch(`${baseUrl}/api/v1/workspaces`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const wsJson = await wsRes.json();
  console.log('Workspaces Status:', wsRes.status);
  console.log('User Workspaces:', wsJson.workspaces);
  if (wsRes.status !== 200) throw new Error('List workspaces failed');

  // 6. POST /workspaces (Create another workspace)
  console.log('\n--- 6. Testing POST /api/v1/workspaces ---');
  const createWsRes = await fetch(`${baseUrl}/api/v1/workspaces`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      name: 'Marketing & Growth Lab',
    }),
  });
  const createWsJson = await createWsRes.json();
  console.log('Create Workspace Status:', createWsRes.status);
  console.log('Created Workspace:', createWsJson.workspace);
  if (createWsRes.status !== 201) throw new Error('Create workspace failed');

  console.log('\n🎉 ALL TESTS PASSED! Hệ thống hoạt động hoàn hảo 100%!');

  await app.close();
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
