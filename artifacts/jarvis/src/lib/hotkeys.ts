import { useEffect } from "react";

export interface HotkeysOptions {
  onFocusCommandBar?: () => void;
  onToggleMic?: () => void;
  onNewSession?: () => void;
  onPttStart?: () => void;
  onPttEnd?: () => void;
  onShowHelp?: () => void;
}

export function useHotkeys({
  onFocusCommandBar,
  onToggleMic,
  onNewSession,
  onPttStart,
  onPttEnd,
  onShowHelp,
}: HotkeysOptions) {
  useEffect(() => {
    let pttActive = false;

    const isTyping = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName.toLowerCase();
      return tag === "input" || tag === "textarea" || (el as HTMLElement).isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      // Ctrl+K / ⌘K → open command palette (use code so IME / shift state don't matter)
      if (ctrlOrMeta && e.code === "KeyK") {
        e.preventDefault();
        onFocusCommandBar?.();
        return;
      }
      // Ctrl+M / ⌘M → toggle mic
      if (ctrlOrMeta && e.code === "KeyM") {
        e.preventDefault();
        onToggleMic?.();
        return;
      }
      // Ctrl+N / ⌘N → new session
      if (ctrlOrMeta && e.code === "KeyN") {
        e.preventDefault();
        onNewSession?.();
        return;
      }
      // ? (Shift+/) → show shortcut cheatsheet (only when not typing)
      if ((e.key === "?" || (e.shiftKey && e.code === "Slash")) && !isTyping() && !ctrlOrMeta && !e.altKey) {
        e.preventDefault();
        onShowHelp?.();
        return;
      }
      // Space → PTT (only when not typing in input)
      if (e.code === "Space" && !isTyping() && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (!pttActive) {
          pttActive = true;
          onPttStart?.();
        }
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" && pttActive) {
        pttActive = false;
        onPttEnd?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [onFocusCommandBar, onToggleMic, onNewSession, onPttStart, onPttEnd, onShowHelp]);
}
