/**
 * Cloudflare Pages Function: /api/inquiries
 * Reads and updates inquiries, received emails, sent outbox, and delete bin (trash) stored in Cloudflare KV (ZENSTRO_KV)
 */

const SOLE_OWNER_EMAIL = 'ceo.shubhampathak@gmail.com';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Zenstro-User',
  'Content-Type': 'application/json'
};

function isSoleOwner(email) {
  return String(email || '').trim().toLowerCase() === SOLE_OWNER_EMAIL;
}

function isExactZenstroIn(str) {
  const s = String(str || '').trim().toLowerCase();
  return s === 'zenstro.in' || s === 'mail.zenstro.in' || /@(?:mail\.)?zenstro\.in(?:\b|>|$)/.test(s);
}

function isZenstroInItem(item) {
  if (!item) return false;
  const toStr = Array.isArray(item.to) ? item.to.join(',') : (item.to || '');
  return [toStr, item.recipientInbox, item.from, item.domain].some(isExactZenstroIn);
}

function filterItemsForRequester(items, requesterEmail) {
  if (!Array.isArray(items)) return [];
  if (isSoleOwner(requesterEmail)) return items;
  return items.filter(item => !isZenstroInItem(item));
}

const FAKE_PATTERNS = [
  'techscale.io',
  'venturescale.co',
  'novaaistudio.com',
  'example.com',
  'test.com',
  'sample.com',
  'acme.com',
  'mailinator.com',
  'Rajesh Sharma',
  'David Miller',
  'Emily Vance'
];

function isFakeItem(item) {
  if (!item) return false;
  const str = JSON.stringify(item).toLowerCase();
  return FAKE_PATTERNS.some(pat => str.includes(pat.toLowerCase()));
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const requesterEmail = (request.headers.get('X-Zenstro-User') || url.searchParams.get('user') || '').trim().toLowerCase();

  if (!env || !env.ZENSTRO_KV) {
    return new Response(
      JSON.stringify({
        inquiries: [],
        receivedEmails: [],
        sentEmails: [],
        trash: [],
        storage: 'local_fallback',
        message: 'Cloudflare KV (ZENSTRO_KV) not yet bound. Inquiries will use browser local storage.'
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  try {
    const raw = await env.ZENSTRO_KV.get('zenstro_inquiries');
    let list = raw ? JSON.parse(raw) : [];

    const rawRec = await env.ZENSTRO_KV.get('zenstro_received_emails');
    let recList = rawRec ? JSON.parse(rawRec) : [];

    const rawSent = await env.ZENSTRO_KV.get('zenstro_sent_emails');
    let sentList = rawSent ? JSON.parse(rawSent) : [];

    const rawTrash = await env.ZENSTRO_KV.get('zenstro_trash');
    let trashList = rawTrash ? JSON.parse(rawTrash) : [];

    // Merge any received emails into inquiries if not already present
    const seenInq = new Set(list.map(i => i.emailId || i.id));
    for (const r of recList) {
      const key = r.emailId || r.id;
      if (!seenInq.has(key)) {
        seenInq.add(key);
        list.unshift(r);
      }
    }

    // Deduplicate sent emails by unique Resend ID or record ID
    const seenSent = new Set();
    const dedupedSent = [];
    for (const s of sentList) {
      if (!s) continue;
      const key = s.emailId ? ('resend_' + s.emailId) : ('id_' + s.id);
      if (!seenSent.has(key)) {
        seenSent.add(key);
        dedupedSent.push(s);
      }
    }
    if (dedupedSent.length !== sentList.length) {
      try {
        await env.ZENSTRO_KV.put('zenstro_sent_emails', JSON.stringify(dedupedSent));
      } catch (e) {}
    }

    return new Response(
      JSON.stringify({
        inquiries: filterItemsForRequester(list, requesterEmail),
        receivedEmails: filterItemsForRequester(recList, requesterEmail),
        sentEmails: filterItemsForRequester(dedupedSent, requesterEmail),
        trash: filterItemsForRequester(trashList, requesterEmail),
        storage: 'cloudflare_kv'
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message, inquiries: [], receivedEmails: [], sentEmails: [], trash: [] }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  if (!env || !env.ZENSTRO_KV) {
    return new Response(
      JSON.stringify({ success: false, message: 'KV not configured' }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  try {
    const url = new URL(request.url);
    const requesterEmail = (request.headers.get('X-Zenstro-User') || url.searchParams.get('user') || '').trim().toLowerCase();
    const body = await request.json();
    const { action, id, emailId, status, enquiry, type } = body;

    const rawInq = await env.ZENSTRO_KV.get('zenstro_inquiries');
    let list = rawInq ? JSON.parse(rawInq) : [];

    const rawRec = await env.ZENSTRO_KV.get('zenstro_received_emails');
    let recList = rawRec ? JSON.parse(rawRec) : [];

    const rawSent = await env.ZENSTRO_KV.get('zenstro_sent_emails');
    let sentList = rawSent ? JSON.parse(rawSent) : [];

    const rawTrash = await env.ZENSTRO_KV.get('zenstro_trash');
    let trashList = rawTrash ? JSON.parse(rawTrash) : [];

    // 1. ADD NEW INQUIRY / LEAD
    if (action === 'add' && enquiry) {
      list.unshift(enquiry);
      if (list.length > 1000) list = list.slice(0, 1000);
      await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
      return new Response(JSON.stringify({ success: true, inquiries: list }), { status: 200, headers: CORS_HEADERS });
    }

    const matchesTarget = (item) => {
      if (!item) return false;
      const sId = id ? String(id) : '';
      const sEmailId = emailId ? String(emailId) : '';
      if (sId && (String(item.id) === sId || String(item.emailId || '') === sId)) return true;
      if (sEmailId && (String(item.emailId || '') === sEmailId || String(item.id) === sEmailId)) return true;
      return false;
    };

    // 2. UPDATE STATUS (new / read / replied)
    if (action === 'update_status' || action === 'mark_read') {
      const targetStatus = status || 'read';
      list = list.map(item => matchesTarget(item) ? Object.assign({}, item, { status: targetStatus }) : item);
      recList = recList.map(item => matchesTarget(item) ? Object.assign({}, item, { status: targetStatus }) : item);
      await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
      await env.ZENSTRO_KV.put('zenstro_received_emails', JSON.stringify(recList));
      return new Response(JSON.stringify({ success: true, inquiries: list, receivedEmails: recList }), {
        status: 200,
        headers: CORS_HEADERS
      });
    }

    // 3. MOVE TO TRASH / DELETE BIN
    if (action === 'trash') {
      let targetItem = null;
      let originalType = type || 'inquiry';

      if (originalType === 'sent' || String(id).startsWith('sent_')) {
        originalType = 'sent';
        const foundIdx = sentList.findIndex(matchesTarget);
        if (foundIdx !== -1) {
          targetItem = sentList.splice(foundIdx, 1)[0];
        }
      } else {
        const foundIdx = list.findIndex(matchesTarget);
        if (foundIdx !== -1) {
          targetItem = list.splice(foundIdx, 1)[0];
        }
        const recIdx = recList.findIndex(matchesTarget);
        if (recIdx !== -1) {
          const recRemoved = recList.splice(recIdx, 1)[0];
          if (!targetItem) targetItem = recRemoved;
        }
      }

      if (targetItem) {
        targetItem.trashedAt = new Date().toISOString();
        targetItem.originalType = originalType;
        trashList = trashList.filter(t => !matchesTarget(t) && t.id !== targetItem.id);
        trashList.unshift(targetItem);
        if (trashList.length > 500) trashList = trashList.slice(0, 500);

        await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
        await env.ZENSTRO_KV.put('zenstro_received_emails', JSON.stringify(recList));
        await env.ZENSTRO_KV.put('zenstro_sent_emails', JSON.stringify(sentList));
        await env.ZENSTRO_KV.put('zenstro_trash', JSON.stringify(trashList));

        // Also remove from client workspace inbox if inbound email
        if (originalType !== 'sent') {
          for (const cKey of ['client_zenstro_inbox', 'client_zenstro-in_inbox', 'client_easeyourfiling_inbox']) {
            try {
              const rawC = await env.ZENSTRO_KV.get(cKey);
              if (rawC) {
                const cArr = JSON.parse(rawC);
                const nextCArr = cArr.filter(c => !matchesTarget(c));
                if (nextCArr.length !== cArr.length) {
                  await env.ZENSTRO_KV.put(cKey, JSON.stringify(nextCArr));
                }
              }
            } catch (e) {}
          }
        }
      }

      return new Response(
        JSON.stringify({
          success: true,
          inquiries: filterItemsForRequester(list, requesterEmail),
          receivedEmails: filterItemsForRequester(recList, requesterEmail),
          sentEmails: filterItemsForRequester(sentList, requesterEmail),
          trash: filterItemsForRequester(trashList, requesterEmail)
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    // 4. RESTORE FROM TRASH
    if (action === 'restore') {
      const foundIdx = trashList.findIndex(matchesTarget);
      if (foundIdx !== -1) {
        const item = trashList.splice(foundIdx, 1)[0];
        const origType = item.originalType || (item.to && !item.from ? 'sent' : 'inquiry');
        delete item.trashedAt;
        delete item.originalType;

        if (origType === 'sent') {
          sentList = sentList.filter(s => !matchesTarget(s));
          sentList.unshift(item);
        } else {
          list = list.filter(i => !matchesTarget(i));
          list.unshift(item);
          if (item.source === 'email_inbound') {
            recList = recList.filter(r => !matchesTarget(r));
            recList.unshift(item);
          }
        }

        await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
        await env.ZENSTRO_KV.put('zenstro_received_emails', JSON.stringify(recList));
        await env.ZENSTRO_KV.put('zenstro_sent_emails', JSON.stringify(sentList));
        await env.ZENSTRO_KV.put('zenstro_trash', JSON.stringify(trashList));
      }

      return new Response(
        JSON.stringify({
          success: true,
          inquiries: filterItemsForRequester(list, requesterEmail),
          receivedEmails: filterItemsForRequester(recList, requesterEmail),
          sentEmails: filterItemsForRequester(sentList, requesterEmail),
          trash: filterItemsForRequester(trashList, requesterEmail)
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    // 5. PERMANENT DELETE (from trash or by id)
    if (action === 'permanent_delete') {
      trashList = trashList.filter(item => !matchesTarget(item));
      list = list.filter(item => !matchesTarget(item));
      recList = recList.filter(item => !matchesTarget(item));
      sentList = sentList.filter(item => !matchesTarget(item));

      await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
      await env.ZENSTRO_KV.put('zenstro_received_emails', JSON.stringify(recList));
      await env.ZENSTRO_KV.put('zenstro_sent_emails', JSON.stringify(sentList));
      await env.ZENSTRO_KV.put('zenstro_trash', JSON.stringify(trashList));

      return new Response(
        JSON.stringify({
          success: true,
          inquiries: filterItemsForRequester(list, requesterEmail),
          receivedEmails: filterItemsForRequester(recList, requesterEmail),
          sentEmails: filterItemsForRequester(sentList, requesterEmail),
          trash: filterItemsForRequester(trashList, requesterEmail)
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    // 6. EMPTY TRASH / DELETE BIN
    if (action === 'empty_trash') {
      trashList = [];
      await env.ZENSTRO_KV.put('zenstro_trash', JSON.stringify([]));
      return new Response(
        JSON.stringify({ success: true, trash: [] }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    // 7. PURGE ALL FAKE / DUMMY EMAILS
    if (action === 'purge_fakes') {
      list = list.filter(item => !isFakeItem(item));
      recList = recList.filter(item => !isFakeItem(item));
      sentList = sentList.filter(item => !isFakeItem(item));
      trashList = trashList.filter(item => !isFakeItem(item));

      await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
      await env.ZENSTRO_KV.put('zenstro_received_emails', JSON.stringify(recList));
      await env.ZENSTRO_KV.put('zenstro_sent_emails', JSON.stringify(sentList));
      await env.ZENSTRO_KV.put('zenstro_trash', JSON.stringify(trashList));

      return new Response(
        JSON.stringify({
          success: true,
          inquiries: filterItemsForRequester(list, requesterEmail),
          receivedEmails: filterItemsForRequester(recList, requesterEmail),
          sentEmails: filterItemsForRequester(sentList, requesterEmail),
          trash: filterItemsForRequester(trashList, requesterEmail)
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    // 8. SYNC INBOUND EMAILS FROM RESEND RECEIVING API
    if (action === 'sync_resend' || action === 'sync') {
      const resendApiKey = (env && env.RESEND_API_KEY) || '';
      if (!resendApiKey) {
        return new Response(JSON.stringify({ error: 'RESEND_API_KEY not configured in environment' }), {
          status: 500,
          headers: CORS_HEADERS
        });
      }

      try {
        const resList = await fetch('https://api.resend.com/emails/receiving', {
          headers: { 'Authorization': `Bearer ${resendApiKey}` }
        });

        if (resList.ok) {
          const listData = await resList.json();
          const items = listData.data || [];
          let addedCount = 0;

          for (const item of items) {
            const emailId = item.id;
            const alreadyExists = list.some(i => i.emailId === emailId || i.id === 'inbound_' + String(emailId).replace(/-/g, '').slice(0, 14)) ||
                                  trashList.some(t => t.emailId === emailId || t.id === 'inbound_' + String(emailId).replace(/-/g, '').slice(0, 14));

            if (!alreadyExists) {
              let bodyText = '';
              let bodyHtml = null;
              let from = item.from || 'Unknown Sender';
              let to = Array.isArray(item.to) ? item.to[0] : (item.to || 'ceo@zenstro.space');
              let cc = Array.isArray(item.cc) ? item.cc : [];
              let bcc = Array.isArray(item.bcc) ? item.bcc : [];
              let replyTo = item.reply_to || null;
              let subject = item.subject || 'Direct Email';
              let createdAt = item.created_at || new Date().toISOString();
              let attachments = Array.isArray(item.attachments) ? item.attachments : [];
              let headers = {};

              try {
                const detailRes = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, {
                  headers: { 'Authorization': `Bearer ${resendApiKey}` }
                });
                if (detailRes.ok) {
                  const detail = await detailRes.json();
                  if (detail.from) from = detail.from;
                  if (Array.isArray(detail.to) && detail.to.length > 0) to = detail.to[0];
                  else if (detail.to) to = String(detail.to);
                  if (Array.isArray(detail.cc)) cc = detail.cc;
                  if (Array.isArray(detail.bcc)) bcc = detail.bcc;
                  if (detail.reply_to) replyTo = Array.isArray(detail.reply_to) ? detail.reply_to[0] : detail.reply_to;
                  if (detail.subject) subject = detail.subject;
                  if (detail.text) bodyText = detail.text;
                  if (detail.html) bodyHtml = detail.html;
                  if (Array.isArray(detail.attachments) && detail.attachments.length > 0) {
                    attachments = detail.attachments;
                  }
                  if (detail.headers) headers = detail.headers;
                }
              } catch (e) {}

              if (!bodyText && bodyHtml) {
                bodyText = bodyHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
              }
              if (!bodyText) bodyText = '(Empty message body)';

              let senderEmail = from;
              let senderName = from;
              const emailMatch = from.match(/<([^>]+)>/);
              if (emailMatch) {
                senderEmail = emailMatch[1];
                senderName = from.replace(/<[^>]+>/, '').trim() || senderEmail.split('@')[0];
              } else if (from.includes('@')) {
                senderName = from.split('@')[0];
              }

              const cleanAttachments = attachments.map(att => ({
                id: att.id || att.attachment_id || null,
                filename: att.filename || att.name || 'attachment',
                size: att.size || att.file_size || 0,
                contentType: att.content_type || att.contentType || 'application/octet-stream',
                downloadUrl: `https://zenstro.space/api/inbound-email?action=attachment&emailId=${emailId}&attachmentId=${att.id}`
              }));

              const toLower = String(to || '').toLowerCase();
              const domainMatch = toLower.match(/@([a-z0-9.-]+)/);
              const newInbound = {
                id: 'inbound_' + String(emailId).replace(/-/g, '').slice(0, 14),
                emailId: emailId,
                name: senderName,
                email: senderEmail,
                from: from,
                to: to,
                domain: domainMatch ? domainMatch[1] : 'zenstro.space',
                cc: cc,
                bcc: bcc,
                replyTo: replyTo,
                company: 'Direct Inbound Sender',
                topic: 'Direct Email to ' + to,
                source: 'email_inbound',
                recipientInbox: to,
                subject: subject,
                message: bodyText,
                html: bodyHtml,
                attachments: cleanAttachments,
                headers: headers,
                createdAt: createdAt,
                status: 'new',
                replies: []
              };

              list.unshift(newInbound);
              recList.unshift(newInbound);

              try {
                const clientTarget = toLower.includes('easeyourfiling.com')
                  ? 'easeyourfiling'
                  : (toLower.includes('zenstro.in') ? 'zenstro-in' : 'zenstro');
                const rawCli = await env.ZENSTRO_KV.get(`client_${clientTarget}_inbox`);
                let cliList = rawCli ? JSON.parse(rawCli) : [];
                if (!cliList.some(c => c.id === newInbound.id || c.emailId === newInbound.emailId)) {
                  cliList.unshift(newInbound);
                  if (cliList.length > 500) cliList = cliList.slice(0, 500);
                  await env.ZENSTRO_KV.put(`client_${clientTarget}_inbox`, JSON.stringify(cliList));
                }
              } catch (cliErr) {}

              addedCount++;
            }
          }

          if (addedCount > 0) {
            if (list.length > 1000) list = list.slice(0, 1000);
            if (recList.length > 1000) recList = recList.slice(0, 1000);
            await env.ZENSTRO_KV.put('zenstro_inquiries', JSON.stringify(list));
            await env.ZENSTRO_KV.put('zenstro_received_emails', JSON.stringify(recList));
          }
        }
      } catch (syncErr) {
        console.warn('Sync error:', syncErr);
      }

      return new Response(
        JSON.stringify({
          success: true,
          inquiries: filterItemsForRequester(list, requesterEmail),
          receivedEmails: filterItemsForRequester(recList, requesterEmail),
          sentEmails: filterItemsForRequester(sentList, requesterEmail),
          trash: filterItemsForRequester(trashList, requesterEmail)
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400, headers: CORS_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: CORS_HEADERS });
  }
}
