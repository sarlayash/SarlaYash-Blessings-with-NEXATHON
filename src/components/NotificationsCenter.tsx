import { useMemo, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, Send } from 'lucide-react';
import type { InAppNotification, NotificationKind } from '../lib/lifecycle';

interface NotificationsCenterProps {
  notifications: InAppNotification[];
  isAdmin: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSendTest: () => void;
  onRefresh?: () => void;
  testBusy?: boolean;
  dark?: boolean;
}

type FilterKey = 'all' | 'unread' | 'payments' | 'reminders' | 'credentials';

const KIND_LABELS: Record<NotificationKind, string> = {
  welcome: 'Welcome',
  reminder: 'Payment Reminder',
  warning: 'Action Required',
  blocked: 'Account Blocked',
  payment: 'Payment & Receipt',
  credential: 'Credential',
  admin_alert: 'Admin Alert',
  broadcast: 'Announcement',
  test: 'Test Alert',
};

function formatTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString();
  }
}

export function NotificationsCenter({
  notifications,
  isAdmin,
  onMarkRead,
  onMarkAllRead,
  onSendTest,
  onRefresh,
  testBusy = false,
  dark = false,
}: NotificationsCenterProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [refreshing, setRefreshing] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filtered = useMemo(() => {
    switch (filter) {
      case 'unread':
        return notifications.filter((n) => !n.read);
      case 'payments':
        return notifications.filter(
          (n) => n.kind === 'payment' || n.kind === 'admin_alert'
        );
      case 'reminders':
        return notifications.filter(
          (n) =>
            n.kind === 'reminder' ||
            n.kind === 'warning' ||
            n.kind === 'blocked' ||
            n.kind === 'welcome'
        );
      case 'credentials':
        return notifications.filter(
          (n) => n.kind === 'credential' || n.kind === 'broadcast'
        );
      default:
        return notifications;
    }
  }, [notifications, filter]);

  const handleRefresh = () => {
    if (!onRefresh) return;
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 600);
  };

  const surfaceCls = dark
    ? 'bg-[#1D2736] border-[#2C394D] text-[#EAE5DC]'
    : 'bg-[#FFFFFF] border-[#E5DFD5] text-[#1F2937]';

  const mutedCls = dark ? 'text-[#B5C0CE]' : 'text-[#5E5850]';

  const filters: Array<{ key: FilterKey; label: string }> = [
    { key: 'all', label: `All (${notifications.length})` },
    { key: 'unread', label: `Unread (${unreadCount})` },
    { key: 'payments', label: 'Payments' },
    { key: 'reminders', label: 'Reminders' },
    { key: 'credentials', label: 'Credentials' },
  ];

  const accentTextForKind = (kind: NotificationKind): string => {
    if (dark) {
      if (kind === 'blocked' || kind === 'warning') return 'text-[#F6B0A8]';
      if (kind === 'payment' || kind === 'credential') return 'text-[#9FE0B8]';
      return 'text-[#E8CE82]';
    }
    if (kind === 'blocked' || kind === 'warning') return 'text-[#8B261D]';
    if (kind === 'payment' || kind === 'credential') return 'text-[#1F5E3B]';
    return 'text-[#8A611C]';
  };

  return (
    <div className={`border rounded-xl p-4 sm:p-6 space-y-4 ${surfaceCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Bell className={`w-4 h-4 shrink-0 ${dark ? 'text-[#E8CE82]' : 'text-[#8A611C]'}`} />
          <h3 className="font-serif text-xl sm:text-2xl font-semibold truncate">
            {isAdmin ? 'Admin Alert Inbox' : 'Notifications & Reminders'}
          </h3>
          {unreadCount > 0 && (
            <span className="text-xs font-mono font-medium tabular-nums">
              · {unreadCount} unread
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Refresh notifications"
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                dark
                  ? 'border-[#3B4B63] text-[#EAE5DC] hover:bg-white/10'
                  : 'border-[#D8CEBE] text-[#1F2937] hover:bg-[#FAF8F4]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}

          <button
            type="button"
            disabled={testBusy}
            onClick={onSendTest}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap disabled:opacity-60 ${
              dark
                ? 'border-[#E8CE82]/50 text-[#E8CE82] hover:bg-[#E8CE82] hover:text-[#0E1726]'
                : 'border-[#0E1726] text-[#0E1726] hover:bg-[#0E1726] hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            {testBusy ? 'Sending…' : 'Test Notification'}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className={`inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${mutedCls}`}
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {notifications.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-current/10 pb-2.5"
          role="tablist"
          aria-label="Filter notifications"
        >
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`text-xs font-medium pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? dark
                      ? 'border-[#E8CE82] text-[#E8CE82] font-semibold'
                      : 'border-[#0E1726] text-[#0E1726] font-semibold'
                    : `border-transparent ${mutedCls} hover:opacity-100`
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className={`text-sm py-4 ${mutedCls}`}>
          {notifications.length === 0 ? (
            <>
              No notifications yet. Tap <strong>Test Notification</strong> above to verify
              instant in-app delivery.
            </>
          ) : (
            <>No notifications match the selected filter.</>
          )}
        </p>
      ) : (
        <ul className="divide-y divide-current/10">
          {filtered.map((n) => (
            <li
              key={n.id}
              onClick={() => {
                if (!n.read) onMarkRead(n.id);
              }}
              className={`py-3.5 cursor-pointer space-y-1 transition-opacity ${
                n.read ? 'opacity-75' : 'opacity-100'
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">
                  {!n.read && (
                    <span className={dark ? 'text-[#E8CE82] mr-1.5' : 'text-[#8A611C] mr-1.5'}>
                      New ·
                    </span>
                  )}
                  {n.title}
                </p>
                <span className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                  {formatTime(n.createdAtMs)}
                </span>
              </div>
              <p className={`text-xs sm:text-sm leading-relaxed ${mutedCls}`}>{n.body}</p>
              <p className={`text-[11px] font-mono ${mutedCls}`}>
                <span className={`font-semibold ${accentTextForKind(n.kind)}`}>
                  {KIND_LABELS[n.kind] ?? n.kind.replace('_', ' ')}
                </span>
                {n.smsPreview ? ' · In-app text alert' : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
