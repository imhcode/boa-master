// ============================================================
// BY ONE AYO — MarkdownText Component
// Shared markdown rendering for chat messages with LLM sanitization
// ============================================================

import React, { useMemo } from 'react';
import { Text, TextStyle, ViewStyle, View } from 'react-native';
import Markdown, { ASTNode } from 'react-native-markdown-display';

import Colors from '../theme/colors';
import Spacing from '../theme/spacing';
import Typography from '../theme/typography';

// --- Props ---

type MarkdownTextProps = {
  children: string;
  style?: TextStyle;
  isUser?: boolean;
  isStreaming?: boolean;
  agentColors?: Record<string, string>;
};

// --- Sanitization helpers ---

const MAX_RENDER_LENGTH = 5000;
const MAX_BLOCKQUOTE_DEPTH = 3;

/** Strip dangerous HTML tags */
function stripHtmlTags(text: string): string {
  return text.replace(
    /<\/?(script|img|iframe|object|embed|link|style|form|input|svg|video|audio|source|meta|base)\b[^>]*>/gi,
    '',
  );
}

/** Limit nested blockquotes to max depth */
function limitBlockquotes(text: string, maxDepth: number): string {
  let current = text;
  for (let depth = maxDepth + 1; depth <= 10; depth++) {
    const regex = new RegExp(`^(>{${depth},})\\s`, 'gm');
    current = current.replace(regex, `${'>'.repeat(maxDepth)} `);
  }
  return current;
}

/** Turn bare URLs (not already in markdown link syntax) into [link](url) */
function convertBareUrls(text: string): string {
  // Match URLs that are NOT preceded by ]( or preceded by [
  return text.replace(
    /(?<!(?:\]\(|\]))(?:^|(?<=\s))(https?:\/\/[^\s<>)\]]+)/gm,
    (match) => {
      // If already in markdown link format, skip
      if (text.includes(`](${match})`)) return match;
      return `[${match}](${match})`;
    },
  );
}

/** Limit heading depth to h3 */
function limitHeadingDepth(text: string): string {
  return text.replace(/^#{4,}\s/gm, '### ');
}

/** Remove excessive newlines (3+ consecutive → 2) */
function collapseNewlines(text: string): string {
  return text.replace(/\n{3,}/g, '\n\n');
}

/** Strip markdown image syntax, keep alt text only */
function stripImageSyntax(text: string): string {
  return text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
}

/** Sanitize LLM output for safe rendering */
function sanitize(input: string): string {
  let text = stripHtmlTags(input);
  text = limitBlockquotes(text, MAX_BLOCKQUOTE_DEPTH);
  text = limitHeadingDepth(text);
  text = stripImageSyntax(text);
  text = convertBareUrls(text);
  text = collapseNewlines(text);

  // Truncate if too long
  if (text.length > MAX_RENDER_LENGTH) {
    text = text.slice(0, MAX_RENDER_LENGTH) + '...';
  }

  return text;
}

// --- Custom render rules to handle @mentions with colors ---

function createRenderRules(agentColors?: Record<string, string>) {
  return {
    // Override text to highlight @mentions
    text: (
      node: ASTNode,
      children: React.ReactNode[],
      _parentNodes: unknown[],
      _styles: unknown,
    ) => {
      // Parse @mentions
      if (agentColors && node.content.includes('@')) {
        const parts = node.content.split(/(@\w[\w\s]*\w|@\w)/g);
        return (
          <Text key={node.key}>
            {parts.map((part: string, i: number) => {
              if (part.startsWith('@')) {
                const agentName = part.slice(1);
                const mentionColor = agentColors[agentName] ?? '#60A5FA';
                return (
                  <Text key={`${node.key}-${i}`} style={{ color: mentionColor, fontWeight: '700' }}>
                    {part}
                  </Text>
                );
              }
              return <Text key={`${node.key}-${i}`}>{part}</Text>;
            })}
          </Text>
        );
      }
      return <Text key={node.key}>{children}</Text>;
    },
    // Override image to just show alt text (no image rendering)
    image: (
      node: ASTNode,
      _children: React.ReactNode[],
      _parentNodes: unknown[],
      _styles: unknown,
    ) => {
      const alt = node.content || node.attributes.alt || '';
      return <Text key={node.key}>{alt}</Text>;
    },
  };
}

// --- Base styles ---

const baseMarkdownStyles = {
  // Core text
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.text.primary,
  } as TextStyle,
  paragraph: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.text.primary,
    marginTop: 0,
    marginBottom: 8,
  } as TextStyle,
  // Strong / bold
  strong: {
    fontWeight: '700',
  } as TextStyle,
  // Emphasis / italic
  em: {
    fontStyle: 'italic',
  } as TextStyle,
  // Inline code
  code_inline: {
    backgroundColor: '#1a1a2e',
    color: '#e0e0e0',
    fontFamily: 'monospace',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    fontSize: 13,
  } as TextStyle,
  // Code block (fenced)
  fence: {
    backgroundColor: '#1a1a2e',
    color: '#e0e0e0',
    fontFamily: 'monospace',
    padding: 12,
    borderRadius: 8,
    marginVertical: 8,
    fontSize: 13,
  } as ViewStyle & TextStyle,
  code_block: {
    backgroundColor: '#1a1a2e',
    color: '#e0e0e0',
    fontFamily: 'monospace',
    padding: 12,
    borderRadius: 8,
    marginVertical: 8,
    fontSize: 13,
  } as ViewStyle & TextStyle,
  // Headings
  heading1: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text.primary,
    marginTop: 12,
    marginBottom: 8,
  } as TextStyle,
  heading2: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.text.primary,
    marginTop: 10,
    marginBottom: 6,
  } as TextStyle,
  heading3: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text.primary,
    marginTop: 8,
    marginBottom: 4,
  } as TextStyle,
  // Links
  link: {
    color: '#60A5FA',
    textDecorationLine: 'underline' as TextStyle['textDecorationLine'],
  } as TextStyle,
  // Bullet list
  bullet_list: {
    marginVertical: 4,
  } as ViewStyle,
  ordered_list: {
    marginVertical: 4,
  } as ViewStyle,
  list_item: {
    marginVertical: 2,
  } as ViewStyle,
  bullet_list_icon: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.text.primary,
    marginRight: 8,
  } as TextStyle,
  ordered_list_icon: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.text.primary,
    marginRight: 8,
  } as TextStyle,
  bullet_group: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  } as ViewStyle,
  // Blockquote
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: '#636e72',
    paddingLeft: 12,
    color: Colors.text.muted,
    marginVertical: 4,
    backgroundColor: 'transparent',
  } as ViewStyle & TextStyle,
  // Horizontal rule
  hr: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 8,
  } as ViewStyle,
};

// User variant: lighter colors for dark bubble backgrounds
const userMarkdownStyles = {
  ...baseMarkdownStyles,
  body: {
    ...baseMarkdownStyles.body,
    color: Colors.text.inverse,
  },
  paragraph: {
    ...baseMarkdownStyles.paragraph,
    color: Colors.text.inverse,
  },
  heading1: {
    ...baseMarkdownStyles.heading1,
    color: Colors.text.inverse,
  },
  heading2: {
    ...baseMarkdownStyles.heading2,
    color: Colors.text.inverse,
  },
  heading3: {
    ...baseMarkdownStyles.heading3,
    color: Colors.text.inverse,
  },
  bullet_list_icon: {
    ...baseMarkdownStyles.bullet_list_icon,
    color: Colors.text.inverse,
  },
  ordered_list_icon: {
    ...baseMarkdownStyles.ordered_list_icon,
    color: Colors.text.inverse,
  },
  blockquote: {
    ...baseMarkdownStyles.blockquote,
    borderLeftColor: 'rgba(255,255,255,0.3)',
    color: 'rgba(255,255,255,0.7)',
  },
  hr: {
    ...baseMarkdownStyles.hr,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
};

// --- Component ---

export default function MarkdownText({
  children,
  style,
  isUser = false,
  isStreaming = false,
  agentColors,
}: MarkdownTextProps) {
  const sanitized = useMemo(() => sanitize(children ?? ''), [children]);
  const rules = useMemo(() => createRenderRules(agentColors), [agentColors]);
  const styles = isUser ? userMarkdownStyles : baseMarkdownStyles;

  return (
    <View>
      <Markdown style={styles} rules={rules} mergeStyle>
        {sanitized}
      </Markdown>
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
