import * as FileSystem from 'expo-file-system';
import { sha256 } from '@ashare/utils';
import { CHUNK_SIZE_BYTES } from '@ashare/constants';
import { useAuthStore } from '../store/authStore';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';

export interface UploadProgress {
  uploadSessionId: string;
  clipId: string;
  totalChunks: number;
  uploadedChunks: number;
  percentage: number;
  status: 'preparing' | 'uploading' | 'finalizing' | 'complete' | 'failed';
  error?: string;
}

type ProgressCallback = (progress: UploadProgress) => void;

export class ChunkedUploader {
  private onProgress: ProgressCallback;

  constructor(onProgress: ProgressCallback) {
    this.onProgress = onProgress;
  }

  async uploadFile(
    fileUri: string,
    projectId: string,
    sessionId: string,
    filename: string,
    metadata: {
      codec: string;
      resolution_width: number;
      resolution_height: number;
      fps: number;
    },
  ): Promise<string> {
    const accessToken = useAuthStore.getState().accessToken;
    if (!accessToken) throw new Error('Not authenticated');

    // Get file info
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (!fileInfo.exists) throw new Error(`File not found: ${fileUri}`);

    const fileSize = fileInfo.size || 0;
    const totalChunks = Math.ceil(fileSize / CHUNK_SIZE_BYTES);

    // Step 1: Create upload session
    this.onProgress({
      uploadSessionId: '',
      clipId: '',
      totalChunks,
      uploadedChunks: 0,
      percentage: 0,
      status: 'preparing',
    });

    const createResponse = await fetch(`${API_BASE_URL}/api/v1/upload/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        project_id: projectId,
        session_id: sessionId,
        filename,
        total_chunks: totalChunks,
        file_size: fileSize,
        ...metadata,
      }),
    });

    if (!createResponse.ok) {
      const err = await createResponse.json();
      throw new Error(err?.error?.message || 'Failed to create upload session');
    }

    const { data: { upload_session_id } } = await createResponse.json();

    // Step 2: Upload chunks
    let uploadedChunks = 0;

    for (let i = 0; i < totalChunks; i++) {
      const offset = i * CHUNK_SIZE_BYTES;
      const length = Math.min(CHUNK_SIZE_BYTES, fileSize - offset);

      // Read chunk as base64
      const base64Chunk = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.Base64,
        position: offset,
        length,
      });

      // Convert base64 to ArrayBuffer for hashing
      const binaryString = atob(base64Chunk);
      const bytes = new Uint8Array(binaryString.length);
      for (let j = 0; j < binaryString.length; j++) {
        bytes[j] = binaryString.charCodeAt(j);
      }

      // Compute SHA-256 hash of chunk
      const chunkHash = await sha256(new TextDecoder().decode(bytes));

      // Create FormData with chunk
      const formData = new FormData();
      formData.append('upload_session_id', upload_session_id);
      formData.append('chunk_index', i.toString());
      formData.append('chunk_hash', chunkHash);
      formData.append('chunk', {
        uri: fileUri,
        name: `chunk_${i}`,
        type: 'application/octet-stream',
      } as unknown as Blob);

      const uploadResponse = await fetch(`${API_BASE_URL}/api/v1/upload/chunk`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      });

      if (!uploadResponse.ok) {
        const err = await uploadResponse.json();
        throw new Error(err?.error?.message || `Failed to upload chunk ${i}`);
      }

      uploadedChunks++;

      this.onProgress({
        uploadSessionId: upload_session_id,
        clipId: '',
        totalChunks,
        uploadedChunks,
        percentage: Math.round((uploadedChunks / totalChunks) * 100),
        status: 'uploading',
      });
    }

    // Step 3: Finalize
    this.onProgress({
      uploadSessionId: upload_session_id,
      clipId: '',
      totalChunks,
      uploadedChunks,
      percentage: 100,
      status: 'finalizing',
    });

    const finalizeResponse = await fetch(`${API_BASE_URL}/api/v1/upload/finalize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ upload_session_id }),
    });

    if (!finalizeResponse.ok) {
      const err = await finalizeResponse.json();
      throw new Error(err?.error?.message || 'Failed to finalize upload');
    }

    const { data: { clip_id } } = await finalizeResponse.json();

    this.onProgress({
      uploadSessionId: upload_session_id,
      clipId: clip_id,
      totalChunks,
      uploadedChunks,
      percentage: 100,
      status: 'complete',
    });

    return clip_id;
  }
}
