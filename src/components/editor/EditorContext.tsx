'use client';

import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { EditorStore } from '@/lib/page/store';

export const EditorContext = createContext<EditorStore | null>(null);

type EditorState = ReturnType<EditorStore['getState']>;

export function useEditor<T>(select: (state: EditorState) => T): T {
  const store = useContext(EditorContext);
  if (!store) throw new Error('useEditor needs EditorContext');
  return useStore(store, select);
}
