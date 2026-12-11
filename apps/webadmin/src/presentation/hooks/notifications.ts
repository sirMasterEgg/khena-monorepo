import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  connectNotificationStream,
  getNotificationSummary,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../application/notification/notification.use-cases";
import { container } from "../../container";
import { notify } from "../lib/notify";
import { useSession } from "../stores/session.store";

const PAGE_SIZE = 20;

export function useNotificationSummary() {
  return useQuery({
    queryKey: ["notifications", "summary"],
    queryFn: () => getNotificationSummary(container.notifications),
  });
}

/** Daftar di popover; baru diambil saat popover dibuka. */
export function useNotificationList(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["notifications", "list"],
    queryFn: ({ pageParam }) => listNotifications(container.notifications, pageParam, PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    enabled,
  });
}

function useInvalidateNotifications() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["notifications"] });
}

export function useMarkNotificationRead() {
  const invalidate = useInvalidateNotifications();
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(container.notifications, id),
    meta: { action: "notification.notification.mark_read" },
    onSuccess: invalidate,
  });
}

export function useMarkAllNotificationsRead() {
  const invalidate = useInvalidateNotifications();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(container.notifications),
    meta: { action: "notification.notification.mark_all_read" },
    onSuccess: invalidate,
  });
}

/** Koneksi realtime selama admin login. Dipanggil sekali di AppLayout. */
export function useNotificationStream() {
  const qc = useQueryClient();
  const adminId = useSession((state) => state.me?.id);
  useEffect(() => {
    if (!adminId) return;
    return connectNotificationStream(container.notificationStream, (notification) => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      notify.info(notification.body, notification.title);
    });
  }, [adminId, qc]);
}
