import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { ChunkedUploader } from '../services/ChunkedUploader';
import type { UploadProgress } from '../services/ChunkedUploader';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

interface Props {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ params: { projectId: string; sessionId: string; videoUri: string } }>;
}

export function UploadScreen({ navigation, route }: Props) {
  const { projectId, sessionId, videoUri } = route.params;
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const statusLabels: Record<string, string> = {
    preparing: 'Preparing upload...',
    uploading: 'Uploading...',
    finalizing: 'Assembling clip...',
    complete: 'Upload complete!',
    failed: 'Upload failed',
  };

  const statusColors: Record<string, string> = {
    preparing: '#f39c12',
    uploading: '#6c5ce7',
    finalizing: '#00b894',
    complete: '#00b894',
    failed: '#e74c3c',
  };

  const handleUpload = async () => {
    setIsUploading(true);

    const uploader = new ChunkedUploader((p) => {
      setProgress(p);
    });

    try {
      const filename = `recording_${Date.now()}.mp4`;
      await uploader.uploadFile(videoUri, projectId, sessionId, filename, {
        codec: 'h264',
        resolution_width: 1920,
        resolution_height: 1080,
        fps: 30,
      });
    } catch (error) {
      setProgress((prev) => prev ? { ...prev, status: 'failed', error: error instanceof Error ? error.message : 'Upload failed' } : null);
      Alert.alert('Upload Failed', error instanceof Error ? error.message : 'An error occurred');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} disabled={isUploading && progress?.status === 'uploading'}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.title}>Upload Clip</Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Video Preview */}
      <View style={styles.previewContainer}>
        <Video
          source={{ uri: videoUri }}
          style={styles.videoPreview}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
          isLooping={false}
        />
      </View>

      {/* Progress */}
      {progress && (
        <View style={styles.progressContainer}>
          <View style={styles.progressHeader}>
            <View style={[styles.statusDot, { backgroundColor: statusColors[progress.status] || '#888' }]} />
            <Text style={styles.statusText}>{statusLabels[progress.status] || progress.status}</Text>
          </View>

          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${progress.percentage}%`, backgroundColor: statusColors[progress.status] || '#6c5ce7' }]} />
          </View>

          <Text style={styles.progressDetail}>
            {progress.uploadedChunks} / {progress.totalChunks} chunks • {progress.percentage}%
          </Text>

          {progress.error && (
            <Text style={styles.errorText}>{progress.error}</Text>
          )}
        </View>
      )}

      {/* Actions */}
      <View style={styles.actions}>
        {!progress || progress.status === 'failed' ? (
          <TouchableOpacity
            style={[styles.uploadButton, isUploading && styles.buttonDisabled]}
            onPress={handleUpload}
            disabled={isUploading}
          >
            <Ionicons name="cloud-upload" size={22} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.uploadButtonText}>Upload to Project</Text>
          </TouchableOpacity>
        ) : progress.status === 'complete' ? (
          <TouchableOpacity
            style={styles.doneButton}
            onPress={() => navigation.navigate('ProjectDetail', { projectId })}
          >
            <Ionicons name="checkmark-circle" size={22} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.uploadButtonText}>Done</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a1a' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 60, paddingHorizontal: 20, paddingBottom: 16 },
  title: { fontSize: 20, fontWeight: '700', color: '#fff' },
  previewContainer: { marginHorizontal: 20, borderRadius: 16, overflow: 'hidden', backgroundColor: '#111', aspectRatio: 16 / 9 },
  videoPreview: { width: '100%', height: '100%' },
  progressContainer: { margin: 20, backgroundColor: '#1a1a2e', borderRadius: 14, padding: 20, borderWidth: 1, borderColor: '#2a2a4e' },
  progressHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  statusText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  progressBarTrack: { height: 6, backgroundColor: '#2a2a4e', borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 3 },
  progressDetail: { fontSize: 13, color: '#888', marginTop: 10, fontVariant: ['tabular-nums'] },
  errorText: { fontSize: 13, color: '#e74c3c', marginTop: 8 },
  actions: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 20, paddingBottom: 40 },
  uploadButton: { backgroundColor: '#6c5ce7', borderRadius: 14, padding: 18, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  doneButton: { backgroundColor: '#00b894', borderRadius: 14, padding: 18, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  buttonDisabled: { opacity: 0.6 },
  uploadButtonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
