import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { getFirebaseClient } from "../../lib/firebase/client";
import { subscribeUnreadCount } from "./notificationService";

export function NotificationBell({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let lastCount: number | undefined;
    let refreshTimer: number | undefined;
    void getFirebaseClient()
      .then((client) => {
        if (!active) return;
        if (!client) throw new Error("Firebase is not configured.");
        return client.getFirestore().then((firestore) => {
          if (!active) return;
          unsubscribe = subscribeUnreadCount(
            firestore,
            userId,
            (count) => {
              if (lastCount === undefined ? count > 0 : count !== lastCount) {
                if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
                refreshTimer = window.setTimeout(() => {
                  void queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
                }, 150);
              }
              lastCount = count;
              setUnreadCount(count);
            },
            (error) => {
              if (active) setLoadError(error.message);
            }
          );
        });
      })
      .catch((reason: unknown) => {
        if (active) setLoadError(reason instanceof Error ? reason.message : "Notifications are unavailable.");
      });
    return () => {
      active = false;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      unsubscribe?.();
    };
  }, [queryClient, userId]);

  const countLabel = unreadCount > 99 ? "99+" : String(unreadCount);
  return (
    <Link
      className="relative grid size-10 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      to="/notifications"
      aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
      title={loadError || "Notifications"}
    >
      <Bell size={18} aria-hidden="true" />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-blue-700 px-1 text-center text-[10px] font-bold leading-4 text-white" aria-hidden="true">
          {countLabel}
        </span>
      )}
      {loadError && <span className="sr-only" role="status">{loadError}</span>}
    </Link>
  );
}
