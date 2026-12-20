import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { startAlarmSiren, stopAlarmSiren, unlockAlarmAudio } from '../utils/alarmAudio.ts';

interface SubscriptionItem {
  id: string;
  channel: 'web_push' | 'fcm';
  deviceLabel: string;
  isActive: boolean;
  lastSeenAt: string;
}

interface NotificationStatusResponse {
  email: {
    provider: 'resend' | 'smtp' | 'none';
    configured: boolean;
    recipient: string;
    recipients?: string[];
    fromAddress: string;
  };
  webPush: {
    configured: boolean;
    publicKey: string;
    activeDevices: number;
  };
  fcm: {
    configured: boolean;
    activeDevices: number;
  };
  ntfy: {
    configured: boolean;
    server: string;
    topicConfigured: boolean;
  };
  appBaseUrl: string;
  activeSubscriptions: SubscriptionItem[];
}

interface DispatchRow {
  id: string;
  eventType: string;
  referenceNumber: string;
  serviceTitle: string;
  applicantName: string;
  emailStatus: string;
  emailProvider: string | null;
  emailRecipient: string | null;
  emailError: string | null;
  pushStatus: string;
  pushDeliveredCount: number;
  pushError: string | null;
  fcmStatus: string;
  ntfyStatus: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const AdminAlarmPanel: React.FC = () => {
  const { authFetch } = useApp();
  const [status, setStatus] = useState<NotificationStatusResponse | null>(null);
  const [dispatches, setDispatches] = useState<DispatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingSound, setTestingSound] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, dRes] = await Promise.all([
        authFetch('/api/admin/notifications/status', {}, 'admin'),
        authFetch('/api/admin/notifications/dispatches?limit=20', {}, 'admin')
      ]);
      const sJson = await sRes.json().catch(() => null);
      const dJson = await dRes.json().catch(() => null);
      if (sRes.ok && sJson?.success) setStatus(sJson);
      if (dRes.ok && dJson?.success && Array.isArray(dJson.dispatches)) setDispatches(dJson.dispatches);
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAll();
    return () => {
      if (testingSound) stopAlarmSiren();
    };
  }, []);

  const handleEnablePhonePush = async () => {
    setFeedback(null);
    unlockAlarmAudio();

    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setFeedback({
        type: 'error',
        text: 'This browser does not support Web Push. On Android, open this site in Chrome (HTTPS) and try again, or use the ntfy app.'
      });
      return;
    }

    if (!status?.webPush?.publicKey) {
      setFeedback({ type: 'error', text: 'Push service key is still initializing. Tap refresh and try again.' });
      return;
    }

    setSubscribing(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setFeedback({
          type: 'error',
          text: 'Notification permission was blocked. Enable notifications for this site in your Android Chrome Site Settings.'
        });
        return;
      }

      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(status.webPush.publicKey) as BufferSource
        });
      }

      const label =
        deviceLabel.trim() ||
        (/android/i.test(navigator.userAgent) ? 'Admin Android Phone' : 'Admin Browser / Desktop');

      const res = await authFetch(
        '/api/admin/notifications/push-subscribe',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: subscription.toJSON(),
            deviceLabel: label
          })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.message || 'Could not register this device.' });
        return;
      }
      setDeviceLabel('');
      setFeedback({
        type: 'success',
        text: 'Phone/Browser alarm alerts are now ACTIVE on this device! Tap "Send Real Test Alert" to verify.'
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to enable push notifications.' });
    } finally {
      setSubscribing(false);
    }
  };

  const handleRemoveDevice = async (id: string) => {
    setFeedback(null);
    try {
      const res = await authFetch(`/api/admin/notifications/subscriptions/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'admin');
      if (res.ok) {
        setFeedback({ type: 'success', text: 'Device removed from alarm alerts.' });
        await loadAll();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Network error removing device.' });
    }
  };

  const handleToggleTestSound = () => {
    if (testingSound) {
      stopAlarmSiren();
      setTestingSound(false);
    } else {
      unlockAlarmAudio();
      startAlarmSiren();
      setTestingSound(true);
    }
  };

  const handleSendRealTest = async () => {
    setTesting(true);
    setFeedback(null);
    unlockAlarmAudio();
    try {
      const res = await authFetch(
        '/api/admin/notifications/test',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: 'Live verification of Email + Android Phone Alarm notification.' })
        },
        'admin'
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.message || 'Test dispatch failed.' });
      } else {
        const emailMsg = json.log?.channels?.email?.message || '';
        const pushMsg = json.log?.channels?.phonePush?.message || '';
        setFeedback({
          type: 'success',
          text: `Test dispatched — Email: ${emailMsg} | Phone Push: ${pushMsg}`
        });
      }
      await loadAll();
    } catch {
      setFeedback({ type: 'error', text: 'Network error dispatching test alert.' });
    } finally {
      setTesting(false);
    }
  };

  const statusBadge = (st: string) => {
    if (st === 'sent') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (st === 'failed') return 'bg-rose-50 text-rose-800 border-rose-200';
    if (st === 'logged') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-slate-50 text-slate-600 border-slate-200';
  };

  return (
    <div className="bg-white rounded-xl border border-sky-200 p-6 sm:p-8 space-y-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BellRing className="w-5 h-5 text-[#2563EB]" />
            <span>Android Phone Alarm &amp; Live Delivery Status</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Receive instant high-priority phone alerts with vibration and loud alarm sound even when the site is closed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Status</span>
        </button>
      </div>

      {/* Live Channel Readiness Badges (NO secrets exposed) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Email Server</span>
          </div>
          {status?.email.configured ? (
            <span className="text-[11px] font-bold text-emerald-700 block">
              Live ({status.email.provider.toUpperCase()}) · {status.email.recipients?.length || 1} inbox{(status.email.recipients?.length || 1) === 1 ? '' : 'es'}
            </span>
          ) : (
            <span className="text-[11px] font-bold text-amber-700 block">
              Needs RESEND / SMTP key
            </span>
          )}
        </div>

        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Smartphone className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Web Push</span>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 block">
            {status?.webPush.activeDevices || 0} device(s) active
          </span>
        </div>

        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Bell className="w-3.5 h-3.5 text-slate-600" />
            <span>FCM (Android)</span>
          </div>
          <span className={`text-[11px] font-bold block ${status?.fcm.configured ? 'text-emerald-700' : 'text-slate-500'}`}>
            {status?.fcm.configured ? `Ready (${status.fcm.activeDevices} token)` : 'Optional (Env Var)'}
          </span>
        </div>

        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Volume2 className="w-3.5 h-3.5 text-rose-600" />
            <span>ntfy Alarm App</span>
          </div>
          <span className={`text-[11px] font-bold block ${status?.ntfy.configured ? 'text-emerald-700' : 'text-slate-500'}`}>
            {status?.ntfy.configured ? 'Urgent Ring Active' : 'Optional Setup'}
          </span>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Enable Phone Push + Alarm Sound Test Controls */}
      <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={deviceLabel}
            onChange={(e) => setDeviceLabel(e.target.value)}
            placeholder="Device label (e.g. My Samsung / Tecno Phone)"
            className="flex-1 min-h-[42px] px-3.5 py-2 bg-white border border-sky-200 rounded-xl text-xs focus:border-[#2563EB] focus:outline-hidden"
          />
          <button
            type="button"
            onClick={() => void handleEnablePhonePush()}
            disabled={subscribing}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {subscribing ? <Loader2 className="w-4 h-4 animate-spin" /> : <BellRing className="w-4 h-4" />}
            <span>Enable Phone Push Alerts</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleToggleTestSound}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
              testingSound
                ? 'bg-rose-600 text-white border-rose-700 animate-pulse'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {testingSound ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-rose-600" />}
            <span>{testingSound ? 'Stop Test Alarm Sound' : 'Test Loud Alarm Sound'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSendRealTest()}
            disabled={testing}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Send Real Test Alert (Email + Phone)</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-700 leading-relaxed">
          <strong>For locked-screen continuous alarm sound on Android:</strong> Install the free <strong>ntfy</strong> app from Google Play, subscribe to a private topic name, set that exact topic in the <strong>Optional ntfy Alarm Topic</strong> field below (or <code>NTFY_TOPIC</code> on Render), and set the app&apos;s <em>Urgent notifications</em> channel sound to a loud alarm ringtone with &quot;Override Do Not Disturb&quot; enabled.
        </p>
      </div>

      {/* Connected Devices */}
      {status && status.activeSubscriptions.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Registered Alert Devices ({status.activeSubscriptions.length})
          </h4>
          <div className="space-y-2">
            {status.activeSubscriptions.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate flex items-center gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span>{sub.deviceLabel}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      {sub.channel === 'fcm' ? 'FCM' : 'Web Push'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Active since {new Date(sub.lastSeenAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveDevice(sub.id)}
                  className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer shrink-0"
                  title="Remove device"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Persistent Backend Dispatch Queue & Retry Log */}
      {dispatches.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Recent Server Dispatch &amp; Retry Audit ({dispatches.length})
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <th className="py-2 px-2.5">Ref / Applicant</th>
                  <th className="py-2 px-2.5">Service</th>
                  <th className="py-2 px-2.5">Email</th>
                  <th className="py-2 px-2.5">Phone Push</th>
                  <th className="py-2 px-2.5">Attempts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dispatches.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 whitespace-nowrap">
                      <span className="font-mono font-bold text-slate-900 block">{d.referenceNumber}</span>
                      <span className="text-slate-500">{d.applicantName}</span>
                    </td>
                    <td className="py-2 px-2.5 max-w-[160px] truncate">{d.serviceTitle}</td>
                    <td className="py-2 px-2.5">
                      <span
                        title={d.emailError || d.emailRecipient || ''}
                        className={`inline-block px-2 py-0.5 rounded border font-bold uppercase text-[10px] ${statusBadge(d.emailStatus)}`}
                      >
                        {d.emailStatus}
                      </span>
                      {d.emailError && (
                        <span className="block text-[10px] text-rose-600 max-w-[180px] truncate">{d.emailError}</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5">
                      <span
                        title={d.pushError || `${d.pushDeliveredCount} device(s)`}
                        className={`inline-block px-2 py-0.5 rounded border font-bold uppercase text-[10px] ${statusBadge(d.pushStatus)}`}
                      >
                        {d.pushStatus} {d.pushDeliveredCount > 0 ? `(${d.pushDeliveredCount})` : ''}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 font-mono text-slate-600">
                      {d.attempts}/{d.maxAttempts}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
