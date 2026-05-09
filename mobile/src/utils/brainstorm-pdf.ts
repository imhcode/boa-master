import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export interface PdfExportParams {
  idea: string;
  output: Record<string, unknown>;
  focus?: string;
  language?: string;
  createdAt?: string;
}

function h(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPdfHtml(params: PdfExportParams): string {
  const { idea, output, focus, createdAt } = params;

  const sections: Array<{ key: string; label: string; emoji: string; color: string }> = [
    { key: 'strengths', label: 'Kekuatan', emoji: '💪', color: '#00b894' },
    { key: 'weaknesses', label: 'Kelemahan', emoji: '⚠️', color: '#e17055' },
    { key: 'opportunities', label: 'Peluang', emoji: '🚀', color: '#6c5ce7' },
    { key: 'risks', label: 'Risiko', emoji: '🔍', color: '#d63031' },
    { key: 'suggestions', label: 'Saran', emoji: '💡', color: '#fdcb6e' },
    { key: 'unansweredQuestions', label: 'Pertanyaan Terbuka', emoji: '❓', color: '#a29bfe' },
    { key: 'nextSteps', label: 'Langkah Selanjutnya', emoji: '🎯', color: '#00cec9' },
  ];

  let sectionsHtml = '';

  // Summary
  if (output.summary) {
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:#6c5ce7">📝 Ringkasan</div>
        <div class="summary-box">${h(output.summary)}</div>
      </div>`;
  }

  // Enhanced fields: topIdeas, breakthroughs, quickWins
  const topIdeas = output.topIdeas as string[] | undefined;
  if (topIdeas?.length) {
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:#6c5ce7">🏆 Ide Teratas</div>
        ${topIdeas.map((idea, i) => `<div class="item" style="border-left-color:#00b894"><span class="num">${i + 1}.</span> ${h(idea)}</div>`).join('')}
      </div>`;
  }

  const breakthroughs = output.breakthroughs as string[] | undefined;
  if (breakthroughs?.length) {
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:#6c5ce7">✨ Terobosan</div>
        ${breakthroughs.map(b => `<div class="item" style="border-left-color:#6c5ce7">✨ ${h(b)}</div>`).join('')}
      </div>`;
  }

  const quickWins = output.quickWins as string[] | undefined;
  if (quickWins?.length) {
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:#6c5ce7">⚡ Quick Wins</div>
        ${quickWins.map(q => `<div class="item" style="border-left-color:#00cec9">✅ ${h(q)}</div>`).join('')}
      </div>`;
  }

  // Thematic clusters
  const clusters = output.thematicClusters as Array<{ theme: string; ideas?: string[] }> | undefined;
  if (clusters?.length) {
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:#6c5ce7">📊 Klaster Tematik</div>
        ${clusters.map(c => `
          <div class="cluster-block">
            <div class="cluster-title">${h(c.theme)} (${(c.ideas || []).length})</div>
            ${(c.ideas || []).map(i => `<div class="item" style="border-left-color:#a29bfe">• ${h(i)}</div>`).join('')}
          </div>
        `).join('')}
      </div>`;
  }

  // Action plans
  const actionPlans = output.actionPlans as Array<{ idea: string; nextSteps?: string[]; timeline?: string; priority?: string }> | undefined;
  if (actionPlans?.length) {
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:#6c5ce7">📋 Rencana Aksi</div>
        ${actionPlans.map(a => `
          <div class="action-card">
            <div style="font-weight:600;margin-bottom:6px">${h(a.idea)} <span style="font-size:11px;color:#888">(${a.priority || 'medium'}${a.timeline ? ' · ' + h(a.timeline) : ''})</span></div>
            ${(a.nextSteps || []).map(s => `<div style="font-size:12px;color:#ccc;padding:2px 0">• ${h(s)}</div>`).join('')}
          </div>
        `).join('')}
      </div>`;
  }

  // Standard SWOT sections
  for (const section of sections) {
    const items = output[section.key];
    if (!Array.isArray(items) || items.length === 0) continue;
    sectionsHtml += `
      <div class="section">
        <div class="section-title" style="color:${section.color}">${section.emoji} ${section.label} (${items.length})</div>
        ${items.map((item: string) => `<div class="item" style="border-left-color:${section.color}">${h(item)}</div>`).join('')}
      </div>`;
  }

  // Stats
  const totalIdeas = output.totalIdeasGenerated as number | undefined;
  const techniquesUsed = output.techniquesUsed as string[] | undefined;
  if (totalIdeas || techniquesUsed?.length) {
    sectionsHtml += `<div class="section"><div style="color:#888;font-size:12px">${totalIdeas ? `💡 ${totalIdeas} ide` : ''}${techniquesUsed?.length ? ' · 🔧 ' + techniquesUsed.length + ' teknik' : ''}</div></div>`;
  }

  // Category count
  const categoryCount = sections.filter(s => {
    const items = output[s.key];
    return Array.isArray(items) && items.length > 0;
  }).length;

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
.header .idea{background:#1a1a2e;border-radius:8px;padding:14px;margin:16px 0;border-left:3px solid #6c5ce7;font-size:15px;color:#e0e0e0}
.header .meta{color:#888;font-size:12px}
.section{margin-bottom:16px}
.section-title{font-size:15px;font-weight:600;margin-bottom:8px}
.summary-box{background:#1a1a2e;border-radius:8px;padding:12px;font-size:13px;color:#ddd;border:1px solid #2a2a3e}
.item{background:#12121a;border-radius:6px;padding:8px 12px;margin-bottom:4px;font-size:12px;color:#ccc;border-left:3px solid #333}
.num{color:#6c5ce7;font-weight:600;margin-right:4px}
.cluster-block{margin-bottom:12px}
.cluster-title{font-size:13px;font-weight:600;color:#a29bfe;margin-bottom:4px}
.action-card{background:#1a1a2e;border-radius:8px;padding:12px;margin-bottom:8px;font-size:13px}
.footer{text-align:center;padding:20px;color:#444;font-size:11px;border-top:1px solid #1a1a2e;margin-top:24px}
</style>
</head>
<body>
<div class="header">
<h1>BY ONE AYO</h1>
<div style="font-size:12px;color:#888;margin-bottom:8px">Ringkasan Brainstorm</div>
<div class="idea">${h(idea)}</div>
${focus ? `<div class="meta">🎯 Fokus: ${h(focus)}</div>` : ''}
<div class="meta">${createdAt ? `📅 ${createdAt}` : ''}${categoryCount ? ` · 📂 ${categoryCount} kategori` : ''}</div>
</div>

${sectionsHtml}

<div class="footer">Dibuat dengan BY ONE AYO</div>
</body>
</html>`;
}

export async function exportBrainstormPdf(params: PdfExportParams): Promise<void> {
  const html = buildPdfHtml(params);
  const sanitizedIdea = params.idea.replace(/[^a-zA-Z0-9\s]/g, '').trim().slice(0, 30).replace(/\s+/g, '_');
  const fileName = `Ringkasan_${sanitizedIdea || 'Brainstorm'}.pdf`;

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Bagikan Ringkasan Brainstorm',
      UTI: 'com.adobe.pdf',
    });
  }
}

export async function previewBrainstormPdf(params: PdfExportParams): Promise<void> {
  const html = buildPdfHtml(params);
  await Print.printAsync({ html });
}