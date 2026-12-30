import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type {
  WelcomeNoticeContent,
  WelcomeNoticeDismissalState
} from '../types/welcomeNotice.ts';
import {
  WELCOME_NOTICE_STORAGE_KEY,
  shouldShowWelcomeNotice
} from '../utils/welcomeNotice.ts';
import { WelcomeNoticeOverlay } from './WelcomeNoticeOverlay.tsx';

function readDismissalState(): WelcomeNoticeDismissalState | null {
  try {
    const raw = window.localStorage.getItem(WELCOME_NOTICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.dismissedVersion === 'number') {
      return {
        dismissedAt: typeof parsed.dismissedAt === 'string' ? parsed.dismissedAt : '',
        dismissedVersion: parsed.dismissedVersion
      };
    }
  } catch {
    // Ignore storage read errors in restricted browsers
  }
  return null;
}

function saveDismissalState(version: number): void {
  try {
    const payload: WelcomeNoticeDismissalState = {
      dismissedAt: new Date().toISOString(),
      dismissedVersion: version
    };
    window.localStorage.setItem(WELCOME_NOTICE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export const WelcomeNoticeGate: React.FC = () => {
  const { activeTab } = useApp();
  const [notice, setNotice] = useState<WelcomeNoticeContent | null>(null);
  const [publishedVersion, setPublishedVersion] = useState<number>(1);
  const [visible, setVisible] = useState(false);
  const [dismissedThisVisit, setDismissedThisVisit] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadPublicNotice = async () => {
      try {
        const res = await fetch('/api/welcome-notice/public', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled || !json?.success) return;

        const enabled = Boolean(json.enabled && json.notice);
        const version = Number(json.publishedVersion || 1);
        const content = json.notice as WelcomeNoticeContent | null;

        if (!enabled || !content) {
          setNotice(null);
          setVisible(false);
          return;
        }

        const dismissed = readDismissalState();
        const shouldOpen = shouldShowWelcomeNotice(enabled, content.displayFrequency, version, dismissed);

        setNotice(content);
        setPublishedVersion(version);
        if (shouldOpen) {
          setVisible(true);
        }
      } catch {
        // Fail open silently so visitors can always access the website
      }
    };

    loadPublicNotice();
    return () => {
      cancelled = true;
    };
  }, []);

  // When set to "every_visit", re-show if the user leaves the browser / phone times out and returns later
  useEffect(() => {
    if (!notice || !notice.enabled || notice.displayFrequency !== 'every_visit') return;
    let hiddenAt: number | null = null;
    const RETURN_TIMEOUT_MS = 90 * 1000;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (document.visibilityState === 'visible' && hiddenAt !== null) {
        const awayMs = Date.now() - hiddenAt;
        hiddenAt = null;
        if (awayMs >= RETURN_TIMEOUT_MS) {
          setDismissedThisVisit(false);
          setVisible(true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [notice]);

  const handleDismiss = () => {
    setVisible(false);
    setDismissedThisVisit(true);
    if (notice && (notice.displayFrequency === 'once_per_device' || notice.displayFrequency === 'once_per_version')) {
      saveDismissalState(publishedVersion);
    }
  };

  // Never block the admin login screen or authenticated admin dashboard
  if (activeTab === 'admin') {
    return null;
  }

  if (!visible || dismissedThisVisit || !notice) {
    return null;
  }

  return (
    <WelcomeNoticeOverlay
      notice={notice}
      publishedVersion={publishedVersion}
      onDismiss={handleDismiss}
    />
  );
};
