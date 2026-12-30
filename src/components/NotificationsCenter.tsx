import { Bell, CheckCheck, Send } from 'lucide-react';
import type { InAppNotification } from '../lib/lifecycle';

interface NotificationsCenterProps {
  notifications: InAppNotification[];
  isAdmin: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSendTest: () => void;
  testBusy?: boolean;
  dark?: boolean;
}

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
  testBusy = false,
  dark = false,
}: NotificationsCenterProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  const surfaceCls = dark
    ? 'bg-[#1D2736] border-[#2C394D] text-[#EAE5DC]'
    : 'bg-[#FFFFFF] border-[#E5DFD5] text-[#1F2937]';

  const mutedCls = dark ? 'text-[#B5C0CE]' : 'text-[#5E5850]';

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

      {notifications.length === 0 ? (
        <p className={`text-sm py-4 ${mutedCls}`}>
          No notifications yet. Tap <strong>Test Notification</strong> above to verify
          instant in-app delivery.
        </p>
      ) : (
        <ul className="divide-y divide-current/10">
          {notifications.map((n) => (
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
                {n.kind.replace('_', ' ')}
                {n.smsPreview ? ' · In-app text alert' : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
