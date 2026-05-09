// ============================================================
// BY ONE AYO — Brainstorm PDF Export
// Generates a formatted PDF from BrainstormOutput using expo-print
// ============================================================

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { BrainstormOutput } from '../types';

// ── Types ──

export interface PdfExportParams {
  idea: string;
  output: BrainstormOutput;
  focus?: string;
  language?: string;
  createdAt?: string;
}

// ── Section Config (display name + emoji + color) ──

interface SectionConfig {
  key: keyof BrainstormOutput;
  label: string;
  emoji: string;
  color: string;
  priority: number;
}

const SECTIONS: SectionConfig[] = [
  { key: 'strengths', label: 'Kekuatan', emoji: '💪', color: '#00b894', priority: 1 },
  { key: 'weaknesses', label: 'Kelemahan', emoji: '⚠️', color: '#e17055', priority: 2 },
  { key: 'opportunities', label: 'Peluang', emoji: '🚀', color: '#6c5ce7', priority: 3 },
  { key: 'risks', label: 'Risiko', emoji: '🔍', color: '#d63031', priority: 4 },
  { key: 'suggestions', label: 'Saran', emoji: '💡', color: '#fdcb6e', priority: 5 },
  { key: 'unansweredQuestions', label: 'Pertanyaan Terbuka', emoji: '❓', color: '#a29bfe', priority: 6 },
  { key: 'nextSteps', label: 'Langkah Selanjutnya', emoji: '🎯', color: '#00cec9', priority: 7 },
];

// ── HTML Template ──

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPdfHtml(params: PdfExportParams): string {
  const { idea, output, focus, createdAt } = params;
  const date = createdAt
    ? new Date(createdAt).toLocaleDateString('id-ID', {
        year: 'numeric', month: 'long', day: 'numeric',
      })
    : new Date().toLocaleDateString('id-ID', {
        year: 'numeric', month: 'long', day: 'numeric',
      });

  // Only render sections that have content
  const sectionsWithContent = SECTIONS
    .filter(s => Array.isArray(output[s.key]) && (output[s.key] as string[]).length > 0)
    .sort((a, b) => a.priority - b.priority);

  const sectionHtml = sectionsWithContent.map(section => {
    const items = output[section.key] as string[];
    const listItems = items
      .map(item => `<li style="margin-bottom: 8px; line-height: 1.5; color: #e0e0e8;">${escapeHtml(item)}</li>`)
      .join('');

    return `
      <div style="margin-bottom: 20px;">
        <div style="display: flex; align-items: center; margin-bottom: 10px; border-bottom: 2px solid ${section.color}30; padding-bottom: 6px;">
          <span style="font-size: 18px; margin-right: 8px;">${section.emoji}</span>
          <h3 style="margin: 0; font-size: 16px; font-weight: 700; color: ${section.color};">${section.label}</h3>
          <span style="margin-left: auto; font-size: 12px; color: #606078;">${items.length} item</span>
        </div>
        <ul style="margin: 0; padding-left: 20px; list-style-type: disc;">
          ${listItems}
        </ul>
      </div>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>
        @page { margin: 40px 30px; size: A4; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: #0a0a0f;
          color: #f0f0f5;
          padding: 0;
          line-height: 1.6;
        }

        /* Header */
        .header {
          text-align: center;
          padding: 24px 0 20px;
          border-bottom: 2px solid #6c5ce740;
          margin-bottom: 24px;
        }
        .header .brand {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 3px;
          color: #6c5ce7;
          margin-bottom: 8px;
        }
        .header .title {
          font-size: 24px;
          font-weight: 800;
          color: #f0f0f5;
          margin-bottom: 12px;
          line-height: 1.3;
        }
        .header .idea {
          font-size: 16px;
          color: #00cec9;
          font-weight: 600;
          padding: 10px 16px;
          background: #00cec912;
          border-radius: 8px;
          border-left: 3px solid #00cec9;
          text-align: left;
          margin-bottom: 12px;
        }
        .header .meta {
          font-size: 12px;
          color: #606078;
          display: flex;
          justify-content: center;
          gap: 16px;
        }
        .header .meta span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        /* Summary */
        .summary-block {
          background: #12121a;
          border-radius: 10px;
          padding: 16px 20px;
          margin-bottom: 24px;
          border: 1px solid #2a2a4a;
        }
        .summary-block .label {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 2px;
          color: #6c5ce7;
          margin-bottom: 8px;
          font-weight: 600;
        }
        .summary-block p {
          font-size: 14px;
          color: #d0d0dc;
          line-height: 1.7;
        }

        /* Stats bar */
        .stats {
          display: flex;
          gap: 10px;
          margin-bottom: 24px;
          flex-wrap: wrap;
        }
        .stat-pill {
          font-size: 11px;
          padding: 5px 12px;
          border-radius: 20px;
          font-weight: 600;
        }

        /* Footer */
        .footer {
          margin-top: 32px;
          padding-top: 16px;
          border-top: 1px solid #2a2a4a;
          text-align: center;
          font-size: 11px;
          color: #606078;
        }
        .footer .app {
          color: #6c5ce7;
          font-weight: 700;
        }
      </style>
    </head>
    <body>
      <!-- Header -->
      <div class="header">
        <div class="brand">By One Ayo</div>
        <div class="title">Ringkasan Brainstorm</div>
        <div class="idea">${escapeHtml(idea)}</div>
        ${focus ? `<div style="font-size:13px; color:#a0a0b8; margin-bottom:12px;">Focus: ${escapeHtml(focus)}</div>` : ''}
        <div class="meta">
          <span>📅 ${date}</span>
          <span>📊 ${sectionsWithContent.length} kategori</span>
          <span>💡 ${sectionsWithContent.reduce((sum, s) => sum + (output[s.key] as string[]).length, 0)} poin</span>
        </div>
      </div>

      <!-- Summary -->
      ${output.summary ? `
        <div class="summary-block">
          <div class="label">📋 Ringkasan</div>
          <p>${escapeHtml(output.summary)}</p>
        </div>
      ` : ''}

      <!-- Sections -->
      ${sectionHtml}

      <!-- Footer -->
      <div class="footer">
        Dibuat dengan <span class="app">By One Ayo</span> — Train your thinking through AI brainstorm
      </div>
    </body>
    </html>
  `;
}

// ── Public API ──

/**
 * Generate PDF from brainstorm output and open share/save dialog.
 * Returns true on success, false on error.
 */
export async function exportBrainstormPdf(params: PdfExportParams): Promise<boolean> {
  try {
    const html = buildPdfHtml(params);

    const { uri } = await Print.printToFileAsync({
      html,
    });

    // Clean filename: take first 30 chars of idea, strip special chars
    const safeName = params.idea
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .trim()
      .slice(0, 30)
      .replace(/\s+/g, '_') || 'brainstorm';

    // Rename file with proper name
    // expo-print gives a temp path; we share it directly
    const filename = `Ringkasan_${safeName}.pdf`;

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Export Ringkasan: ${params.idea.slice(0, 40)}`,
        UTI: 'com.adobe.pdf',
      });
    }

    return true;
  } catch (error) {
    console.error('[PDF Export] Failed:', error);
    return false;
  }
}

/**
 * Preview brainstorm PDF in the device's print/viewer.
 */
export async function previewBrainstormPdf(params: PdfExportParams): Promise<void> {
  const html = buildPdfHtml(params);
  await Print.printAsync({
    html,
  });
}
