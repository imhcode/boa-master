// ============================================================
// BY ONE AYO — MarkdownText Component
// Lightweight markdown rendering for chat messages (web + native safe)
// No external markdown parser dependency — custom regex-based renderer
// ============================================================

import React, { useMemo } from 'react';
import { Text, View, StyleSheet, TextStyle } from 'react-native';

import Colors from '../theme/colors';

// --- Props ---

type MarkdownTextProps = {
  children: string;
  style?: TextStyle;
  isUser?: boolean;
  isStreaming?: boolean;
  agentColors?: Record<string, string>;
};

// --- Sanitization ---

const MAX_LENGTH = 5000;

function sanitize(input: string): string {
  let text = input;

  // Strip dangerous HTML tags
  text = text.replace(
    /<\/?(script|img|iframe|object|embed|link|style|form|input|svg|video|audio|source|meta|base)\b[^>]*>/gi,
    '',
  );

  // Strip markdown image syntax → alt text only
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');

  // Limit heading depth to h3
  text = text.replace(/^#{4,}\s/gm, '### ');

  // Collapse excessive newlines
  text = text.replace(/\n{3,}/g, '\n\n');

  // Truncate
  if (text.length > MAX_LENGTH) {
    text = text.slice(0, MAX_LENGTH) + '...';
  }

  return text;
}

// --- Inline markdown parser ---
// Handles: **bold**, *italic*, `code`, [link](url), @mention, ~~strikethrough~~

interface InlinePart {
  type: 'text' | 'bold' | 'italic' | 'code' | 'link' | 'mention' | 'strikethrough';
  content: string;
  href?: string;
  color?: string;
}

function parseInline(text: string, agentColors?: Record<string, string>): InlinePart[] {
  const parts: InlinePart[] = [];
  // Combined regex: bold > italic > code > link > strikethrough > mention
  const regex = /(\*\*(.+?)\*\*)|(\*(.+?)\*)|(`([^`]+?)`)|(\[([^\]]+)\]\(([^)]+)\))|(~~(.+?)~~)|(@[\w][\w\s]*\w|@\w)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    // Push preceding plain text
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }

    if (match[1]) {
      // **bold**
      parts.push({ type: 'bold', content: match[2] });
    } else if (match[3]) {
      // *italic*
      parts.push({ type: 'italic', content: match[4] });
    } else if (match[5]) {
      // `code`
      parts.push({ type: 'code', content: match[6] });
    } else if (match[7]) {
      // [link](url)
      parts.push({ type: 'link', content: match[8], href: match[9] });
    } else if (match[10]) {
      // ~~strikethrough~~
      parts.push({ type: 'strikethrough', content: match[11] });
    } else if (match[12]) {
      // @mention
      const name = match[12].slice(1);
      const color = agentColors?.[name] ?? '#60A5FA';
      parts.push({ type: 'mention', content: match[12], color });
    }

    lastIndex = match.index + match[0].length;
  }

  // Remaining text
  if (lastIndex < text.length) {
    parts.push({ type: 'text', content: text.slice(lastIndex) });
  }

  return parts;
}

function renderInline(
  parts: InlinePart[],
  baseColor: string,
  textSize: number,
  lineHeight: number,
): React.ReactNode {
  return parts.map((part, i) => {
    const key = `${part.type}-${i}`;

    switch (part.type) {
      case 'bold':
        return (
          <Text key={key} style={{ fontWeight: '700', color: baseColor }}>
            {part.content}
          </Text>
        );
      case 'italic':
        return (
          <Text key={key} style={{ fontStyle: 'italic', color: baseColor }}>
            {part.content}
          </Text>
        );
      case 'code':
        return (
          <Text
            key={key}
            style={{
              fontFamily: 'monospace',
              fontSize: textSize - 2,
              backgroundColor: _isUser ? 'rgba(255,255,255,0.15)' : '#1a1a2e',
              color: '#e0e0e0',
              paddingHorizontal: 4,
              paddingVertical: 1,
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            {` ${part.content} `}
          </Text>
        );
      case 'link':
        return (
          <Text key={key} style={{ color: '#60A5FA', textDecorationLine: 'underline' }}>
            {part.content}
          </Text>
        );
      case 'strikethrough':
        return (
          <Text key={key} style={{ textDecorationLine: 'line-through', color: baseColor }}>
            {part.content}
          </Text>
        );
      case 'mention':
        return (
          <Text key={key} style={{ color: part.color, fontWeight: '700' }}>
            {part.content}
          </Text>
        );
      default:
        return <Text key={key}>{part.content}</Text>;
    }
  });
}

// --- Block-level parser ---
// Splits text into paragraphs, code blocks, headings, lists, blockquotes, hr

interface Block {
  type: 'paragraph' | 'heading' | 'code_block' | 'list' | 'blockquote' | 'hr';
  level?: number;
  content?: string;    // for paragraph/heading
  items?: string[];    // for list (each item text)
  lang?: string;       // for code block language
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Empty line → skip (paragraph separator)
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Code block (``` ... ```)
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code_block', content: codeLines.join('\n'), lang });
      i++; // skip closing ```
      continue;
    }

    // Heading (# to ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        content: headingMatch[2],
      });
      i++;
      continue;
    }

    // Horizontal rule (--- or *** or ___)
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push({ type: 'hr', content: '' });
      i++;
      continue;
    }

    // Blockquote (> ...)
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', content: quoteLines.join('\n') });
      continue;
    }

    // Unordered list (- or * or •)
    if (/^[\s]*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[\s]*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[\s]*[-*•]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // Ordered list (1. 2. etc)
    if (/^[\s]*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[\s]*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[\s]*\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // Regular paragraph (collect consecutive non-empty lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('#') &&
      !/^(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^[\s]*[-*•]\s+/.test(lines[i]) &&
      !/^[\s]*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', content: paraLines.join(' ') });
    }
  }

  return blocks;
}

// --- Component ---

// Note: `isUser` is captured in closure for the code inline style helper
let _isUser = false;

const BLOCKquoteBg = 'rgba(99, 110, 114, 0.08)';
const BLOCKquoteBorder = '#636e72';

export default function MarkdownText({
  children,
  style,
  isUser = false,
  isStreaming = false,
  agentColors,
}: MarkdownTextProps) {
  const sanitized = useMemo(() => sanitize(children ?? ''), [children]);
  const blocks = useMemo(() => parseBlocks(sanitized), [sanitized]);

  _isUser = isUser; // update for closure
  const baseColor = isUser ? Colors.text.inverse : Colors.text.primary;
  const mutedColor = isUser ? 'rgba(255,255,255,0.6)' : Colors.text.muted;
  const textSize = 15;
  const lineHeight = 22;

  return (
    <View style={{ overflow: 'hidden' }}>
      {blocks.map((block, blockIdx) => {
        switch (block.type) {
          case 'heading': {
            const lvl = block.level ?? 1;
            const fontSize = lvl === 1 ? 17 : lvl === 2 ? 16 : 15;
            const fontWeight = lvl <= 2 ? '700' : '600';
            const parts = parseInline(block.content ?? '', agentColors);
            return (
              <Text
                key={blockIdx}
                style={{
                  fontSize,
                  fontWeight: fontWeight as TextStyle['fontWeight'],
                  color: baseColor,
                  marginTop: 4,
                  marginBottom: 2,
                }}
              >
                {renderInline(parts, baseColor, textSize, lineHeight)}
              </Text>
            );
          }

          case 'code_block': {
            return (
              <View
                key={blockIdx}
                style={{
                  backgroundColor: '#1a1a2e',
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  marginVertical: 4,
                  overflow: 'hidden',
                }}
              >
                {block.lang ? (
                  <Text
                    style={{
                      fontSize: 10,
                      color: '#636e72',
                      fontFamily: 'monospace',
                      marginBottom: 2,
                    }}
                  >
                    {block.lang}
                  </Text>
                ) : null}
                <Text
                  style={{
                    fontFamily: 'monospace',
                    fontSize: 12,
                    color: '#e0e0e0',
                    lineHeight: 18,
                  }}
                >
                  {block.content}
                </Text>
              </View>
            );
          }

          case 'list': {
            return (
              <View key={blockIdx} style={{ marginVertical: 4 }}>
                {block.items?.map((item, itemIdx) => {
                  const parts = parseInline(item, agentColors);
                  return (
                    <View key={itemIdx} style={{ flexDirection: 'row', marginBottom: 2 }}>
                      <Text style={{ color: mutedColor, marginRight: 8, lineHeight }}>
                        •
                      </Text>
                      <Text style={{ color: baseColor, fontSize: textSize, lineHeight, flex: 1 }}>
                        {renderInline(parts, baseColor, textSize, lineHeight)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            );
          }

          case 'blockquote': {
            const parts = parseInline(block.content ?? '', agentColors);
            return (
              <View
                key={blockIdx}
                style={{
                  borderLeftWidth: 3,
                  borderLeftColor: isUser ? 'rgba(255,255,255,0.3)' : BLOCKquoteBorder,
                  paddingLeft: 12,
                  paddingVertical: 4,
                  marginVertical: 4,
                  backgroundColor: isUser ? 'rgba(255,255,255,0.05)' : BLOCKquoteBg,
                  borderRadius: 4,
                }}
              >
                {renderInline(
                  parts.map((p) => ({ ...p, color: p.color ?? mutedColor })),
                  mutedColor,
                  textSize,
                  lineHeight,
                )}
              </View>
            );
          }

          case 'hr': {
            return (
              <View
                key={blockIdx}
                style={{
                  height: 1,
                  backgroundColor: isUser ? 'rgba(255,255,255,0.2)' : Colors.border,
                  marginVertical: 8,
                }}
              />
            );
          }

          case 'paragraph':
          default: {
            const parts = parseInline(block.content ?? '', agentColors);
            return (
              <Text
                key={blockIdx}
                style={[
                  { fontSize: textSize, lineHeight, color: baseColor },
                  style,
                ]}
              >
                {renderInline(parts, baseColor, textSize, lineHeight)}
              </Text>
            );
          }
        }
      })}
      {isStreaming && (
        <Text
          style={{
            fontSize: 15,
            color: isUser ? Colors.text.inverse : Colors.text.muted,
            fontWeight: '700',
          }}
        >
          ▊
        </Text>
      )}
    </View>
  );
}
