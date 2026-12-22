import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ActiveDownloadTask, DownloadLogItem, DownloadQuality } from '../types';
import { isApprovedDirectMediaUrl, sanitizeFileName } from '../lib/security';
import { deleteDownloadLog, fetchDownloadLogs, upsertDownloadLog } from '../services/firestore';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface EnqueueInput {
  itemId: string;
  title: string;
  thumbnailUrl?: string;
  quality: DownloadQuality;
  sourceUrl: string;
  fileSizeBytes?: number;
}

interface DownloadContextValue {
  tasks: ActiveDownloadTask[];
  maxConcurrent: number;
  setMaxConcurrent: (n: number) => void;
  wifiOnly: boolean;
  setWifiOnly: (val: boolean) => void;
  enqueueDownload: (input: EnqueueInput) => void;
  pauseDownload: (taskId: string) => void;
  resumeDownload: (taskId: string) => void;
  cancelDownload: (taskId: string) => void;
  retryDownload: (taskId: string) => void;
  deleteDownload: (taskId: string) => void;
  activeCount: number;
}

const STORAGE_KEY = 'ott_hub_downloads_v1';
const DownloadContext = createContext<DownloadContextValue | undefined>(undefined);

function triggerBrowserSave(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 4000);
}

export function DownloadProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<ActiveDownloadTask[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ActiveDownloadTask[];
      return parsed.map((t) =>
        t.status === 'downloading' ? { ...t, status: 'paused', speedBps: 0, etaSeconds: 0 } : t
      );
    } catch {
      return [];
    }
  });
  const [maxConcurrent, setMaxConcurrent] = useState(2);
  const [wifiOnly, setWifiOnly] = useState(false);

  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const tasksRef = useRef<ActiveDownloadTask[]>(tasks);
  tasksRef.current = tasks;

  // Persist local queue state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.slice(0, 40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [tasks]);

  // Hydrate Firestore download history on sign-in
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    void fetchDownloadLogs(user.uid).then((logs: DownloadLogItem[]) => {
      if (cancelled || logs.length === 0) return;
      setTasks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const merged = [...prev];
        for (const l of logs) {
          if (!existingIds.has(l.id)) {
            merged.push({
              id: l.id,
              itemId: l.itemId,
              title: l.title,
              thumbnailUrl: l.thumbnailUrl,
              quality: l.quality,
              sourceUrl: l.sourceUrl || '',
              fileName: l.fileName || sanitizeFileName(l.title, l.quality, l.sourceUrl || 'video.mp4'),
              totalBytes: l.fileSizeBytes || 0,
              receivedBytes: l.status === 'completed' ? l.fileSizeBytes || 0 : 0,
              progress: l.progress,
              speedBps: 0,
              etaSeconds: 0,
              status: l.status === 'downloading' ? 'paused' : l.status,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });
          }
        }
        return merged.slice(0, 40);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const syncTaskToFirestore = useCallback(
    (task: ActiveDownloadTask) => {
      if (!user?.uid) return;
      void upsertDownloadLog(
        {
          userId: user.uid,
          itemId: task.itemId,
          title: task.title.slice(0, 160),
          thumbnailUrl: task.thumbnailUrl || '',
          quality: task.quality,
          fileSizeBytes: Math.max(0, Math.round(task.totalBytes)),
          fileName: task.fileName.slice(0, 200),
          sourceUrl: task.sourceUrl || '',
          status: task.status,
          progress: Math.min(100, Math.max(0, Math.round(task.progress))),
        },
        task.id
      );
    },
    [user?.uid]
  );

  const startDownloadStream = useCallback(
    async (task: ActiveDownloadTask) => {
      if (!isApprovedDirectMediaUrl(task.sourceUrl)) {
        const failed: ActiveDownloadTask = {
          ...task,
          status: 'failed',
          error: 'Source URL is not an authorized direct media endpoint.',
          speedBps: 0,
          etaSeconds: 0,
          updatedAt: Date.now(),
        };
        setTasks((prev) => prev.map((t) => (t.id === task.id ? failed : t)));
        syncTaskToFirestore(failed);
        return;
      }

      const controller = new AbortController();
      controllersRef.current.set(task.id, controller);

      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? { ...t, status: 'downloading', error: undefined, updatedAt: Date.now() }
            : t
        )
      );

      try {
        const response = await fetch(task.sourceUrl, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: Provider denied or failed download.`);
        }
        const contentLengthHeader = response.headers.get('content-length');
        const totalBytes = contentLengthHeader
          ? parseInt(contentLengthHeader, 10)
          : task.totalBytes || 0;

        if (!response.body) {
          const blob = await response.blob();
          triggerBrowserSave(blob, task.fileName);
          const done: ActiveDownloadTask = {
            ...task,
            totalBytes: blob.size || totalBytes,
            receivedBytes: blob.size || totalBytes,
            progress: 100,
            speedBps: 0,
            etaSeconds: 0,
            status: 'completed',
            updatedAt: Date.now(),
          };
          setTasks((prev) => prev.map((t) => (t.id === task.id ? done : t)));
          syncTaskToFirestore(done);
          showToast('Download completed', `${task.fileName} saved to your device.`, 'success');
          return;
        }

        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let receivedBytes = 0;
        const startTime = Date.now();
        let lastUiUpdate = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.length;
            const now = Date.now();
            if (now - lastUiUpdate >= 220) {
              const elapsedSec = Math.max(0.25, (now - startTime) / 1000);
              const speedBps = receivedBytes / elapsedSec;
              const pct = totalBytes > 0 ? Math.min(99, (receivedBytes / totalBytes) * 100) : 50;
              const etaSeconds = totalBytes > 0 && speedBps > 0 ? (totalBytes - receivedBytes) / speedBps : 0;
              setTasks((prev) =>
                prev.map((t) =>
                  t.id === task.id
                    ? {
                        ...t,
                        totalBytes,
                        receivedBytes,
                        progress: pct,
                        speedBps,
                        etaSeconds,
                        status: 'downloading',
                        updatedAt: now,
                      }
                    : t
                )
              );
              lastUiUpdate = now;
            }
          }
        }

        const blob = new Blob(chunks as BlobPart[], {
          type: response.headers.get('content-type') || 'video/mp4',
        });
        triggerBrowserSave(blob, task.fileName);

        const completed: ActiveDownloadTask = {
          ...task,
          totalBytes: receivedBytes || totalBytes,
          receivedBytes,
          progress: 100,
          speedBps: 0,
          etaSeconds: 0,
          status: 'completed',
          updatedAt: Date.now(),
        };
        setTasks((prev) => prev.map((t) => (t.id === task.id ? completed : t)));
        syncTaskToFirestore(completed);
        showToast('Download completed', `${task.fileName} is ready on your device.`, 'success');
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Cross-origin restrictions prevented direct stream buffering. Opening provider download link instead.';
        const failed: ActiveDownloadTask = {
          ...task,
          status: 'failed',
          speedBps: 0,
          etaSeconds: 0,
          error: message,
          updatedAt: Date.now(),
        };
        setTasks((prev) => prev.map((t) => (t.id === task.id ? failed : t)));
        syncTaskToFirestore(failed);
        showToast('Download interrupted', 'You can retry or open the direct authorized link.', 'error');
      } finally {
        controllersRef.current.delete(task.id);
      }
    },
    [showToast, syncTaskToFirestore]
  );

  const enqueueDownload = useCallback(
    (input: EnqueueInput) => {
      if (!isApprovedDirectMediaUrl(input.sourceUrl)) {
        showToast(
          'Download unavailable',
          'This source is an embedded player page rather than an authorized direct downloadable file.',
          'error'
        );
        return;
      }

      if (wifiOnly) {
        const conn = (navigator as Navigator & { connection?: { type?: string } }).connection;
        if (conn?.type && conn.type !== 'wifi' && conn.type !== 'ethernet') {
          showToast(
            'Wi-Fi Only mode active',
            'Disable Wi-Fi Only preference in Downloads to download on cellular connections.',
            'info'
          );
          return;
        }
      }

      const id = `dl_${input.itemId}_${input.quality}_${Math.random().toString(36).slice(2, 6)}`;
      const fileName = sanitizeFileName(input.title, input.quality, input.sourceUrl);
      const task: ActiveDownloadTask = {
        id,
        itemId: input.itemId,
        title: input.title,
        thumbnailUrl: input.thumbnailUrl,
        quality: input.quality,
        sourceUrl: input.sourceUrl,
        fileName,
        totalBytes: input.fileSizeBytes || 0,
        receivedBytes: 0,
        progress: 0,
        speedBps: 0,
        etaSeconds: 0,
        status: 'paused',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      const currentlyRunning = tasksRef.current.filter((t) => t.status === 'downloading').length;
      setTasks((prev) => [task, ...prev]);
      syncTaskToFirestore(task);

      if (currentlyRunning < maxConcurrent) {
        showToast('Download started', `${input.title} (${input.quality}) added to queue.`, 'info');
        void startDownloadStream(task);
      } else {
        showToast('Queued for download', `Concurrent limit (${maxConcurrent}) reached. Paused in queue.`, 'info');
      }
    },
    [maxConcurrent, showToast, startDownloadStream, syncTaskToFirestore, wifiOnly]
  );

  const pauseDownload = useCallback(
    (taskId: string) => {
      const ctrl = controllersRef.current.get(taskId);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(taskId);
      }
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          const updated: ActiveDownloadTask = {
            ...t,
            status: 'paused',
            speedBps: 0,
            etaSeconds: 0,
            updatedAt: Date.now(),
          };
          syncTaskToFirestore(updated);
          return updated;
        })
      );
    },
    [syncTaskToFirestore]
  );

  const resumeDownload = useCallback(
    (taskId: string) => {
      const task = tasksRef.current.find((t) => t.id === taskId);
      if (!task) return;
      showToast('Restarting stream', 'Browser downloads re-buffer from the beginning when resumed.', 'info');
      void startDownloadStream({ ...task, receivedBytes: 0, progress: 0 });
    },
    [showToast, startDownloadStream]
  );

  const cancelDownload = useCallback(
    (taskId: string) => {
      const ctrl = controllersRef.current.get(taskId);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(taskId);
      }
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          const updated: ActiveDownloadTask = {
            ...t,
            status: 'cancelled',
            speedBps: 0,
            etaSeconds: 0,
            updatedAt: Date.now(),
          };
          syncTaskToFirestore(updated);
          return updated;
        })
      );
    },
    [syncTaskToFirestore]
  );

  const retryDownload = useCallback(
    (taskId: string) => {
      const task = tasksRef.current.find((t) => t.id === taskId);
      if (!task) return;
      void startDownloadStream({ ...task, receivedBytes: 0, progress: 0, error: undefined });
    },
    [startDownloadStream]
  );

  const deleteDownload = useCallback(
    (taskId: string) => {
      const ctrl = controllersRef.current.get(taskId);
      if (ctrl) {
        ctrl.abort();
        controllersRef.current.delete(taskId);
      }
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      if (user?.uid) {
        void deleteDownloadLog(taskId);
      }
    },
    [user?.uid]
  );

  const activeCount = tasks.filter((t) => t.status === 'downloading').length;

  return (
    <DownloadContext.Provider
      value={{
        tasks,
        maxConcurrent,
        setMaxConcurrent,
        wifiOnly,
        setWifiOnly,
        enqueueDownload,
        pauseDownload,
        resumeDownload,
        cancelDownload,
        retryDownload,
        deleteDownload,
        activeCount,
      }}
    >
      {children}
    </DownloadContext.Provider>
  );
}

export function useDownloads(): DownloadContextValue {
  const ctx = useContext(DownloadContext);
  if (!ctx) throw new Error('useDownloads must be used within DownloadProvider');
  return ctx;
}
