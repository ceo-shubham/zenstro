/**
 * Cloudflare Pages Function: /api/send-email
 * Sends custom emails and client replies directly from the Admin Panel via Resend API.
 * Supports sending from:
 * - ceo@zenstro.space, contact@zenstro.space, admin@zenstro.space, support@zenstro.space, help@zenstro.space
 * - ceo@zenstro.in, contact@zenstro.in, admin@zenstro.in, support@zenstro.in, help@zenstro.in (ceo.shubhampathak@gmail.com only)
 */

const SOLE_OWNER_EMAIL = 'ceo.shubhampathak@gmail.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Zenstro-User',
  'Content-Type': 'application/json'
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const data = await request.json();
    const to = String(data.to || '').trim();
    const from = String(data.from || 'ZENSTRO CEO <ceo@zenstro.space>').trim();
    const subject = String(data.subject || '').trim();
    const message = String(data.message || '').trim();
    const inquiryId = data.inquiryId ? String(data.inquiryId).trim() : null;
    const requesterEmail = String(request.headers.get('X-Zenstro-User') || data.requesterEmail || '').trim().toLowerCase();

    if (!to || !subject || !message) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: to, subject, or message.' }),
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const isInDomain = from.toLowerCase().includes('zenstro.in');
    if (isInDomain && requesterEmail !== SOLE_OWNER_EMAIL) {
      return new Response(
        JSON.stringify({ error: 'Forbidden: Only ceo.shubhampathak@gmail.com is authorized to send from zenstro.in.' }),
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const brandDomain = isInDomain ? 'zenstro.in' : 'zenstro.space';
    const dpClientId = isInDomain ? 'zenstro-in' : 'zenstro';
    let senderDpUrl = 'https://zenstro.space/logo.png';
    if (env && env.ZENSTRO_KV) {
      try {
        const rawDp = await env.ZENSTRO_KV.get(`client_${dpClientId}_dp`);
        if (rawDp) {
          const parsedDp = JSON.parse(rawDp);
          if (parsedDp && (parsedDp.dataUrl || parsedDp.url)) {
            senderDpUrl = `https://zenstro.space/api/client-hub?action=dp&client=${encodeURIComponent(dpClientId)}&v=${encodeURIComponent(parsedDp.updatedAt || '1')}`;
          }
        }
      } catch (e) {}
    }

    const fromDisplayName = (from.match(/^([^<]+)</)?.[1] || 'ZENSTRO').trim();
    const fromEmailOnly = (from.match(/<([^>]+)>/)?.[1] || from).trim();
    const resendApiKey = (env && env.RESEND_API_KEY) || '';

    // Build crisp light-theme HTML and Plain Text payload with visible Sender DP & corporate signature
    const formattedHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="color-scheme" content="light">
        <meta name="supported-color-schemes" content="light">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="margin:0; padding:24px 16px; background:#ffffff; background-color:#ffffff; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif; color:#1f2937;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:640px; margin:0 auto; background:#ffffff; background-color:#ffffff; border:1px solid #e5e7eb; border-radius:10px; overflow:hidden;">
          <tr>
            <td style="padding:16px 28px; background:#ffffff; background-color:#ffffff; border-bottom:1px solid #f1f5f9;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td width="44" valign="middle" style="padding-right:12px;">
                    <img src="${senderDpUrl}" alt="${escapeHtml(fromDisplayName)}" width="40" height="40" style="display:block; width:40px; height:40px; border-radius:50%; object-fit:cover; background:#ffffff; border:1px solid #e5e7eb;" />
                  </td>
                  <td valign="middle">
                    <div style="font-size:14px; font-weight:700; color:#111827; line-height:1.3;">${escapeHtml(fromDisplayName)}</div>
                    <div style="font-size:12px; color:#4b5563; line-height:1.4;">&lt;${escapeHtml(fromEmailOnly)}&gt; &bull; ${escapeHtml(brandDomain)}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 24px; background:#ffffff; background-color:#ffffff; color:#111827; font-size:15px; line-height:1.7; white-space:pre-wrap; word-break:break-word;">
${escapeHtml(message)}
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb; background-color:#f9fafb; padding:20px 28px; border-top:1px solid #e5e7eb;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td width="50" valign="middle" style="padding-right:14px;">
                    <img src="${senderDpUrl}" alt="ZENSTRO Profile" width="46" height="46" style="display:block; width:46px; height:46px; border-radius:50%; object-fit:cover; background:#ffffff; border:1px solid #e5e7eb;" />
                  </td>
                  <td valign="middle">
                    <div style="font-size:14px; font-weight:700; color:#111827; letter-spacing:-0.01em;">ZENSTRO Technology Studio</div>
                    <div style="font-size:12px; color:#4b5563; margin-top:2px; line-height:1.5;">
                      <span style="white-space:nowrap;">Official Client Communications</span>
                      <span style="color:#9ca3af; margin:0 4px;">&bull;</span>
                      <span style="white-space:nowrap;">Website:&nbsp;<strong><a href="https://${brandDomain}" style="color:#0b57d0; text-decoration:none;">${brandDomain}</a></strong></span>
                    </div>
                    <div style="font-size:12px; margin-top:4px; line-height:1.5;">
                      <span style="white-space:nowrap;"><a href="mailto:ceo@${brandDomain}" style="color:#0b57d0; text-decoration:none;">ceo@${brandDomain}</a></span>
                      <span style="color:#d1d5db; margin:0 5px;">&bull;</span>
                      <span style="white-space:nowrap;"><a href="mailto:support@${brandDomain}" style="color:#0b57d0; text-decoration:none;">support@${brandDomain}</a></span>
                    </div>
                  </td>
                </tr>
              </table>
              <div style="margin-top:14px; padding-top:12px; border-top:1px solid #e5e7eb; font-size:11px; color:#9ca3af; line-height:1.4;">
                <span style="white-space:nowrap;">7-Day MVP Delivery Guarantee</span> &bull; <span style="white-space:nowrap;">Milestone-Driven Escrow (30/30/40)</span> &bull; <span style="white-space:nowrap;">Confidential Communication</span>
              </div>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: from,
        to: [to],
        subject: subject,
        text: message,
        html: formattedHtml
      })
    });

    const resData = await resendRes.json();

    if (!resendRes.ok) {
      return new Response(
        JSON.stringify({ error: resData.message || 'Resend API dispatch failed', details: resData }),
        { status: resendRes.status, headers: CORS_HEADERS }
      );
    }

    const sentRecord = {
      id: 'sent_' + (resData.id || Date.now()),
      to: to,
      from: from,
      domain: brandDomain,
      subject: subject,
      message: message,
      inquiryId: inquiryId,
      emailId: resData.id,
      sentAt: new Date().toISOString()
    };

    // If Cloudflare KV is bound, record the sent email and update inquiry status
    if (env && env.ZENSTRO_KV) {
      try {
        // 1. Save to sent outbox with deduplication
        const rawSent = await env.ZENSTRO_KV.get('zenstro_sent_emails');
        let sentList = rawSent ? JSON.parse(rawSent) : [];
        sentList = sentList.filter(s => s.emailId !== resData.id && s.id !== sentRecord.id);
        sentList.unshift(sentRecord);
        if (sentList.length > 500) sentList = sentList.slice(0, 500);
        await env.ZENSTRO_KV.put('zenstro_sent_emails', JSON.stringify(sentList));

        // 1b. Also mirror into client outbox (zenstro or zenstro-in)
        const outboxKey = isInDomain ? 'client_zenstro-in_outbox' : 'client_zenstro_outbox';
        const rawClientOut = await env.ZENSTRO_KV.get(outboxKey);
        let clientOutList = rawClientOut ? JSON.parse(rawClientOut) : [];
        clientOutList = clientOutList.filter(s => s.emailId !== resData.id && s.id !== sentRecord.id);
        clientOutList.unshift(sentRecord);
        if (clientOutList.length > 300) clientOutList = clientOutList.slice(0, 300);
        await env.ZENSTRO_KV.put(outboxKey, JSON.stringify(clientOutList));

        // 2. If this was a reply to an existing inquiry, update inquiry to replied
        if (inquiryId) {
          const rawInq = await env.ZENSTRO_KV.get('zenstro_inquiries');
          if (rawInq) {
            let inqList = JSON.parse(rawInq);
            inqList = inqList.map(item => {
              if (item.id === inquiryId) {
                const replies = item.replies || [];
                replies.push(sentRecord);
                return Object.assign({}, item, { status: 'replied', replies: replies });
              }
              return item;
            });
            await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(inqList));
          }
        }
      } catch (kvErr) {
        console.warn('KV update error during send-email:', kvErr);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        emailId: resData.id,
        sentRecord: sentRecord
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
