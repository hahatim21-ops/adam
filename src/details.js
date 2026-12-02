// Party details card: real HTML text, countdown, calendar links and the WhatsApp RSVP.
const isPlaceholder = (s) => !s || /\[.*\]/.test(s);

/** Google Maps link for the venue: the share link if set, else a search for the venue. */
export function mapsHref(p) {
  if (!isPlaceholder(p.mapsLink)) return p.mapsLink;
  const place = [p.venueName, p.venueAddress].filter((s) => !isPlaceholder(s)).join(', ');
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
}

export function fillDetails(p) {
  const $ = (s) => document.querySelector(s);
  const set = (sel, text) => { const e = $(sel); if (e) e.textContent = text; };
  set('#dDate', p.dateLabel);
  set('#dTime', p.time);
  set('#dVenue', p.venueName);
  set('#dAddress', p.venueAddress);
  set('#dHosts', p.hosts);
  set('#dRsvpBy', p.rsvpBy);
  set('#dRsvpName', p.rsvpName);
  set('#dPhone', p.rsvpPhone);
  for (const e of document.querySelectorAll('[data-ph]')) e.classList.toggle('placeholder', isPlaceholder(e.textContent));

  // countdown
  const [y, m, d] = p.date.split('-').map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(y, m - 1, d) - today) / 864e5);
  set('#dCount', days > 1 ? `${days} days to go` : days === 1 ? 'Tomorrow!' : days === 0 ? "It's today!" : 'What a wild day it was!');

  // maps
  const place = [p.venueName, p.venueAddress].filter((s) => !isPlaceholder(s)).join(', ');
  $('#dMaps').href = mapsHref(p);

  // WhatsApp RSVP
  const digits = p.rsvpPhone.replace(/\D/g, '');
  $('#dWhatsApp').href = `https://wa.me/${digits}?text=${encodeURIComponent(p.whatsappMessage)}`;

  // calendar
  const ymd = p.date.replace(/-/g, '');
  const hm = (s) => s.replace(':', '') + '00';
  const timed = !!p.startTime;
  const next = new Date(y, m - 1, d + 1);
  const nextYmd = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`;
  const title = `${p.child}'s ${p.title} 🦁`;
  const details = `Come celebrate ${p.child}'s first birthday! Hosted by ${p.hosts}.`;
  const dates = timed ? `${ymd}T${hm(p.startTime)}/${ymd}T${hm(p.endTime || p.startTime)}` : `${ymd}/${nextYmd}`;
  const g = new URL('https://calendar.google.com/calendar/render');
  g.searchParams.set('action', 'TEMPLATE');
  g.searchParams.set('text', title);
  g.searchParams.set('dates', dates);
  if (p.timezone) g.searchParams.set('ctz', p.timezone);
  g.searchParams.set('details', details);
  if (place) g.searchParams.set('location', place);
  $('#dGoogle').href = g.toString();

  $('#dIcs').addEventListener('click', () => {
    const esc = (s) => s.replace(/([,;\\])/g, '\\$1');
    const dt = timed
      ? [`DTSTART${p.timezone ? `;TZID=${p.timezone}` : ''}:${ymd}T${hm(p.startTime)}`, `DTEND${p.timezone ? `;TZID=${p.timezone}` : ''}:${ymd}T${hm(p.endTime || p.startTime)}`]
      : [`DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${nextYmd}`];
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wild ONE//Invite//EN', 'BEGIN:VEVENT',
      `UID:wild-one-${ymd}@invite`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, ...dt,
      `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`, place ? `LOCATION:${esc(place)}` : '', 'END:VEVENT', 'END:VCALENDAR']
      .filter(Boolean).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = `${p.child}-wild-one.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}
