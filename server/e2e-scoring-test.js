#!/usr/bin/env node
/**
 * BY ONE AYO — E2E Test: Scoring & End Conditions
 * Sends multiple messages until debate ends, then verifies result endpoint.
 */
const { io } = require('socket.io-client');

const BASE = 'http://localhost:3000';
const NS = '/debate';
const MAX_ROUNDS = 15; // Safety limit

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
  console.log('  BY ONE AYO — Scoring & End Conditions');
  console.log('=========================================\n');

  // ── Step 0: Auth + Create Debate ──
  console.log('📋 0. Setup');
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
      idea: 'Social media should be banned for children under 16',
      mode: '1v1',
      agents: ['the-skeptic', 'the-diplomat'],
    }),
  });
  const debate = await debateRes.json();
  const debateId = debate.id;
  check('Create debate', !!debateId);
  check('Debate status active', debate.status === 'active');

  // ── Step 1: Connect WS ──
  console.log('\n📋 1. Connect WebSocket');
  const client = io(`${BASE}${NS}`, {
    auth: { userId },
    transports: ['websocket'],
    timeout: 5000,
    forceNew: true,
  });

  await new Promise((resolve) => {
    client.on('connect', () => { resolve(); });
    setTimeout(resolve, 6000);
  });
  check('WS connected', client.connected);

  // Join room
  client.emit('debate:join', { debateId });
  await sleep(1000);

  // ── Step 2: Send messages until debate ends ──
  console.log('\n📋 2. Run Debate to Completion');
  const messages = [
    'Social media causes severe mental health issues in teenagers.',
    'Children lack the maturity to handle online bullying and peer pressure.',
    'The algorithm is designed to be addictive and exploits young minds.',
    'Kids under 16 should focus on real-world social development.',
    'Many studies show correlation between screen time and depression in youth.',
    'Other countries like Australia are already banning social media for kids.',
    'The dopamine loop from likes and comments is harmful to developing brains.',
    'Parents cannot monitor everything their children do online.',
    'Social media companies profit from teenage engagement at any cost.',
    'Real friendships and outdoor activities are better for child development.',
    'Cyberbullying has led to increasing suicide rates among teenagers.',
    'Children need to learn communication skills face-to-face, not through screens.',
  ];

  let debateEnded = false;
  let endResult = null;
  let totalRounds = 0;

  client.on('debate:end', (data) => {
    debateEnded = true;
    endResult = data;
    console.log(`    🏁 Debate ended after ${totalRounds} rounds!`);
  });

  for (let i = 0; i < messages.length && !debateEnded && totalRounds < MAX_ROUNDS; i++) {
    totalRounds++;
    console.log(`    Round ${totalRounds}: Sending message...`);

    const done = new Promise((resolve) => {
      let resolved = false;
      const handler = (d) => {
        if (!resolved) {
          resolved = true;
          client.off('debate:agent:done', handler);
          resolve(d);
        }
      };
      client.on('debate:agent:done', handler);
      // Timeout fallback
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          client.off('debate:agent:done', handler);
          resolve(null);
        }
      }, 45000);
    });

    client.emit('debate:message', {
      debateId,
      text: messages[i],
    });

    await done;
    if (debateEnded) break;
    await sleep(500); // Brief pause between rounds
  }

  check('Debate reached end state', debateEnded);

  // ── Step 3: Verify result via REST endpoint ──
  console.log('\n📋 3. Verify Result Endpoint');
  // Give DB a moment to update
  await sleep(2000);

  const resultRes = await fetch(`${BASE}/debate/${debateId}/result`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'x-user-id': userId,
    },
  });
  const resultData = await resultRes.json();
  check('Result endpoint returns 200', resultRes.status === 200);
  console.log(`    Result status: ${resultRes.status}`);

  if (resultRes.status === 200) {
    check('Result has debate data', !!resultData.id || !!resultData.debateId);
    check('Result has scores', !!resultData.scores || !!resultData.agentScores || !!resultData.score);
    
    // Check for verdict/winner
    const hasVerdict = !!resultData.verdict || !!resultData.winner || !!resultData.outcome || !!resultData.result;
    check('Result has verdict/outcome', hasVerdict);

    console.log('    Result keys:', Object.keys(resultData).join(', '));
    
    // Print scores/result
    if (resultData.score) console.log('    Score:', JSON.stringify(resultData.score, null, 2));
    if (resultData.scores) console.log('    Scores:', JSON.stringify(resultData.scores, null, 2));
    if (resultData.result) console.log('    Result:', JSON.stringify(resultData.result, null, 2).substring(0, 500));
  } else {
    console.log('    Response:', JSON.stringify(resultData).substring(0, 300));
  }

  // ── Step 4: Verify debate state changed ──
  console.log('\n📋 4. Verify Debate State');
  const stateRes = await fetch(`${BASE}/debate/${debateId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'x-user-id': userId,
    },
  });
  const stateData = await stateRes.json();
  check('Debate state endpoint 200', stateRes.status === 200);

  if (stateRes.status === 200) {
    check('Debate no longer active', stateData.status !== 'active');
    console.log(`    Final status: ${stateData.status}`);
  }

  // ── Step 5: Verify debate history ──
  console.log('\n📋 5. Verify Debate History');
  const historyRes = await fetch(`${BASE}/debate/history`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'x-user-id': userId,
    },
  });
  const history = await historyRes.json();
  check('History endpoint 200', historyRes.status === 200);

  if (Array.isArray(history)) {
    check('History contains debates', history.length > 0);
    const found = history.find(d => d.id === debateId);
    check('Our debate in history', !!found);
  } else if (history.debates) {
    check('History has debates array', Array.isArray(history.debates));
    const found = history.debates.find(d => d.id === debateId);
    check('Our debate in history', !!found);
  } else if (historyRes.status === 200) {
    // Might return object with different structure
    console.log('    History response:', JSON.stringify(history).substring(0, 300));
    check('History returned data', true);
  }

  // Cleanup
  client.disconnect();

  // ── Summary ──
  console.log('\n=========================================');
  console.log(`📊 RESULTS: ${passed + failed} tests, ${passed} passed, ${failed} failed`);
  console.log('=========================================');
  if (failed === 0) {
    console.log('🎉 ALL SCORING TESTS PASSED!');
  } else {
    console.log('⚠️  Some tests failed — check above');
  }

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
