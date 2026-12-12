import type { AdminNotificationDto } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Center,
  Divider,
  Group,
  Indicator,
  Loader,
  Popover,
  ScrollArea,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { IconBell } from "@tabler/icons-react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { useState } from "react";
import { useNavigate } from "react-router";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
  useNotificationSummary,
} from "../hooks/notifications";

dayjs.extend(relativeTime);

export function NotificationBell() {
  const navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const unread = useNotificationSummary().data?.unread ?? 0;
  const list = useNotificationList(opened);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const items = list.data?.pages.flatMap((page) => page.data) ?? [];

  function openNotification(item: AdminNotificationDto) {
    if (!item.readAt) markRead.mutate(item.id);
    setOpened(false);
    navigate(item.link);
  }

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" width={360} shadow="md">
      <Indicator
        color="red"
        disabled={unread === 0}
        label={<span data-testid="notification-badge">{unread > 99 ? "99+" : unread}</span>}
        size={16}
      >
        <Popover.Target>
          <ActionIcon
            variant="light"
            size="lg"
            aria-label="Notifications"
            onClick={() => setOpened((current) => !current)}
          >
            <IconBell size={20} />
          </ActionIcon>
        </Popover.Target>
      </Indicator>
      <Popover.Dropdown p={0}>
        <Group justify="space-between" px="sm" py="xs">
          <Text fw={600}>Notifications</Text>
          <Button
            variant="subtle"
            size="compact-sm"
            disabled={unread === 0}
            loading={markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            Mark all as read
          </Button>
        </Group>
        <Divider />
        <ScrollArea.Autosize mah={420}>
          {list.isPending ? (
            <Center py="md">
              <Loader size="sm" />
            </Center>
          ) : items.length === 0 ? (
            <Text size="sm" c="dimmed" ta="center" py="md">
              {list.isError ? "Failed to load notifications" : "No notifications yet"}
            </Text>
          ) : (
            items.map((item) => (
              <UnstyledButton
                key={item.id}
                display="block"
                w="100%"
                px="sm"
                py="xs"
                bg={item.readAt ? undefined : "var(--mantine-color-blue-light)"}
                data-unread={item.readAt ? undefined : true}
                onClick={() => openNotification(item)}
              >
                <Text size="sm" fw={500}>
                  {item.title}
                </Text>
                <Text size="xs" c="dimmed" lineClamp={2}>
                  {item.body}
                </Text>
                <Text size="xs" c="dimmed">
                  {dayjs(item.createdAt).fromNow()}
                </Text>
              </UnstyledButton>
            ))
          )}
          {list.hasNextPage && (
            <Center py="xs">
              <Button
                variant="subtle"
                size="compact-sm"
                loading={list.isFetchingNextPage}
                onClick={() => list.fetchNextPage()}
              >
                Load more
              </Button>
            </Center>
          )}
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}
