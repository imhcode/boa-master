#!/usr/bin/env node
/**
 * BY ONE AYO — WebSocket E2E Test
 * Tests: connect, join, typing, message, action, events, disconnect
 */
const { io } = require('socket.io-client');

const BASE = 'http://localhost:3000';
const NS = '/debate';

let passed = 0;
let failed = 0;

function check(name, condition) {
  if (condition) {
    console.log(`  ✅ ${name}`);
    passed++;
  } else {
    console.log(`  ❌ ${name}`);
    failed++;
  }
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function main() {
  console.log('=========================================');
  console.log('  BY ONE AYO — WebSocket E2E Test');
  console.log('=========================================\n');

  // ── Step 0: Get JWT + create debate via REST ──
  console.log('📋 0. Setup: Auth + Create Debate via REST');
  const authRes = await fetch(`${BASE}/auth/guest`, { method: 'POST' });
  const { token } = await authRes.json();
  check('Guest auth', !!token);

  const meRes = await fetch(`${BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const me = await meRes.json();
  const userId = me.id;
  check('Get userId', !!userId);

  const debateRes = await fetch(`${BASE}/debate/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-user-id': userId,
    },
    body: JSON.stringify({
      idea: 'AI should replace teachers in schools',
      mode: '1v1',
      agents: ['the-skeptic', 'the-diplomat'],
    }),
  });
  const debate = await debateRes.json();
  const debateId = debate.id;
  check('Create debate', !!debateId);

  // ── Step 1: Connect ──
  console.log('\n📋 1. WebSocket Connection');
  let connected = false;
  const client = io(`${BASE}${NS}`, {
    auth: { userId },
    transports: ['websocket'],
    timeout: 5000,
    forceNew: true,
  });

  await new Promise((resolve, reject) => {
    client.on('connect', () => {
      connected = true;
      check('WS connected', true);
      resolve();
    });
    client.on('connect_error', (err) => {
      check('WS connected', false);
      console.log(`    Error: ${err.message}`);
      resolve();
    });
    setTimeout(() => {
      if (!connected) {
        check('WS connected (timeout)', false);
        resolve();
      }
    }, 6000);
  });

  if (!connected) {
    console.log('\n❌ Cannot proceed without WS connection');
    process.exit(1);
  }

  // ── Step 2: Join debate room ──
  console.log('\n📋 2. Join Debate Room');
  let joinState = null;
  let joinError = null;

  client.on('debate:state', (data) => { joinState = data; });
  client.on('debate:error', (data) => { joinError = data; });

  client.emit('debate:join', { debateId });
  await sleep(2000);

  check('Join: got debate:state', !!joinState);
  check('Join: no error', !joinError);
  if (joinState) {
    check('Join: state has id', joinState.id === debateId);
    check('Join: state has agents', Array.isArray(joinState.agents) && joinState.agents.length >= 2);
  }

  // ── Step 3: Typing indicator ──
  console.log('\n📋 3. Typing Indicator');
  let typingEvent = null;

  client.on('debate:typing', (data) => { typingEvent = data; });
  client.emit('debate:typing', { debateId });
  await sleep(500);

  check('Typing: received event', !!typingEvent);
  check('Typing: isTyping=true', typingEvent?.isTyping === true);

  // Wait for auto-stop (3s timeout)
  await sleep(3500);
  check('Typing: auto-stopped after 3s', typingEvent?.isTyping === false);

  // ── Step 4: Send message ──
  console.log('\n📋 4. Send Message (debate:message)');
  const events = [];
  const agentChunks = [];
  let agentDone = null;
  let agentSpeaking = null;

  // Clear previous listeners by tracking new ones
  client.on('debate:agent:speaking', (d) => { agentSpeaking = d; events.push({ type: 'speaking', data: d }); });
  client.on('debate:agent:message', (d) => { agentChunks.push(d); events.push({ type: 'chunk', data: d }); });
  client.on('debate:agent:done', (d) => { agentDone = d; events.push({ type: 'done', data: d }); });
  client.on('debate:tension', (d) => { events.push({ type: 'tension', data: d }); });
  client.on('debate:alignment', (d) => { events.push({ type: 'alignment', data: d }); });
  client.on('debate:user:hr', (d) => { events.push({ type: 'hr', data: d }); });
  client.on('debate:error', (d) => { events.push({ type: 'error', data: d }); });

  client.emit('debate:message', {
    debateId,
    text: 'AI can personalize learning for each student better than any human teacher.',
  });

  // Wait for agent response (LLM call + streaming)
  console.log('    ⏳ Waiting for LLM response...');
  await sleep(30000);

  check('Message: agent started speaking', !!agentSpeaking);
  check('Message: got agent chunks', agentChunks.length > 0);
  check('Message: agent finished speaking', !!agentDone);
  check('Message: no errors', !events.some(e => e.type === 'error'));

  if (agentDone) {
    check('Message: agent name present', !!agentDone.agentName);
    check('Message: full message present', !!agentDone.message && agentDone.message.length > 10);
    console.log(`    💬 Agent "${agentDone.agentName}" replied (${agentDone.message.length} chars)`);
  }

  // Check state update events
  const tensionEvents = events.filter(e => e.type === 'tension');
  const alignmentEvents = events.filter(e => e.type === 'alignment');
  const hrEvents = events.filter(e => e.type === 'hr');
  check('Message: got tension updates', tensionEvents.length > 0);
  check('Message: got alignment updates', alignmentEvents.length > 0);
  check('Message: got HR update', hrEvents.length > 0);

  // ── Step 5: Send action (defend) ──
  console.log('\n📋 5. Send Action (debate:action → defend)');
  const actionEvents = [];
  let actionDone = null;

  // Use a fresh listener approach - reset trackers
  const origOn = client.on.bind(client);
  client._actionSpeaking = null;
  client._actionChunks = [];
  client._actionDone = null;

  // We'll reuse existing listeners - just track timing
  const beforeAction = Date.now();
  agentChunks.length = 0;
  agentDone = null;

  client.emit('debate:action', {
    debateId,
    action: { type: 'defend' },
  });

  console.log('    ⏳ Waiting for action response...');
  await sleep(30000);

  check('Action: got agent response', agentChunks.length > 0 || !!agentDone);
  check('Action: no errors', !events.slice(-20).some(e => e.type === 'error'));

  if (agentDone) {
    console.log(`    💬 Agent "${agentDone.agentName}" replied to defend action`);
  }

  // ── Step 6: Leave room ──
  console.log('\n📋 6. Leave Debate Room');
  client.emit('debate:leave', { debateId });
  await sleep(500);
  check('Leave: emitted (no crash)', true);

  // ── Step 7: Disconnect ──
  console.log('\n📋 7. Disconnect');
  client.disconnect();
  await sleep(1000);
  check('Disconnect: clean', !client.connected);

  // ── Summary ──
  console.log('\n=========================================');
  console.log(`📊 RESULTS: ${passed + failed} tests, ${passed} passed, ${failed} failed`);
  console.log('=========================================');
  if (failed === 0) {
    console.log('🎉 ALL WS TESTS PASSED!');
  } else {
    console.log('⚠️  Some tests failed — check above');
  }

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
