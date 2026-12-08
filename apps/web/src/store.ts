import { create } from 'zustand';
import type { ReactNode } from 'react';
import { getReading, type BirthInput, type HanhKey, type Reading } from '@xemmenh/core';

export interface Panel {
  title: string;
  content: ReactNode;
  /** độ rộng tùy chọn: 'sm' | 'md' | 'lg' */
  size?: 'sm' | 'md' | 'lg';
}

export interface Toast {
  id: number;
  text: string;
}

const SAVE_KEY = 'xemmenh.profile.v1';
const NAME_KEY = 'xemmenh.name.v1';

/** Làm sạch tên nhân vật: bỏ ký tự điều khiển, gọn khoảng trắng, tối đa 20 ký tự */
export function cleanName(n: string): string {
  return n.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
}
const GEM_KEY = 'xemmenh.gems.v1';

function loadInput(): BirthInput | null {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    return s ? (JSON.parse(s) as BirthInput) : null;
  } catch {
    return null;
  }
}
function safeReading(i: BirthInput | null): Reading | null {
  if (!i) return null;
  try {
    return getReading(i);
  } catch {
    return null;
  }
}

interface State {
  /** Tên nhân vật (khách cũng đặt được, không cần ngày sinh) */
  playerName: string;
  setPlayerName: (n: string) => void;
  /** Hộp thoại đặt tên */
  nameFormOpen: boolean;
  setNameFormOpen: (v: boolean) => void;

  /** Lá số của người chơi (null nếu chưa nhập ngày sinh) */
  reading: Reading | null;
  setBirth: (input: BirthInput) => void;
  clearBirth: () => void;

  /** Bảng thông tin đang mở */
  panel: Panel | null;
  openPanel: (p: Panel) => void;
  closePanel: () => void;

  /** Form nhập ngày sinh */
  formOpen: boolean;
  setFormOpen: (v: boolean) => void;

  /** Gợi ý tương tác gần nhất (hiện "Nhấn E: ...") */
  prompt: { id: string; label: string } | null;
  setPrompt: (p: { id: string; label: string } | null) => void;

  toasts: Toast[];
  toast: (text: string) => void;

  /** Emote đang thể hiện của người chơi (emoji), tự tắt sau vài giây */
  emote: { emoji: string; at: number } | null;
  setEmote: (emoji: string) => void;

  /** Hiệu ứng pháo giấy — tăng số để kích hoạt */
  celebrate: number;
  fireCelebrate: () => void;

  /** Minigame ngọc ngũ hành */
  gems: HanhKey[];
  collectGem: (h: HanhKey) => void;

  /** Danh sách người chơi online (lớp mạng cập nhật) */
  onlineCount: number;
  setOnlineCount: (n: number) => void;

  /** Chat */
  chat: { id: number; from: string; text: string }[];
  pushChat: (from: string, text: string) => void;
  chatOpen: boolean;
  setChatOpen: (v: boolean) => void;
}

let toastId = 1;
let chatId = 1;

const initialReading = safeReading(loadInput());
const initialName = (() => {
  try {
    return cleanName(localStorage.getItem(NAME_KEY) ?? '') || cleanName(initialReading?.input.name ?? '');
  } catch {
    return '';
  }
})();

export const useGame = create<State>((set, get) => ({
  playerName: initialName,
  setPlayerName: (n) => {
    const playerName = cleanName(n);
    localStorage.setItem(NAME_KEY, playerName);
    set({ playerName });
  },
  nameFormOpen: !initialName,
  setNameFormOpen: (nameFormOpen) => set({ nameFormOpen }),

  reading: initialReading,
  setBirth: (input) => {
    const reading = getReading(input);
    localStorage.setItem(SAVE_KEY, JSON.stringify(input));
    set({ reading });
    if (input.name) get().setPlayerName(input.name);
  },
  clearBirth: () => {
    localStorage.removeItem(SAVE_KEY);
    set({ reading: null });
  },

  panel: null,
  openPanel: (panel) => set({ panel }),
  closePanel: () => set({ panel: null }),

  formOpen: false,
  setFormOpen: (formOpen) => set({ formOpen }),

  prompt: null,
  setPrompt: (prompt) => {
    const cur = get().prompt;
    if (cur?.id === prompt?.id && cur?.label === prompt?.label) return;
    set({ prompt });
  },

  toasts: [],
  toast: (text) => {
    const id = toastId++;
    set({ toasts: [...get().toasts, { id, text }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3500);
  },

  emote: null,
  setEmote: (emoji) => set({ emote: { emoji, at: performance.now() } }),

  celebrate: 0,
  fireCelebrate: () => set({ celebrate: get().celebrate + 1 }),

  gems: (() => {
    try {
      return JSON.parse(localStorage.getItem(GEM_KEY) || '[]') as HanhKey[];
    } catch {
      return [];
    }
  })(),
  collectGem: (h) => {
    const gems = get().gems;
    if (gems.includes(h)) return;
    const next = [...gems, h];
    localStorage.setItem(GEM_KEY, JSON.stringify(next));
    set({ gems: next });
  },

  onlineCount: 1,
  setOnlineCount: (onlineCount) => set({ onlineCount }),

  chat: [],
  pushChat: (from, text) => set({ chat: [...get().chat.slice(-30), { id: chatId++, from, text }] }),
  chatOpen: false,
  setChatOpen: (chatOpen) => set({ chatOpen }),
}));

/** Tên hiển thị của người chơi cục bộ */
export function myName(): string {
  return useGame.getState().playerName || 'Khách';
}

/** true khi đang gõ phím trong form/chat → không điều khiển nhân vật */
export function isTyping(): boolean {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
}
