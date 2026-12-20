export interface EmailBrandingConfig {
  brandName: string;
  brandSlogan: string;
  senderName: string;
  senderEmail: string;
  replyToEmail: string;
  supportEmail: string;
  supportPhone: string;
  address: string;
  publicAppUrl: string;
  logoUrl: string;
  resetLinkExpiryMinutes: number;
}

export const DEFAULT_EMAIL_BRANDING: EmailBrandingConfig = {
  brandName: 'MNX Digital Team Solutions',
  brandSlogan: 'Verified Digital & Academic Document Solutions',
  senderName: 'MenMex Digital Solution Team',
  senderEmail: '',
  replyToEmail: '',
  supportEmail: 'idrismohamed2521@gmail.com',
  supportPhone: '',
  address: 'Nigeria',
  publicAppUrl: 'http://localhost:3000',
  logoUrl: 'http://localhost:3000/api/brand/logo',
  resetLinkExpiryMinutes: 30
};

export function escapeEmailHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeEmailUrl(raw: string | undefined | null): string {
  const value = String(raw || '').trim();
  if (!value) return '#';
  if (/^https?:\/\//i.test(value)) return value;
  return '#';
}

export interface EmailDetailRow {
  label: string;
  value: string;
  highlight?: boolean;
  monospace?: boolean;
}

export interface EmailActionButton {
  label: string;
  url: string;
  variant?: 'primary' | 'success' | 'navy';
}

export interface BrandedEmailOptions {
  branding: EmailBrandingConfig;
  preheader: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  greetingName?: string;
  introParagraphs: string[];
  badgeText?: string;
  badgeTone?: 'blue' | 'green' | 'amber' | 'navy';
  detailRows?: EmailDetailRow[];
  callout?: {
    title?: string;
    body: string;
    tone?: 'blue' | 'amber' | 'green' | 'slate';
  };
  buttons?: EmailActionButton[];
  fallbackUrl?: {
    label: string;
    url: string;
  };
  securityNote?: string;
  footerReason?: string;
}

const BADGE_STYLES: Record<string, { bg: string; border: string; text: string }> = {
  blue: { bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8' },
  green: { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857' },
  amber: { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309' },
  navy: { bg: '#F1F5F9', border: '#CBD5E1', text: '#0F172A' }
};

const CALLOUT_STYLES: Record<string, { bg: string; border: string; title: string; text: string }> = {
  blue: { bg: '#EFF6FF', border: '#2563EB', title: '#1E3A8A', text: '#1E293B' },
  amber: { bg: '#FFFBEB', border: '#D97706', title: '#92400E', text: '#451A03' },
  green: { bg: '#ECFDF5', border: '#059669', title: '#065F46', text: '#064E3B' },
  slate: { bg: '#F8FAFC', border: '#64748B', title: '#0F172A', text: '#334155' }
};

const BUTTON_BG: Record<string, string> = {
  primary: '#2563EB',
  success: '#059669',
  navy: '#0B1F3A'
};

/**
 * Renders a fixed-width 600px, email-client-safe HTML email matching the
 * MenMex Digital Solution Team / MNX brand colors (#0B1F3A, #2563EB, #0EA5E9, #EFF6FF).
 */
export function renderBrandedEmailHtml(opts: BrandedEmailOptions): string {
  const b = opts.branding;
  const safeBrand = escapeEmailHtml(b.senderName || b.brandName);
  const safeLogo = sanitizeEmailUrl(b.logoUrl);
  const safeSiteUrl = sanitizeEmailUrl(b.publicAppUrl);
  const safeYear = new Date().getFullYear();

  const badge = opts.badgeText
    ? (() => {
        const s = BADGE_STYLES[opts.badgeTone || 'blue'];
        return `
          <tr>
            <td style="padding: 0 0 12px 0;">
              <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${s.bg};border:1px solid ${s.border};color:${s.text};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
                ${escapeEmailHtml(opts.badgeText)}
              </span>
            </td>
          </tr>`;
      })()
    : '';

  const introHtml = opts.introParagraphs
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.65;color:#334155;">${p}</p>`
    )
    .join('');

  const detailTableHtml =
    opts.detailRows && opts.detailRows.length > 0
      ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:separate;border-spacing:0;margin:18px 0;background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
          ${opts.detailRows
            .map((row, idx) => {
              const borderTop = idx === 0 ? '' : 'border-top:1px solid #E2E8F0;';
              const valColor = row.highlight ? '#1D4ED8' : '#0F172A';
              const fontFam = row.monospace
                ? `'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace`
                : `Arial,Helvetica,sans-serif`;
              return `
                <tr>
                  <td style="width:38%;padding:10px 14px;${borderTop}font-size:12px;font-weight:700;color:#475569;vertical-align:top;line-height:1.5;">
                    ${escapeEmailHtml(row.label)}
                  </td>
                  <td style="width:62%;padding:10px 14px;${borderTop}font-size:13px;font-weight:700;color:${valColor};font-family:${fontFam};vertical-align:top;line-height:1.5;word-break:break-word;">
                    ${escapeEmailHtml(row.value)}
                  </td>
                </tr>`;
            })
            .join('')}
        </table>`
      : '';

  const calloutHtml = opts.callout
    ? (() => {
        const s = CALLOUT_STYLES[opts.callout.tone || 'blue'];
        return `
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:18px 0;">
            <tr>
              <td style="background-color:${s.bg};border-left:4px solid ${s.border};border-radius:0 8px 8px 0;padding:13px 16px;">
                ${
                  opts.callout.title
                    ? `<div style="font-size:12px;font-weight:700;color:${s.title};margin-bottom:4px;text-transform:uppercase;letter-spacing:0.4px;">${escapeEmailHtml(opts.callout.title)}</div>`
                    : ''
                }
                <div style="font-size:13px;line-height:1.6;color:${s.text};">${opts.callout.body}</div>
              </td>
            </tr>
          </table>`;
      })()
    : '';

  const buttonsHtml =
    opts.buttons && opts.buttons.length > 0
      ? `
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 18px 0;">
          <tr>
            ${opts.buttons
              .map((btn, idx) => {
                const bg = BUTTON_BG[btn.variant || 'primary'];
                const safeHref = sanitizeEmailUrl(btn.url);
                const padLeft = idx === 0 ? '0' : '10px';
                return `
                  <td style="padding-left:${padLeft};padding-bottom:8px;">
                    <a href="${escapeEmailHtml(safeHref)}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;background-color:${bg};color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;line-height:1;text-decoration:none;padding:14px 24px;border-radius:10px;border:1px solid ${bg};">
                      ${escapeEmailHtml(btn.label)}
                    </a>
                  </td>`;
              })
              .join('')}
          </tr>
        </table>`
      : '';

  const fallbackHtml = opts.fallbackUrl
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:16px 0 0 0;">
        <tr>
          <td style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:12px 14px;">
            <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:4px;">${escapeEmailHtml(opts.fallbackUrl.label)}</div>
            <div style="font-size:11px;line-height:1.5;color:#2563EB;word-break:break-all;font-family:'SFMono-Regular',Consolas,Menlo,monospace;">
              ${escapeEmailHtml(sanitizeEmailUrl(opts.fallbackUrl.url))}
            </div>
          </td>
        </tr>
      </table>`
    : '';

  const securityHtml = opts.securityNote
    ? `
      <p style="margin:18px 0 0 0;padding-top:14px;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.6;color:#64748B;">
        ${opts.securityNote}
      </p>`
    : '';

  const contactBits = [
    b.supportEmail ? escapeEmailHtml(b.supportEmail) : '',
    b.supportPhone ? escapeEmailHtml(b.supportPhone) : '',
    b.address ? escapeEmailHtml(b.address) : ''
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>${escapeEmailHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#EFF6FF;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
  <!-- Preheader (hidden preview snippet in inbox) -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">
    ${escapeEmailHtml(opts.preheader)}
  </div>

  <!-- Outer wrapper -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#EFF6FF;margin:0;padding:24px 12px;">
    <tr>
      <td align="center" valign="top">
        <!-- Fixed-width 600px email container -->
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background-color:#FFFFFF;border:1px solid #DBEAFE;border-radius:16px;overflow:hidden;box-shadow:0 4px 18px rgba(11,31,58,0.06);">
          <!-- Top Brand Accent Bar -->
          <tr>
            <td style="height:5px;line-height:5px;font-size:0;background-color:#2563EB;background:linear-gradient(90deg,#0B1F3A 0%,#2563EB 55%,#0EA5E9 100%);">&nbsp;</td>
          </tr>

          <!-- Clean White Logo Header (matches MNX logo cleanly with zero awkward box) -->
          <tr>
            <td style="padding:20px 32px;background-color:#FFFFFF;border-bottom:1px solid #E2E8F0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
                <tr>
                  <td align="left" valign="middle" style="width:68%;">
                    <a href="${escapeEmailHtml(safeSiteUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-block;">
                      ${
                        safeLogo !== '#'
                          ? `<img src="${escapeEmailHtml(safeLogo)}" alt="${safeBrand}" width="118" style="display:block;width:118px;max-width:118px;height:auto;border:0;outline:none;" />`
                          : `<span style="font-size:18px;font-weight:800;color:#0B1F3A;letter-spacing:-0.4px;">${safeBrand}</span>`
                      }
                    </a>
                  </td>
                  <td align="right" valign="middle" style="width:32%;font-size:10px;font-weight:700;letter-spacing:0.8px;color:#2563EB;text-transform:uppercase;line-height:1.4;">
                    ${escapeEmailHtml(opts.eyebrow)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Executive Hero Strip -->
          <tr>
            <td style="padding:24px 32px 18px 32px;background-color:#0B1F3A;">
              <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:800;color:#FFFFFF;letter-spacing:-0.2px;">
                ${escapeEmailHtml(opts.title)}
              </h1>
              ${
                opts.subtitle
                  ? `<p style="margin:6px 0 0 0;font-size:13px;line-height:1.5;color:#BFDBFE;">${escapeEmailHtml(opts.subtitle)}</p>`
                  : ''
              }
            </td>
          </tr>

          <!-- Main Body Card -->
          <tr>
            <td style="padding:26px 32px 24px 32px;background-color:#FFFFFF;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
                ${badge}
                <tr>
                  <td style="padding:0;">
                    ${
                      opts.greetingName
                        ? `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.5;color:#0F172A;">Hello <strong>${escapeEmailHtml(opts.greetingName)}</strong>,</p>`
                        : ''
                    }
                    ${introHtml}
                    ${detailTableHtml}
                    ${calloutHtml}
                    ${buttonsHtml}
                    ${fallbackHtml}
                    ${securityHtml}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px 22px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;text-align:center;">
              <div style="font-size:12px;font-weight:700;color:#0B1F3A;">${safeBrand}</div>
              <div style="font-size:11px;color:#64748B;margin-top:3px;">${escapeEmailHtml(b.brandSlogan)}</div>
              ${
                contactBits.length > 0
                  ? `<div style="font-size:11px;color:#64748B;margin-top:8px;">${contactBits.join(' &nbsp;&middot;&nbsp; ')}</div>`
                  : ''
              }
              ${
                opts.footerReason
                  ? `<div style="font-size:11px;color:#94A3B8;margin-top:8px;line-height:1.5;">${escapeEmailHtml(opts.footerReason)}</div>`
                  : ''
              }
              <div style="font-size:10px;color:#94A3B8;margin-top:10px;">
                &copy; ${safeYear} ${safeBrand}. All rights reserved.
                ${
                  safeSiteUrl !== '#'
                    ? ` &nbsp;&middot;&nbsp; <a href="${escapeEmailHtml(safeSiteUrl)}" style="color:#2563EB;text-decoration:none;font-weight:600;">Visit Website</a>`
                    : ''
                }
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
