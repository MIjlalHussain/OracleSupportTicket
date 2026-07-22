/* ============================================================
   shared.js
   Common config + helpers used by every page (index.html,
   user.html, support.html, tickets.html). Include this BEFORE
   each page's own <script type="text/babel"> block.

   Data lives in this browser's localStorage, keyed by origin.
   For pages to share tickets/identity with each other, serve
   them over http(s) (GitHub Pages, or `npx serve`, etc). Opening
   the files individually via file:// is not guaranteed to share
   storage consistently across pages in every browser.
   ============================================================ */

// ---------------- CONFIG ----------------

// Support/admin sign-in PIN. Anyone who opens support.html or
// tickets.html must enter this before they get in.
// NOTE: this is a static front-end site with no server, so this
// PIN is a soft deterrent only - it's visible in this file's
// source to anyone who looks. It is NOT a substitute for real
// authentication. For real access control, put these pages
// behind a proper login/backend instead.
const SUPPORT_ADMIN_PIN = 'karandaaz-it-2026';

// IT/support team address notified of every new ticket.
const IT_SUPPORT_EMAIL = 'it@karandaaz.com.pk';

// EmailJS (https://www.emailjs.com) lets these static pages send
// real email without a backend. Create a free account, add an
// Email Service and a template, then fill these in:
//   - EMAILJS_SERVICE_ID: from Email Services
//   - EMAILJS_TEMPLATE_ID: a template with variables
//       {{to_email}} {{ticket_id}} {{subject}} {{requester_name}}
//       {{priority}} {{category}} {{module}} {{description}} {{message}}
//   - EMAILJS_PUBLIC_KEY: from Account > General
// Until these are filled in, ticket submission falls back to
// opening a pre-filled email in the user's own mail client.
const EMAILJS_SERVICE_ID = 'service_8gebshu';
const EMAILJS_TEMPLATE_ID = 'YOUR_TEMPLATE_ID';
const EMAILJS_PUBLIC_KEY = 'YOUR_PUBLIC_KEY';

const EMAILJS_CONFIGURED = ![EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY]
    .some(v => !v || v.startsWith('YOUR_'));

if (EMAILJS_CONFIGURED && window.emailjs) {
    window.emailjs.init(EMAILJS_PUBLIC_KEY);
}

// ---------------- IDENTITY (signed-in user) ----------------

function getCurrentUser() {
    const stored = localStorage.getItem('currentUser');
    return stored ? JSON.parse(stored) : null;
}
function setCurrentUser(user) {
    localStorage.setItem('currentUser', JSON.stringify(user));
}
function clearCurrentUser() {
    localStorage.removeItem('currentUser');
}
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// ---------------- SUPPORT PIN GATE ----------------
// Unlock is remembered only for this browser tab's session, so a
// fresh session requires the PIN again.

function isSupportUnlocked() {
    return sessionStorage.getItem('supportUnlocked') === 'true';
}
function unlockSupport() {
    sessionStorage.setItem('supportUnlocked', 'true');
}
function lockSupport() {
    sessionStorage.removeItem('supportUnlocked');
}

// ---------------- SUPABASE PUBLIC DEMO CONFIG ----------------
// For a free public demo, create a Supabase project and replace the
// placeholder values below with your actual project URL + anon key.
const SUPABASE_URL = 'https://qjhqslcdtsxukwiantdf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_42sucLM7RzGVidT3F91JRA_07ypbW8M';

const SUPABASE_CONFIGURED = Boolean(
    SUPABASE_URL &&
    SUPABASE_URL.includes('supabase.co') &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_ANON_KEY.startsWith('YOUR_')
);

function getSupabaseHeaders() {
    return {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
    };
}

// ---------------- TICKET STORAGE ----------------

async function loadTickets() {
    if (SUPABASE_CONFIGURED) {
        try {
            const response = await fetch(`${SUPABASE_URL}/rest/v1/tickets?select=*`, {
                method: 'GET',
                headers: getSupabaseHeaders()
            });

            if (response.ok) {
                const tickets = await response.json();
                localStorage.setItem('ticketsData', JSON.stringify(tickets));
                return tickets;
            }

            console.warn('Supabase ticket fetch failed:', response.status, await response.text());
        } catch (error) {
            console.warn('Supabase ticket fetch unavailable, falling back:', error);
        }
    }

    try {
        const response = await fetch('/api/tickets');
        if (response.ok) {
            const tickets = await response.json();
            localStorage.setItem('ticketsData', JSON.stringify(tickets));
            return tickets;
        }
    } catch (error) {
        console.warn('Server ticket API unavailable, falling back to localStorage:', error);
    }

    const stored = localStorage.getItem('ticketsData');
    return stored ? JSON.parse(stored) : [];
}

async function saveTickets(tickets) {
    localStorage.setItem('ticketsData', JSON.stringify(tickets));

    if (SUPABASE_CONFIGURED) {
        try {
            const response = await fetch(`${SUPABASE_URL}/rest/v1/tickets?on_conflict=id`, {
                method: 'POST',
                headers: getSupabaseHeaders(),
                body: JSON.stringify(tickets)
            });

            if (!response.ok) {
                console.warn('Supabase save failed:', response.status, await response.text());
            }
            return;
        } catch (error) {
            console.warn('Supabase save unavailable, keeping localStorage fallback:', error);
        }
    }

    try {
        const response = await fetch('/api/tickets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(tickets)
        });

        if (!response.ok) {
            console.warn('Ticket API save failed, localStorage kept the latest copy.');
        }
    } catch (error) {
        console.warn('Ticket API save unavailable, using localStorage fallback:', error);
    }
}

function generateTicketNumber() {
    return `TKT-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
}

// ---------------- EMAIL NOTIFICATIONS ----------------
// Sends a "new ticket" notification to the IT team and a
// confirmation to the person who filed it. Uses EmailJS if
// configured above; otherwise falls back to opening a mailto:
// link addressed to IT.

function sendTicketNotifications(ticket) {
    const templateParams = (toEmail, isSupportCopy) => ({
        to_email: toEmail,
        ticket_id: ticket.id,
        subject: ticket.subject,
        requester_name: ticket.requesterName,
        requester_email: ticket.email,
        priority: ticket.priority,
        category: ticket.category,
        module: ticket.module,
        department: ticket.department,
        description: ticket.description,
        message: isSupportCopy
            ? `New ${ticket.priority} priority ticket ${ticket.id} filed by ${ticket.requesterName} (${ticket.email}): ${ticket.subject}`
            : `Hi ${ticket.requesterName}, your ticket ${ticket.id} ("${ticket.subject}") has been received and is now Open. We'll follow up soon.`
    });

    if (EMAILJS_CONFIGURED && window.emailjs) {
        window.emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams(IT_SUPPORT_EMAIL, true))
            .catch(err => console.error('EmailJS (IT notify) failed:', err));
        window.emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams(ticket.email, false))
            .catch(err => console.error('EmailJS (submitter confirm) failed:', err));
        return 'sent';
    }

    const mailBody = templateParams(IT_SUPPORT_EMAIL, true).message;
    const mailto = `mailto:${IT_SUPPORT_EMAIL}?subject=${encodeURIComponent('New Ticket ' + ticket.id + ': ' + ticket.subject)}&body=${encodeURIComponent(mailBody + '\n\nReply-to submitter: ' + ticket.email)}`;
    window.open(mailto, '_blank');
    return 'fallback';
}

// ---------------- SHARED STYLE HELPERS ----------------

function statusColor(status) {
    switch (status) {
        case 'Open': return { bg: '#fef3c7', color: '#92400e' };
        case 'In Progress': return { bg: '#dbeafe', color: '#1e40af' };
        case 'Closed': return { bg: '#d1fae5', color: '#065f46' };
        default: return { bg: '#f3f4f6', color: '#374151' };
    }
}
function priorityColor(priority) {
    switch (priority) {
        case 'Critical': return { bg: '#fee2e2', color: '#991b1b' };
        case 'High': return { bg: '#ffedd5', color: '#9a3412' };
        case 'Medium': return { bg: '#fef9c3', color: '#854d0e' };
        case 'Low': return { bg: '#e0e7ff', color: '#3730a3' };
        default: return { bg: '#f3f4f6', color: '#374151' };
    }
}
