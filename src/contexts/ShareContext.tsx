import React, { createContext, useCallback, useContext, useState } from 'react';
import { ShareBottomSheet } from '../components/share/ShareBottomSheet';
import type { ShareableContent } from '../types';

interface ShareContextValue {
  openShare: (content: ShareableContent) => void;
  closeShare: () => void;
}

const ShareContext = createContext<ShareContextValue | undefined>(undefined);

export function ShareProvider({ children }: { children: React.ReactNode }) {
  const [content, setContent] = useState<ShareableContent | null>(null);

  const openShare = useCallback((next: ShareableContent) => {
    setContent(next);
  }, []);

  const closeShare = useCallback(() => {
    setContent(null);
  }, []);

  return (
    <ShareContext.Provider value={{ openShare, closeShare }}>
      {children}
      <ShareBottomSheet content={content} onClose={closeShare} />
    </ShareContext.Provider>
  );
}

export function useShare(): ShareContextValue {
  const ctx = useContext(ShareContext);
  if (!ctx) throw new Error('useShare must be used within ShareProvider');
  return ctx;
}
