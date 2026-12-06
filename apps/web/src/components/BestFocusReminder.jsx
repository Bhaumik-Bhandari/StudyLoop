import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { getBestFocusWindow, isWithinFocusWindow } from "../lib/focusInsights.js";
import { markBestFocusReminderSent } from "../state/appSlice.js";
import { toDateKey } from "../state/appSlice.js";

export default function BestFocusReminder() {
  const dispatch = useDispatch();
  const { sessions, activeSession, preferences } = useSelector((state) => state.app);
  const lastActivityAt = useRef(Date.now());
  const bestWindow = getBestFocusWindow(sessions);

  useEffect(() => {
    const markActivity = () => { lastActivityAt.current = Date.now(); };
    window.addEventListener("pointerdown", markActivity, { passive: true });
    window.addEventListener("keydown", markActivity);
    window.addEventListener("touchstart", markActivity, { passive: true });
    const maybeNotify = () => {
      if (!preferences.bestFocusReminderEnabled || !bestWindow || activeSession) return;
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const now = new Date();
      const dateKey = toDateKey(now);
      if (preferences.reminderSentDate === dateKey || !isWithinFocusWindow(now, bestWindow)) return;
      const inactive = document.visibilityState === "hidden" || Date.now() - lastActivityAt.current >= 30 * 60_000;
      if (!inactive) return;
      try {
        const notification = new Notification("Your best focus window is here", {
          body: `You often rate sessions highly around ${String(bestWindow.start).padStart(2, "0")}:00. Want to begin a gentle focus block?`,
          tag: `studyloop-focus-window-${dateKey}`,
          silent: true,
        });
        dispatch(markBestFocusReminderSent(dateKey));
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      } catch {
        // Keep the reminder eligible to retry if the browser blocks this notification.
      }
    };
    maybeNotify();
    const interval = window.setInterval(maybeNotify, 60_000);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("touchstart", markActivity);
    };
  }, [activeSession, bestWindow?.start, bestWindow?.count, dispatch, preferences.bestFocusReminderEnabled, preferences.reminderSentDate]);

  return null;
}
