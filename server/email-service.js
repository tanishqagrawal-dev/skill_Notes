const { Resend } = require('resend');

const EMAIL_FROM_SUPPORT = process.env.EMAIL_FROM_SUPPORT || 'SKiL MATRiX Support <support@skilmatrix.site>';
const EMAIL_FROM_TEAM = process.env.EMAIL_FROM_TEAM || 'Team SKiL MATRiX <team@skilmatrix.site>';
const EMAIL_FROM_NOREPLY = process.env.EMAIL_FROM_NOREPLY || 'SKiL MATRiX <noreply@skilmatrix.site>';
const EMAIL_SUPPORT_INBOX = process.env.EMAIL_SUPPORT_INBOX || 'support@skilmatrix.site';

let resendClient = null;
function getResendClient() {
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!apiKey) return null;
    if (!resendClient) {
        resendClient = new Resend(apiKey);
    }
    return resendClient;
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isValidEmail(email) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Simple in-memory per-IP rate limiter to protect Resend free-tier quota.
 */
const rateLimitStore = new Map();
function checkEmailRateLimit(ip, maxRequests = 10, windowMs = 15 * 60 * 1000) {
    const key = ip || 'unknown';
    const now = Date.now();
    const entry = rateLimitStore.get(key);
    if (!entry || now > entry.resetAt) {
        rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
        return true;
    }
    if (entry.count >= maxRequests) {
        return false;
    }
    entry.count += 1;
    return true;
}

function wrapEmailLayout(title, bodyHtml) {
    return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#030508;font-family:'Segoe UI',Arial,sans-serif;color:#e2e8f0;">
  <div style="max-width:600px;margin:24px auto;background:#0b0e17;border:1px solid rgba(255,255,255,0.1);border-radius:16px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 100%);padding:24px 28px;border-bottom:1px solid rgba(255,255,255,0.08);">
      <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#38bdf8;font-weight:700;">SKiL MATRiX Notes</div>
      <h1 style="margin:6px 0 0;font-size:20px;color:#ffffff;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:28px;line-height:1.6;font-size:14px;color:#cbd5e1;">
      ${bodyHtml}
    </div>
    <div style="padding:18px 28px;background:#06080e;border-top:1px solid rgba(255,255,255,0.06);font-size:12px;color:#64748b;text-align:center;">
      SKiL MATRiX Notes • <a href="https://skilmatrix.site" style="color:#38bdf8;text-decoration:none;">skilmatrix.site</a> •
      <a href="mailto:support@skilmatrix.site" style="color:#38bdf8;text-decoration:none;">support@skilmatrix.site</a>
    </div>
  </div>
</body>
</html>`.trim();
}

async function sendContactEmails({ name, email, subject, message, ticketID, college }) {
    const resend = getResendClient();
    if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeSubject = escapeHtml(subject);
    const safeTicket = escapeHtml(ticketID);
    const safeCollege = escapeHtml(college || 'N/A');
    const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');

    const supportHtml = wrapEmailLayout(`New Support Ticket #${ticketID}`, `
      <p><strong>From:</strong> ${safeName} (${safeEmail})</p>
      <p><strong>Category:</strong> ${safeSubject}</p>
      <p><strong>College/Sem:</strong> ${safeCollege}</p>
      <div style="margin:16px 0;padding:16px;background:#111827;border-left:3px solid #38bdf8;border-radius:8px;color:#f8fafc;">
        ${safeMessage}
      </div>
      <p style="font-size:12px;color:#94a3b8;">Hit <strong>Reply</strong> in your inbox to respond directly to ${safeEmail}.</p>
    `);

    const userHtml = wrapEmailLayout(`Ticket #${ticketID} Received`, `
      <p>Hi ${safeName},</p>
      <p>We received your message regarding <strong>${safeSubject}</strong>. Our team will get back to you within 24 hours.</p>
      <div style="margin:16px 0;padding:14px;background:#111827;border-radius:8px;border:1px solid rgba(255,255,255,0.08);">
        <div style="font-size:12px;color:#94a3b8;">Ticket ID</div>
        <div style="font-size:16px;font-weight:700;color:#38bdf8;">#${safeTicket}</div>
      </div>
      <p>Thanks for being part of SKiL MATRiX Notes!</p>
    `);

    const [adminRes, userRes] = await Promise.allSettled([
        resend.emails.send({
            from: EMAIL_FROM_SUPPORT,
            to: [EMAIL_SUPPORT_INBOX],
            replyTo: email.trim(),
            subject: `[${ticketID}] ${subject} — ${name}`,
            html: supportHtml
        }),
        resend.emails.send({
            from: EMAIL_FROM_SUPPORT,
            to: [email.trim()],
            subject: `We received your request [#${ticketID}] | SKiL MATRiX`,
            html: userHtml
        })
    ]);

    if (adminRes.status === 'rejected' && userRes.status === 'rejected') {
        throw adminRes.reason || userRes.reason;
    }

    return {
        adminId: adminRes.status === 'fulfilled' ? adminRes.value?.data?.id : null,
        userId: userRes.status === 'fulfilled' ? userRes.value?.data?.id : null
    };
}

async function sendWelcomeEmail({ name, email, isFirstTime = true }) {
    const resend = getResendClient();
    if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

    const safeName = escapeHtml(name || 'Scholar');
    const title = isFirstTime ? 'Welcome to SKiL MATRiX Notes!' : 'Welcome Back to SKiL MATRiX!';
    const intro = isFirstTime
        ? 'Your account is ready. Access verified engineering notes, PYQs, Attendance Pro, CGPA Analyzer, and AI study tools—all in one place.'
        : 'Great to see you back! Your dashboard, saved notes, and study tools are synced and ready.';

    const html = wrapEmailLayout(title, `
      <p>Hi ${safeName},</p>
      <p>${intro}</p>
      <div style="margin:22px 0;text-align:center;">
        <a href="https://skilmatrix.site/pages/dashboard.html" style="display:inline-block;padding:12px 24px;background:#38bdf8;color:#030508;font-weight:700;text-decoration:none;border-radius:10px;">
          Open Your Dashboard
        </a>
      </div>
      <p style="font-size:13px;color:#94a3b8;">Need help? Just reply to <a href="mailto:support@skilmatrix.site" style="color:#38bdf8;">support@skilmatrix.site</a>.</p>
    `);

    const { data, error } = await resend.emails.send({
        from: EMAIL_FROM_TEAM,
        to: [email.trim()],
        replyTo: EMAIL_SUPPORT_INBOX,
        subject: isFirstTime ? 'Welcome to SKiL MATRiX Notes 🚀' : 'Welcome Back to SKiL MATRiX 👋',
        html
    });

    if (error) throw new Error(error.message || 'Resend failed to send welcome email');
    return data;
}

async function sendWeeklyReportEmail({ name, email, attendance, attended, missed, target, subjectsHtml, aiSuggestion }) {
    const resend = getResendClient();
    if (!resend) throw new Error('RESEND_API_KEY is not configured on the server.');

    const safeName = escapeHtml(name || 'Scholar');
    const safeAttendance = escapeHtml(attendance ?? '0');
    const safeAttended = escapeHtml(attended ?? 0);
    const safeMissed = escapeHtml(missed ?? 0);
    const safeTarget = escapeHtml(target ?? 75);
    const safeSuggestion = escapeHtml(aiSuggestion || 'Keep maintaining your consistency.');

    const html = wrapEmailLayout('Your Weekly Attendance Report', `
      <p>Hi ${safeName},</p>
      <p>Here is your weekly Attendance Pro summary:</p>
      <div style="display:flex;gap:12px;margin:16px 0;padding:16px;background:#111827;border-radius:12px;border:1px solid rgba(255,255,255,0.08);">
        <div><strong style="font-size:22px;color:#38bdf8;">${safeAttendance}%</strong><br><span style="font-size:12px;color:#94a3b8;">Overall (Target: ${safeTarget}%)</span></div>
        <div style="margin-left:auto;text-align:right;font-size:13px;">
          ✅ Attended: <strong>${safeAttended}</strong><br>
          ❌ Missed: <strong>${safeMissed}</strong>
        </div>
      </div>
      <div style="margin:16px 0;">${subjectsHtml || ''}</div>
      <div style="margin:16px 0;padding:12px 14px;background:#0f172a;border-left:3px solid #4af6c3;border-radius:8px;font-size:13px;">
        <strong>AI Insight:</strong> ${safeSuggestion}
      </div>
      <div style="margin-top:20px;text-align:center;">
        <a href="https://skilmatrix.site/pages/dashboard.html" style="display:inline-block;padding:10px 20px;background:#38bdf8;color:#030508;font-weight:700;text-decoration:none;border-radius:8px;">
          View Attendance Pro
        </a>
      </div>
    `);

    const { data, error } = await resend.emails.send({
        from: EMAIL_FROM_NOREPLY,
        to: [email.trim()],
        subject: `Weekly Attendance Report: ${safeAttendance}% | SKiL MATRiX`,
        html
    });

    if (error) throw new Error(error.message || 'Resend failed to send weekly report');
    return data;
}

module.exports = {
    isValidEmail,
    checkEmailRateLimit,
    sendContactEmails,
    sendWelcomeEmail,
    sendWeeklyReportEmail
};
