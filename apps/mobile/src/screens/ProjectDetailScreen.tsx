import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useProjectStore } from '../store/projectStore';
import { useAuthStore } from '../store/authStore';
import type { Session } from '@ashare/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

interface Props {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ params: { projectId: string } }>;
}

export function ProjectDetailScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const { currentProject, sessions, isLoading, fetchProject, fetchSessions, createSession } = useProjectStore();
  const { logout } = useAuthStore();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchProject(projectId);
    fetchSessions(projectId);
  }, [projectId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchProject(projectId);
    await fetchSessions(projectId);
    setRefreshing(false);
  };

  const handleNewRecording = async () => {
    try {
      const session = await createSession(projectId, `Session ${new Date().toLocaleString()}`);
      navigation.navigate('Camera', { projectId, sessionId: session.id });
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Failed to create session');
    }
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      recording: '#f39c12',
      uploading: '#6c5ce7',
      complete: '#00b894',
      processing: '#0984e3',
    };
    return (
      <View style={[styles.badge, { backgroundColor: (colors[status] || '#888') + '20' }]}>
        <Text style={[styles.badgeText, { color: colors[status] || '#888' }]}>{status}</Text>
      </View>
    );
  };

  const renderSession = ({ item }: { item: Session }) => (
    <View style={styles.sessionCard}>
      <View style={styles.sessionHeader}>
        <Ionicons name="film-outline" size={20} color="#6c5ce7" />
        <Text style={styles.sessionTitle} numberOfLines={1}>{item.title}</Text>
        {statusBadge(item.status)}
      </View>
      <View style={styles.sessionMeta}>
        <Text style={styles.sessionMetaText}>
          {new Date(item.created_at).toLocaleDateString()} • {item.uploaded_chunks}/{item.total_chunks} chunks
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{currentProject?.name || 'Project'}</Text>
        <TouchableOpacity onPress={logout}>
          <Ionicons name="log-out-outline" size={24} color="#888" />
        </TouchableOpacity>
      </View>

      {currentProject?.description && (
        <Text style={styles.description}>{currentProject.description}</Text>
      )}

      {/* Quick action: Record */}
      <TouchableOpacity style={styles.recordBanner} onPress={handleNewRecording}>
        <View style={styles.recordBannerLeft}>
          <Ionicons name="videocam" size={24} color="#fff" />
          <View style={{ marginLeft: 14 }}>
            <Text style={styles.recordBannerTitle}>Start Recording</Text>
            <Text style={styles.recordBannerSub}>Record a new video clip</Text>
          </View>
        </View>
        <Ionicons name="arrow-forward-circle" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Sessions */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recording Sessions</Text>
        <Text style={styles.sectionCount}>{sessions.length}</Text>
      </View>

      {isLoading && sessions.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6c5ce7" />
        </View>
      ) : sessions.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="film-outline" size={48} color="#333" />
          <Text style={styles.emptyText}>No sessions yet</Text>
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(item) => item.id}
          renderItem={renderSession}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6c5ce7" />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a1a' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 60, paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#fff', flex: 1, textAlign: 'center', marginHorizontal: 16 },
  description: { fontSize: 14, color: '#888', paddingHorizontal: 20, marginBottom: 16 },
  recordBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 20, backgroundColor: '#6c5ce7', borderRadius: 16, padding: 20, marginBottom: 24 },
  recordBannerLeft: { flexDirection: 'row', alignItems: 'center' },
  recordBannerTitle: { fontSize: 17, fontWeight: '700', color: '#fff' },
  recordBannerSub: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  sectionCount: { fontSize: 14, color: '#6c5ce7', fontWeight: '600' },
  list: { paddingHorizontal: 20 },
  sessionCard: { backgroundColor: '#1a1a2e', borderRadius: 14, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: '#2a2a4e' },
  sessionHeader: { flexDirection: 'row', alignItems: 'center' },
  sessionTitle: { fontSize: 15, fontWeight: '600', color: '#fff', flex: 1, marginLeft: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  sessionMeta: { marginTop: 10 },
  sessionMetaText: { fontSize: 12, color: '#666' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 16, color: '#555', marginTop: 12 },
});
