import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export interface DebatePdfParams {
  topic: string;
  mode: string;
  agents: Array<{ name: string; role: string; tension?: number; alignment?: number }>;
  turnCount: number;
  score?: {
    logic: number;
    defense: number;
    consistency: number;
    total: number;
    xp: number;
    insights?: Record<string, unknown>;
    badges?: unknown;
  } | null;
  highlights?: string[];
  finishedAt?: string;
}

function h(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getGrade(total: number): string {
  if (total >= 90) return 'S';
  if (total >= 80) return 'A';
  if (total >= 70) return 'B';
  if (total >= 60) return 'C';
  if (total >= 50) return 'D';
  return 'F';
}

function getGradeColor(total: number): string {
  if (total >= 90) return '#ffd700';
  if (total >= 80) return '#00e676';
  if (total >= 70) return '#64b5f6';
  if (total >= 60) return '#ffb74d';
  if (total >= 50) return '#e57373';
  return '#ef5350';
}

function scoreBar(label: string, value: number, max: number, color: string): string {
  const pct = Math.min(100, (value / max) * 100);
  return `
    <div class="score-row">
      <div class="score-label">${h(label)} <span class="score-val">${value}/${max}</span></div>
      <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
    </div>`;
}

function buildPdfHtml(params: DebatePdfParams): string {
  const { topic, mode, agents, turnCount, score, highlights, finishedAt } = params;
  const total = score?.total ?? 0;
  const grade = getGrade(total);
  const gradeColor = getGradeColor(total);

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#0a0a0f;color:#f0f0f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.5;padding:20px}
@page{size:A4;margin:20mm 15mm}
.header{text-align:center;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid #1a1a2e}
.header h1{font-size:24px;color:#6c5ce7}
.header .topic{background:#1a1a2e;border-radius:8px;padding:14px;margin:16px 0;border-left:3px solid #e17055;font-size:15px;color:#e0e0e0}
.header .meta{color:#888;font-size:12px}
.section{margin-bottom:16px}
.section-title{font-size:15px;font-weight:600;margin-bottom:8px;color:#6c5ce7}
.score-grid{display:flex;gap:16px;margin:16px 0}
.grade-card{text-align:center;background:#1a1a2e;border-radius:12px;padding:20px;flex:1}
.grade-card .grade{font-size:40px;font-weight:800}
.grade-card .sub{font-size:13px;color:#888;margin-top:4px}
.grade-card .xp{color:#fdcb6e;font-weight:700}
.scores-card{background:#1a1a2e;border-radius:12px;padding:16px;flex:2}
.score-row{margin-bottom:10px}
.score-label{font-size:12px;color:#aaa;margin-bottom:3px}
.score-val{float:right;color:#888}
.bar-bg{height:6px;background:#2a2a3e;border-radius:3px;overflow:hidden}
.bar-fill{height:100%;border-radius:3px}
.insight-card{background:#1a1a2e;border-radius:8px;padding:12px;margin-bottom:8px}
.insight-card .label{font-size:12px;color:#888;margin-bottom:2px}
.insight-card .text{font-size:13px;color:#ddd}
.highlight-item{background:#12121a;border-radius:6px;padding:8px 12px;margin-bottom:4px;font-size:12px;color:#ccc;border-left:3px solid #fdcb6e}
.agent-chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
.agent-chip{padding:4px 10px;border-radius:12px;font-size:11px;background:#1a1a2e;color:#ccc;border:1px solid #2a2a3e}
.agent-chip.ally{border-color:#00b894;color:#00b894}
.agent-chip.opponent{border-color:#e17055;color:#e17055}
.footer{text-align:center;padding:20px;color:#444;font-size:11px;border-top:1px solid #1a1a2e;margin-top:24px}
</style>
</head>
<body>
<div class="header">
<h1>BY ONE AYO</h1>
<div style="font-size:12px;color:#888;margin-bottom:8px">Hasil Debat</div>
<div class="topic">${h(topic)}</div>
<div class="meta">🎮 Mode: ${h(mode)} · 💬 ${turnCount} giliran${finishedAt ? ' · 📅 ' + finishedAt : ''}</div>
</div>

${score ? `
<div class="section">
<div class="section-title">📊 Skor</div>
<div class="score-grid">
<div class="grade-card">
<div class="grade" style="color:${gradeColor}">${grade}</div>
<div class="sub">Total <span style="color:${gradeColor}">${total}</span></div>
<div class="sub" style="margin-top:6px">✨ XP <span class="xp">+${score.xp}</span></div>
</div>
<div class="scores-card">
${scoreBar('Logika', score.logic, 40, '#6c5ce7')}
${scoreBar('Pertahanan', score.defense, 30, '#00b894')}
${scoreBar('Konsistensi', score.consistency, 30, '#00cec9')}
</div>
</div>
</div>` : ''}

${score?.insights ? `
<div class="section">
<div class="section-title">🧠 Insight</div>
${h(score.insights.strongestArgument) ? `<div class="insight-card"><div class="label">🏆 Argumen Terkuat</div><div class="text">"${h(score.insights.strongestArgument)}"</div></div>` : ''}
${h(score.insights.weakestArgument) ? `<div class="insight-card"><div class="label">⚠️ Argumen Terlemah</div><div class="text">"${h(score.insights.weakestArgument)}"</div></div>` : ''}
${h(score.insights.emotionalSpike) ? `<div class="insight-card"><div class="label">💓 Puncak Emosional</div><div class="text">${h(score.insights.emotionalSpike)}</div></div>` : ''}
</div>` : ''}

${highlights?.length ? `
<div class="section">
<div class="section-title">🎬 Sorotan</div>
${highlights.map(hh => `<div class="highlight-item">${h(hh)}</div>`).join('')}
</div>` : ''}

<div class="section">
<div class="section-title">🤖 Agen</div>
<div class="agent-chips">
${agents.map(a => `<span class="agent-chip ${a.role === 'ally' ? 'ally' : 'opponent'}">${a.role === 'ally' ? '🤝' : '⚔️'} ${h(a.name)}${a.tension !== undefined ? ' 🔥' + a.tension : ''}</span>`).join('')}
</div>
</div>

<div class="footer">Dibuat dengan BY ONE AYO</div>
</body>
</html>`;
}

export async function exportDebatePdf(params: DebatePdfParams): Promise<void> {
  const html = buildPdfHtml(params);
  const sanitizedTopic = params.topic.replace(/[^a-zA-Z0-9\s]/g, '').trim().slice(0, 30).replace(/\s+/g, '_');
  const fileName = `Hasil_Debat_${sanitizedTopic || 'Debat'}.pdf`;

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Bagikan Hasil Debat',
      UTI: 'com.adobe.pdf',
    });
  }
}

export async function previewDebatePdf(params: DebatePdfParams): Promise<void> {
  const html = buildPdfHtml(params);
  await Print.printAsync({ html });
}