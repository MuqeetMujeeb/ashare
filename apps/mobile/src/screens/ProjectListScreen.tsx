import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, TextInput, Alert, RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useProjectStore } from '../store/projectStore';
import type { Project } from '@ashare/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

interface Props {
  navigation: NativeStackNavigationProp<any>;
}

export function ProjectListScreen({ navigation }: Props) {
  const { projects, isLoading, fetchProjects, createProject } = useProjectStore();
  const [showCreate, setShowCreate] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchProjects();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchProjects();
    setRefreshing(false);
  };

  const handleCreate = async () => {
    if (!newProjectName.trim()) {
      Alert.alert('Error', 'Please enter a project name');
      return;
    }
    try {
      const project = await createProject(newProjectName.trim());
      setNewProjectName('');
      setShowCreate(false);
      navigation.navigate('ProjectDetail', { projectId: project.id });
    } catch (error) {
      Alert.alert('Error', error instanceof Error ? error.message : 'Failed to create project');
    }
  };

  const renderProject = ({ item }: { item: Project }) => (
    <TouchableOpacity
      style={styles.projectCard}
      onPress={() => navigation.navigate('ProjectDetail', { projectId: item.id })}
    >
      <View style={styles.projectIcon}>
        <Ionicons name="videocam" size={24} color="#6c5ce7" />
      </View>
      <View style={styles.projectInfo}>
        <Text style={styles.projectName}>{item.name}</Text>
        <Text style={styles.projectDate}>
          Created {new Date(item.created_at).toLocaleDateString()}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#444" />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Projects</Text>
        <TouchableOpacity style={styles.addButton} onPress={() => setShowCreate(true)}>
          <Ionicons name="add-circle" size={32} color="#6c5ce7" />
        </TouchableOpacity>
      </View>

      {showCreate && (
        <View style={styles.createForm}>
          <TextInput
            style={styles.input}
            placeholder="Project name"
            placeholderTextColor="#666"
            value={newProjectName}
            onChangeText={setNewProjectName}
            autoFocus
          />
          <View style={styles.createActions}>
            <TouchableOpacity style={styles.cancelButton} onPress={() => { setShowCreate(false); setNewProjectName(''); }}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.createButton} onPress={handleCreate}>
              <Text style={styles.createText}>Create</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {isLoading && projects.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6c5ce7" />
        </View>
      ) : projects.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="folder-open-outline" size={64} color="#333" />
          <Text style={styles.emptyText}>No projects yet</Text>
          <Text style={styles.emptySubtext}>Tap + to create your first project</Text>
        </View>
      ) : (
        <FlatList
          data={projects}
          keyExtractor={(item) => item.id}
          renderItem={renderProject}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6c5ce7" />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a1a' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16 },
  title: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  addButton: { padding: 4 },
  list: { paddingHorizontal: 20 },
  projectCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a2e', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#2a2a4e' },
  projectIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#6c5ce710', justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  projectInfo: { flex: 1 },
  projectName: { fontSize: 17, fontWeight: '600', color: '#fff' },
  projectDate: { fontSize: 13, color: '#888', marginTop: 4 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 18, color: '#666', marginTop: 16 },
  emptySubtext: { fontSize: 14, color: '#444', marginTop: 8 },
  createForm: { margin: 20, backgroundColor: '#1a1a2e', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#6c5ce7' },
  input: { backgroundColor: '#0a0a1a', borderRadius: 10, padding: 14, fontSize: 16, color: '#fff', borderWidth: 1, borderColor: '#2a2a4e' },
  createActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 12 },
  cancelButton: { padding: 10 },
  cancelText: { color: '#888', fontSize: 15, fontWeight: '600' },
  createButton: { backgroundColor: '#6c5ce7', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  createText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
