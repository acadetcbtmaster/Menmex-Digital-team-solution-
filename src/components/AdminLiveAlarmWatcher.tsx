import React, { useEffect, useRef, useState } from 'react';
import { BellRing, ExternalLink, VolumeX } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { startAlarmSiren, stopAlarmSiren, unlockAlarmAudio } from '../utils/alarmAudio.ts';

interface LiveAlertItem {
  id: string;
  eventType: string;
  referenceNumber: string;
  serviceTitle: string;
  applicantName: string;
  createdAt: string;
}

interface AdminLiveAlarmWatcherProps {
  onOpenTab: (tab: 'affidavits' | 'attestation' | 'enquiries' | 'contacts' | 'automation') => void;
}

export const AdminLiveAlarmWatcher: React.FC<AdminLiveAlarmWatcherProps> = ({ onOpenTab }) => {
  const { authFetch } = useApp();
  const [activeAlert, setActiveAlert] = useState<LiveAlertItem | null>(null);
  const lastPollIsoRef = useRef<string>(new Date().toISOString());
  const seenIdsRef = useRef<Set<string>>(new Set());

  const triggerAlert = (item: LiveAlertItem) => {
    if (seenIdsRef.current.has(item.id)) return;
    seenIdsRef.current.add(item.id);
    setActiveAlert(item);
    startAlarmSiren();
  };

  useEffect(() => {
    const unlockOnce = () => {
      unlockAlarmAudio();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    const onSwMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'MENMEX_ALARM_PUSH' && msg.payload) {
        triggerAlert({
          id: msg.payload.dispatchId || `sw-${Date.now()}`,
          eventType: 'new_application',
          referenceNumber: msg.payload.referenceNumber || '',
          serviceTitle: msg.payload.title || 'New Application',
          applicantName: msg.payload.body || 'Someone just submitted an application.',
          createdAt: new Date().toISOString()
        });
      }
      if (msg.type === 'MENMEX_OPEN_ADMIN_URL' && msg.url) {
        stopAlarmSiren();
        setActiveAlert(null);
        try {
          const parsed = new URL(msg.url, window.location.origin);
          const tab = parsed.searchParams.get('tab');
          if (tab === 'affidavits' || tab === 'attestation' || tab === 'enquiries' || tab === 'contacts' || tab === 'automation') {
            onOpenTab(tab);
          }
        } catch {
          // ignore invalid URL
        }
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    const poll = async () => {
      try {
        const res = await authFetch(
          `/api/admin/notifications/poll?since=${encodeURIComponent(lastPollIsoRef.current)}`,
          {},
          'admin'
        );
        if (!res.ok) return;
        const json = await res.json();
        if (json?.serverTime) {
          lastPollIsoRef.current = json.serverTime;
        }
        if (Array.isArray(json?.alerts) && json.alerts.length > 0) {
          const newest = json.alerts[0] as LiveAlertItem;
          if (newest.eventType !== 'test') {
            triggerAlert(newest);
          }
        }
      } catch {
        // silent network retry next tick
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 12000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', unlockOnce);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      stopAlarmSiren();
    };
  }, []);

  if (!activeAlert) return null;

  const targetTab: 'affidavits' | 'attestation' | 'enquiries' | 'contacts' =
    activeAlert.eventType === 'enquiry'
      ? 'enquiries'
      : activeAlert.eventType === 'contact'
      ? 'contacts'
      : /att/i.test(activeAlert.referenceNumber)
      ? 'attestation'
      : 'affidavits';

  const handleDismiss = () => {
    stopAlarmSiren();
    setActiveAlert(null);
  };

  const handleOpen = () => {
    stopAlarmSiren();
    setActiveAlert(null);
    onOpenTab(targetTab);
  };

  return (
    <div className="fixed inset-x-3 top-3 sm:inset-x-auto sm:right-5 sm:top-5 sm:max-w-md z-50 rounded-2xl bg-rose-600 text-white border-2 border-white shadow-2xl p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 animate-bounce">
          <BellRing className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="text-sm font-extrabold tracking-wide uppercase">
            New Application Received!
          </div>
          <p className="text-xs text-rose-50 leading-snug">
            <strong>{activeAlert.applicantName}</strong> — {activeAlert.serviceTitle}{' '}
            {activeAlert.referenceNumber ? `(${activeAlert.referenceNumber})` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleOpen}
          className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-white text-rose-700 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-rose-50"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Open Application</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-900/60 hover:bg-rose-900 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer border border-white/30"
        >
          <VolumeX className="w-3.5 h-3.5" />
          <span>Dismiss</span>
        </button>
      </div>
    </div>
  );
};
