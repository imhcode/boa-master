// ============================================================
// BY ONE AYO — Export PDF Button
// Standalone button component for exporting brainstorm ringkasan to PDF
// ============================================================

import React, { useState } from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { exportBrainstormPdf } from '../utils/brainstorm-pdf';
import type { BrainstormOutput } from '../types';

interface ExportPdfButtonProps {
  idea: string;
  output: BrainstormOutput;
  focus?: string;
  language?: string;
  createdAt?: string;
  /** Custom label text (default: "Export PDF") */
  label?: string;
  /** Button style override */
  style?: object;
  /** Compact mode — icon only */
  compact?: boolean;
}

export default function ExportPdfButton({
  idea,
  output,
  focus,
  language,
  createdAt,
  label = 'Export PDF',
  style,
  compact = false,
}: ExportPdfButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    if (loading) return;

    // Validate output has content
    if (!output.summary && SECTIONS_WITH_CONTENT(output).length === 0) {
      Alert.alert('Tidak bisa export', 'Ringkuman masih kosong.');
      return;
    }

    setLoading(true);
    try {
      const success = await exportBrainstormPdf({
        idea,
        output,
        focus,
        language,
        createdAt,
      });

      if (!success) {
        Alert.alert('Export gagal', 'Terjadi kesalahan saat membuat PDF.');
      }
    } catch {
      Alert.alert('Export gagal', 'Terjadi kesalahan saat membuat PDF.');
    } finally {
      setLoading(false);
    }
  };

  if (compact) {
    return (
      <TouchableOpacity
        style={[styles.compactButton, style]}
        onPress={handleExport}
        disabled={loading}
        activeOpacity={0.7}
      >
        {loading ? (
          <ActivityIndicator size="small" color="#6c5ce7" />
        ) : (
          <Ionicons name="document-outline" size={20} color="#6c5ce7" />
        )}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.button, style]}
      onPress={handleExport}
      disabled={loading}
      activeOpacity={0.7}
    >
      {loading ? (
        <View style={styles.content}>
          <ActivityIndicator size="small" color="#f0f0f5" />
          <Text style={styles.text}>Membuat PDF...</Text>
        </View>
      ) : (
        <View style={styles.content}>
          <Ionicons name="document-outline" size={18} color="#f0f0f5" />
          <Text style={styles.text}>{label}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

// ── Helpers ──

function SECTIONS_WITH_CONTENT(output: BrainstormOutput) {
  return [
    output.strengths,
    output.weaknesses,
    output.opportunities,
    output.risks,
    output.suggestions,
    output.unansweredQuestions,
    output.nextSteps,
  ].filter(arr => Array.isArray(arr) && arr.length > 0);
}

// ── Styles ──

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#6c5ce7',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#6c5ce7',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  text: {
    color: '#f0f0f5',
    fontSize: 15,
    fontWeight: '700',
  },
  compactButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1e1e3a',
    borderWidth: 1,
    borderColor: '#2a2a4a',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
