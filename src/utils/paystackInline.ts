/**
 * Loads Paystack Inline JS (v2 first for accessCode resumeTransaction, with v1 fallback)
 * so customers complete payments inside an in-page modal without leaving the website.
 */

function loadScript(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if ((existing as HTMLScriptElement).dataset.loaded === 'true') {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve(true);
    };
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface OpenPaystackInlineParams {
  accessCode?: string;
  publicKey?: string;
  email: string;
  amountKobo: number;
  reference: string;
  onSuccess: (reference: string) => void;
  onClose: () => void;
}

/**
 * Opens Paystack Inline modal directly over the current page.
 * Returns true if the modal opened successfully, false if caller should fall back.
 */
export async function openPaystackInline(params: OpenPaystackInlineParams): Promise<boolean> {
  const win = window as any;

  // 1. Prefer Paystack Inline v2 resumeTransaction(accessCode) — works even without public key
  if (params.accessCode) {
    const v2Loaded = Boolean(win.PaystackPop?.prototype?.resumeTransaction || (win.PaystackPop && typeof win.PaystackPop === 'function'))
      ? true
      : await loadScript('https://js.paystack.co/v2/inline.js');

    if (v2Loaded && win.PaystackPop) {
      try {
        const popup = typeof win.PaystackPop === 'function' ? new win.PaystackPop() : null;
        if (popup && typeof popup.resumeTransaction === 'function') {
          popup.resumeTransaction(params.accessCode, {
            onSuccess: (transaction: any) => {
              params.onSuccess(transaction?.reference || params.reference);
            },
            onCancel: () => {
              params.onClose();
            }
          });
          return true;
        }
      } catch {
        // Fall through to v1 setup
      }
    }
  }

  // 2. Fallback to Paystack Inline v1 setup({ key, ... })
  if (params.publicKey) {
    const v1Loaded = Boolean(win.PaystackPop?.setup)
      ? true
      : await loadScript('https://js.paystack.co/v1/inline.js');

    if (v1Loaded && win.PaystackPop && typeof win.PaystackPop.setup === 'function') {
      try {
        const handler = win.PaystackPop.setup({
          key: params.publicKey,
          email: params.email,
          amount: params.amountKobo,
          ref: params.reference,
          currency: 'NGN',
          callback: (resp: any) => {
            params.onSuccess(resp?.reference || params.reference);
          },
          onClose: () => {
            params.onClose();
          }
        });
        handler.openIframe();
        return true;
      } catch {
        return false;
      }
    }
  }

  return false;
}
