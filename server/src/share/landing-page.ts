// HTML landing page renderer for shareable links.
// Pure function — no dependencies on NestJS or frameworks.
// Dark theme matching BY ONE AYO app aesthetic.

interface BrainstormData {
  id: string;
  idea: string;
  focus: string | null;
  language: string;
  agents: Array<{ name: string; role: string }>;
  turns: Array<{ role: string; agentName?: string; content: string }>;
  output: Record<string, unknown> | null;
  revisions: unknown[];
  turnCount: number;
  maxTurns: number;
  createdAt: Date | null;
  finishedAt: Date | null;
}

interface DebateScore {
  logic: number;
  defense: number;
  consistency: number;
  total: number;
  xp: number;
  badges: unknown;
  insights: unknown;
}

interface DebateData {
  id: string;
  topic: string;
  mode: string;
  agents: Array<{ name: string; role: string; tension?: number; alignment?: number; trust?: number }>;
  turns: Array<{ role: string; agentName?: string; content: string; strength?: string; clash?: boolean }>;
  turnCount: number;
  result: Record<string, unknown> | null;
  score: DebateScore | null;
  createdAt: Date | null;
  finishedAt: Date | null;
}

function h(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(d: Date | string | null): string {
  if (!d) return '';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('id-ID', {
    year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function getGradeColor(total: number): string {
  if (total >= 90) return '#ffd700'; // S - gold
  if (total >= 80) return '#00e676'; // A - green
  if (total >= 70) return '#64b5f6'; // B - blue
  if (total >= 60) return '#ffb74d'; // C - orange
  if (total >= 50) return '#e57373'; // D - red
  return '#ef5350';                   // F - dark red
}

function getGrade(total: number): string {
  if (total >= 90) return 'S';
  if (total >= 80) return 'A';
  if (total >= 70) return 'B';
  if (total >= 60) return 'C';
  if (total >= 50) return 'D';
  return 'F';
}

function renderScoreBar(label: string, value: number, max: number, color: string): string {
  const pct = Math.min(100, (value / max) * 100);
  return `
    <div class="score-row">
      <span class="score-label">${h(label)}</span>
      <span class="score-value">${value}/${max}</span>
      <div class="score-bar-bg">
        <div class="score-bar-fill" style="width:${pct}%;background:${color}"></div>
      </div>
    </div>`;
}

const BASE_CSS = `
*{margin:0;padding:0;box-sizing:border-box}
body{background:#0a0a0f;color:#f0f0f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6}
.container{max-width:800px;margin:0 auto;padding:24px 16px}
.header{text-align:center;margin-bottom:32px;padding-bottom:24px;border-bottom:1px solid #1a1a2e}
.header h1{font-size:28px;font-weight:700;background:linear-gradient(135deg,#6c5ce7,#00cec9);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.header .subtitle{color:#888;font-size:14px;margin-top:4px}
.badge{display:inline-block;padding:4px 12px;border-radius:12px;font-size:12px;font-weight:600;margin-top:8px}
.badge-brainstorm{background:#6c5ce7;color:#fff}
.badge-debate{background:#e17055;color:#fff}
.section{margin-bottom:24px;background:#12121a;border-radius:12px;padding:20px;border:1px solid #1a1a2e}
.section h2{font-size:16px;font-weight:600;margin-bottom:12px;color:#6c5ce7}
.section .meta{color:#888;font-size:13px;margin-bottom:8px}
.idea-box{background:#1a1a2e;border-radius:8px;padding:16px;margin:12px 0;border-left:3px solid #6c5ce7;font-size:15px;color:#e0e0e0}
.points-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-width:600px){.points-grid{grid-template-columns:1fr}}
.point-item{background:#1a1a2e;border-radius:8px;padding:10px 14px;font-size:13px;color:#ccc;border-left:2px solid #333}
.point-item.str{ border-left-color:#00b894 }
.point-item.weak{ border-left-color:#e17055 }
.point-item.opp{ border-left-color:#6c5ce7 }
.point-item.risk{ border-left-color:#d63031 }
.point-item.sug{ border-left-color:#fdcb6e }
.point-item.q{ border-left-color:#a29bfe }
.point-item.next{ border-left-color:#00cec9 }
.score-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:16px 0}
@media(max-width:600px){.score-grid{grid-template-columns:1fr}}
.grade-card{text-align:center;background:#1a1a2e;border-radius:12px;padding:20px}
.grade-card .grade{font-size:48px;font-weight:800}
.grade-card .xptext{font-size:14px;color:#888;margin-top:4px}
.grade-card .xptext span{color:#fdcb6e;font-weight:700}
.score-row{margin-bottom:10px}
.score-label{font-size:13px;color:#aaa;display:block}
.score-value{font-size:12px;color:#888;float:right}
.score-bar-bg{height:6px;background:#1a1a2e;border-radius:3px;margin-top:4px;overflow:hidden}
.score-bar-fill{height:100%;border-radius:3px;transition:width .5s}
.insight-card{background:#1a1a2e;border-radius:8px;padding:14px;margin-bottom:8px}
.insight-card h3{font-size:13px;color:#888;margin-bottom:4px}
.insight-card p{font-size:14px;color:#ddd}
.turn{margin-bottom:12px;padding:12px;border-radius:8px}
.turn.user{background:#1a1a2e;border-left:3px solid #6c5ce7}
.turn.agent{background:#151525;border-left:3px solid #00cec9}
.turn .turn-role{font-size:11px;font-weight:600;color:#888;margin-bottom:4px}
.turn .turn-agent{font-size:12px;font-weight:600;color:#6c5ce7;margin-bottom:4px}
.turn .turn-content{font-size:14px;color:#ddd;white-space:pre-wrap}
.turn .turn-meta{font-size:11px;color:#555;margin-top:4px}
.highlight-item{padding:10px 14px;background:#1a1a2e;border-radius:8px;margin-bottom:6px;font-size:14px;color:#ccc;border-left:3px solid #fdcb6e}
.agent-row{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.agent-chip{padding:6px 12px;border-radius:16px;font-size:12px;font-weight:500;background:#1a1a2e;color:#ccc;border:1px solid #2a2a3e}
.agent-chip.ally{border-color:#00b894;color:#00b894}
.agent-chip.opponent{border-color:#e17055;color:#e17055}
.footer{text-align:center;padding:24px;color:#555;font-size:12px;border-top:1px solid #1a1a2e;margin-top:32px}
.footer a{color:#6c5ce7;text-decoration:none}
.footer .viewcount{color:#333;margin-top:4px}
`;

export function renderBrainstormPage(data: BrainstormData, viewCount: number): string {
  const output = data.output as Record<string, unknown> | null;
  const sectionsHtml = output ? renderBrainstormSections(output) : '';
  const turnsHtml = data.turns.slice(-20).map(t => {
    const cls = t.role === 'user' ? 'user' : 'agent';
    const agentLabel = t.agentName ? `<div class="turn-agent">@${h(t.agentName)}</div>` : '';
    return `<div class="turn ${cls}">
      <div class="turn-role">${h(t.role)}</div>
      ${agentLabel}
      <div class="turn-content">${h(t.content)}</div>
    </div>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Ringkasan Brainstorm - BY ONE AYO</title>
<meta name="description" content="Ringkasan brainstorm: ${h(data.idea)}">
<meta property="og:title" content="Ringkasan Brainstorm - BY ONE AYO">
<meta property="og:description" content="${h(data.idea)}">
<meta property="og:type" content="article">
<style>${BASE_CSS}</style>
</head>
<body>
<div class="container">
  <div class="header">
    <h1>BY ONE AYO</h1>
    <div class="subtitle">Train your thinking through AI debate</div>
    <span class="badge badge-brainstorm">📋 Ringkasan Brainstorm</span>
  </div>

  <div class="section">
    <h2>💡 Ide</h2>
    <div class="idea-box">${h(data.idea)}</div>
    ${data.focus ? `<div class="meta">🎯 Fokus: ${h(data.focus)}</div>` : ''}
    <div class="meta">🤖 ${data.agents.map(a => h(a.name)).join(', ')}</div>
    <div class="meta">📅 ${formatDate(data.finishedAt || data.createdAt)}</div>
    <div class="meta">💬 ${data.turnCount} pesan</div>
  </div>

  ${sectionsHtml}

  ${turnsHtml ? `<div class="section"><h2>💬 Percakapan</h2><div class="meta">20 pesan terakhir</div>${turnsHtml}</div>` : ''}

  <div class="footer">
    <p>Dibuat dengan <a href="https://localhost:3000" target="_blank">BY ONE AYO</a></p>
    <p class="viewcount">👁️ ${viewCount} dilihat</p>
  </div>
</div>
</body>
</html>`;
}

function renderBrainstormSections(output: Record<string, unknown>): string {
  const sections: Array<{ key: string; label: string; icon: string; color: string }> = [
    { key: 'summary', label: 'Ringkasan', icon: '📝', color: '#6c5ce7' },
    { key: 'strengths', label: 'Kekuatan', icon: '💪', color: '#00b894' },
    { key: 'weaknesses', label: 'Kelemahan', icon: '⚠️', color: '#e17055' },
    { key: 'opportunities', label: 'Peluang', icon: '🚀', color: '#6c5ce7' },
    { key: 'risks', label: 'Risiko', icon: '🔍', color: '#d63031' },
    { key: 'suggestions', label: 'Saran', icon: '💡', color: '#fdcb6e' },
    { key: 'unansweredQuestions', label: 'Pertanyaan Terbuka', icon: '❓', color: '#a29bfe' },
    { key: 'nextSteps', label: 'Langkah Selanjutnya', icon: '🎯', color: '#00cec9' },
  ];

  const clsMap: Record<string, string> = {
    strengths: 'str', weaknesses: 'weak', opportunities: 'opp',
    risks: 'risk', suggestions: 'sug', unansweredQuestions: 'q', nextSteps: 'next',
  };

  let html = '';

  // Summary
  if (output.summary) {
    html += `<div class="section"><h2>📝 Ringkasan</h2><div class="idea-box">${h(String(output.summary))}</div></div>`;
  }

  // Enhanced fields (BMAD)
  const topIdeas = output.topIdeas as string[] | undefined;
  if (topIdeas?.length) {
    html += `<div class="section"><h2>🏆 Ide Teratas</h2><div class="points-grid">${topIdeas.map((idea, i) =>
      `<div class="point-item str">${i+1}. ${h(idea)}</div>`
    ).join('')}</div></div>`;
  }

  const breakthroughs = output.breakthroughs as string[] | undefined;
  if (breakthroughs?.length) {
    html += `<div class="section"><h2>✨ Terobosan</h2><div class="points-grid">${breakthroughs.map(b =>
      `<div class="point-item opp">✨ ${h(b)}</div>`
    ).join('')}</div></div>`;
  }

  const quickWins = output.quickWins as string[] | undefined;
  if (quickWins?.length) {
    html += `<div class="section"><h2>⚡ Quick Wins</h2><div class="points-grid">${quickWins.map(q =>
      `<div class="point-item sug">✅ ${h(q)}</div>`
    ).join('')}</div></div>`;
  }

  // Thematic clusters
  const clusters = output.thematicClusters as Array<{ theme: string; ideas?: string[] }> | undefined;
  if (clusters?.length) {
    html += `<div class="section"><h2>📊 Klaster Tematik</h2>${clusters.map(c =>
      `<div class="insight-card"><h3>${h(c.theme)}</h3>${(c.ideas || []).map(i =>
        `<p style="font-size:13px;color:#ccc;padding:2px 0">• ${h(i)}</p>`
      ).join('')}</div>`
    ).join('')}</div>`;
  }

  // Action plans
  const actionPlans = output.actionPlans as Array<{ idea: string; nextSteps?: string[]; timeline?: string; priority?: string }> | undefined;
  if (actionPlans?.length) {
    html += `<div class="section"><h2>📋 Rencana Aksi</h2>${actionPlans.map(a =>
      `<div class="insight-card">
        <h3>${h(a.idea)} (${a.priority || 'medium'})${a.timeline ? ` · ${h(a.timeline)}` : ''}</h3>
        ${(a.nextSteps || []).map(s => `<p style="font-size:13px;color:#ccc;padding:2px 0">${s.startsWith('•') ? s : '• '+h(s)}</p>`).join('')}
      </div>`
    ).join('')}</div>`;
  }

  // Standard sections (SWOT)
  for (const section of sections) {
    if (section.key === 'summary') continue; // already rendered
    const items = output[section.key];
    if (!Array.isArray(items) || items.length === 0) continue;
    const cls = clsMap[section.key] || '';
    html += `<div class="section"><h2>${section.icon} ${section.label}</h2><div class="points-grid">${items.map((item: string) =>
      `<div class="point-item ${cls}">${h(item)}</div>`
    ).join('')}</div></div>`;
  }

  // Stats for enhanced
  const totalIdeas = output.totalIdeasGenerated as number | undefined;
  const techniquesUsed = output.techniquesUsed as string[] | undefined;
  if (totalIdeas || techniquesUsed?.length) {
    html += `<div class="section"><h2>📊 Statistik</h2>
      <div style="display:flex;gap:16px;flex-wrap:wrap">
        ${totalIdeas ? `<div class="meta">💡 ${totalIdeas} ide</div>` : ''}
        ${techniquesUsed?.length ? `<div class="meta">🔧 ${techniquesUsed.length} teknik</div>` : ''}
      </div></div>`;
  }

  return html;
}

export function renderDebatePage(data: DebateData, viewCount: number): string {
  const score = data.score;
  const result = data.result as Record<string, unknown> | null;
  const insights = score?.insights as Record<string, unknown> | null;
  const highlights = result?.highlights as string[] | undefined;

  const total = score?.total ?? 0;
  const grade = getGrade(total);
  const gradeColor = getGradeColor(total);

  const turnsHtml = data.turns.slice(-20).map(t => {
    const cls = t.role === 'user' ? 'user' : 'agent';
    const agentLabel = t.agentName ? `<div class="turn-agent">@${h(t.agentName)}</div>` : '';
    const meta = t.strength ? `<span class="turn-meta">${h(t.strength)}${t.clash ? ' ⚔️ clash' : ''}</span>` : '';
    return `<div class="turn ${cls}">
      <div class="turn-role">${h(t.role)}</div>
      ${agentLabel}
      <div class="turn-content">${h(t.content)}</div>
      ${meta}
    </div>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Hasil Debat - BY ONE AYO</title>
<meta name="description" content="Hasil debat: ${h(data.topic)}">
<meta property="og:title" content="Hasil Debat - BY ONE AYO">
<meta property="og:description" content="${h(data.topic)}">
<meta property="og:type" content="article">
<style>${BASE_CSS}</style>
</head>
<body>
<div class="container">
  <div class="header">
    <h1>BY ONE AYO</h1>
    <div class="subtitle">Train your thinking through AI debate</div>
    <span class="badge badge-debate">⚔️ Hasil Debat</span>
  </div>

  <div class="section">
    <h2>📌 Topik</h2>
    <div class="idea-box">${h(data.topic)}</div>
    <div class="meta">🎮 Mode: ${h(data.mode)}</div>
    <div class="meta">🤖 ${data.agents.map(a => h(a.name)).join(', ')}</div>
    <div class="meta">📅 ${formatDate(data.finishedAt || data.createdAt)}</div>
    <div class="meta">💬 ${data.turnCount} giliran</div>
  </div>

  ${score ? `
  <div class="score-grid">
    <div class="grade-card">
      <div class="grade" style="color:${gradeColor}">${grade}</div>
      <div class="xptext">Total <span style="color:${gradeColor}">${total}</span></div>
      <div class="xptext" style="margin-top:8px">✨ XP <span>+${score.xp}</span></div>
    </div>
    <div class="grade-card" style="text-align:left">
      ${renderScoreBar('Logika', score.logic, 40, '#6c5ce7')}
      ${renderScoreBar('Pertahanan', score.defense, 30, '#00b894')}
      ${renderScoreBar('Konsistensi', score.consistency, 30, '#00cec9')}
    </div>
  </div>` : ''}

  ${insights ? `
  <div class="section">
    <h2>🧠 Insight</h2>
    ${(insights.strongestArgument as string) ? `
    <div class="insight-card">
      <h3>🏆 Argumen Terkuat</h3>
      <p>"${h(String(insights.strongestArgument))}"</p>
    </div>` : ''}
    ${(insights.weakestArgument as string) ? `
    <div class="insight-card">
      <h3>⚠️ Argumen Terlemah</h3>
      <p>"${h(String(insights.weakestArgument))}"</p>
    </div>` : ''}
    ${(insights.emotionalSpike as string) ? `
    <div class="insight-card">
      <h3>💓 Puncak Emosional</h3>
      <p>${h(String(insights.emotionalSpike))}</p>
    </div>` : ''}
  </div>` : ''}

  ${highlights?.length ? `
  <div class="section">
    <h2>🎬 Sorotan</h2>
    ${highlights.map(hh => `<div class="highlight-item">${h(hh)}</div>`).join('')}
  </div>` : ''}

  <div class="section">
    <h2>🤖 Agen</h2>
    <div class="agent-row">
      ${data.agents.map(a => `<span class="agent-chip ${a.role === 'ally' ? 'ally' : 'opponent'}">${a.role === 'ally' ? '🤝' : '⚔️'} ${h(a.name)}${a.tension !== undefined ? ` 🔥${a.tension}` : ''}</span>`).join('')}
    </div>
  </div>

  ${turnsHtml ? `<div class="section"><h2>💬 Percakapan</h2><div class="meta">20 pesan terakhir</div>${turnsHtml}</div>` : ''}

  <div class="footer">
    <p>Dibuat dengan <a href="https://localhost:3000" target="_blank">BY ONE AYO</a></p>
    <p class="viewcount">👁️ ${viewCount} dilihat</p>
  </div>
</div>
</body>
</html>`;
}