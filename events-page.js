// Render events on a dedicated events page and provide Add to Google Calendar buttons
document.addEventListener('DOMContentLoaded', () => {
  const STORAGE_KEY = 'campus360_events_v1';
  const STORAGE_DELETED_KEY = 'campus360_events_deleted_v1';

  const defaultEvents = [
  { title: 'AI Seminar', details: 'A seminar on the latest trends in Artificial Intelligence.', location: 'Main Auditorium', date: '2025-09-15', time: '14:00', crn: '12345' },
  { title: 'Resume Workshop', details: 'Improve your resume with expert tips.', location: 'CS-06', date: '2025-09-20', time: '11:00', crn: '23456' },
  { title: 'Hackathon', details: '24-hour coding challenge for all students.', location: 'L1 Lab', date: '2025-10-05', time: '09:00', crn: '34567' }
  ];

  function loadEvents() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultEvents.slice();
      return JSON.parse(raw);
    } catch (e) {
      return defaultEvents.slice();
    }
  }

  function formatDisplayDate(isoDate) {
    // Expecting yyyy-mm-dd, return dd/mm/yyyy
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function saveEvents(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function loadDeleted() {
    try {
      const raw = localStorage.getItem(STORAGE_DELETED_KEY);
      if (!raw) return [];
      return JSON.parse(raw);
    } catch (e) {
      return [];
    }
  }

  function saveDeleted(list) {
    localStorage.setItem(STORAGE_DELETED_KEY, JSON.stringify(list));
  }

  const container = document.getElementById('eventsContainer');
  const openAddBtn = document.getElementById('openAddEventBtn');
  const saveBtn = document.getElementById('saveEventBtn');
  const titleInput = document.getElementById('evtTitle');
  const detailsInput = document.getElementById('evtDetails');
  const locationInput = document.getElementById('evtLocation');
  const dateInput = document.getElementById('evtDate');
  const timeInput = document.getElementById('evtTime');
  const crnInput = document.getElementById('evtCrn');
  if (!container || !openAddBtn || !saveBtn) return;

  let events = loadEvents();

  // Merge events provided by events-manager.js (if any), avoid duplicates by title+crn
  try {
    const managerEvents = window.CAMPUS360_EVENTS_FROM_MANAGER || [];
    const deleted = loadDeleted();
    // add manager events to the start if not already present and not deleted
    managerEvents.slice().reverse().forEach(me => {
      const id = `${me.title}__${me.crn || ''}`;
      if (deleted.includes(id)) return;
      const exists = events.some(e => (e.title === me.title && (e.crn || '') === (me.crn || '')));
      if (!exists) events.unshift(me);
    });
  } catch (e) {
    // ignore
  }

  function render() {
    container.innerHTML = '';
    events.forEach((ev) => {
    const col = document.createElement('div');
      col.className = 'col-12';
      const displayDate = ev.date ? formatDisplayDate(ev.date) : '';
      const dayMonth = ev.date ? (() => { const p = ev.date.split('-'); return p.length===3? `${p[2]}/${p[1]}` : displayDate; })() : '';
      const timeStr = ev.time ? ev.time : '';
    col.innerHTML = `
        <div class="p-3 event-card d-flex gap-3">
          <div style="min-width:80px;text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:8px;border-radius:8px;background:#f1f5f9">
            <div style="font-weight:700;font-size:1.1rem">${dayMonth}</div>
            <div style="font-size:0.85rem;color:#334155">${timeStr}</div>
          </div>
          <div style="flex:1;">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <h5 class="mb-1">${ev.title}</h5>
                <div class="small text-muted mb-2">${ev.details}</div>
                <div class="small text-muted"><i class="fa fa-map-marker-alt me-1"></i>${ev.location} <span class="ms-3">CRN: ${ev.crn || ''}</span></div>
              </div>
              <div class="text-end">
                <button class="btn btn-primary btn-sm add-cal"><i class="fa fa-calendar-plus me-1"></i>Add to Google Calendar</button>
                <button class="btn btn-danger btn-sm ms-2 del-event"><i class="fa fa-trash me-1"></i>Delete</button>
              </div>
            </div>
          </div>
        </div>
      `;

      // Attach click handler for Add to Calendar
      col.querySelector('.add-cal').addEventListener('click', () => {
        // Build Google Calendar URL. If date/time present, include dates param (start/end).
        const params = new URLSearchParams({
          action: 'TEMPLATE',
          text: ev.title,
          details: `${ev.details}${ev.crn ? ' (CRN: ' + ev.crn + ')' : ''}`,
          location: ev.location || '',
          trp: 'false'
        });

        // If event has date/time, include a dates range using local timestamps and specify the user's timezone (ctz)
        if (ev.date) {
          if (ev.time) {
            // parse local date+time
            const startLocal = new Date(ev.date + 'T' + ev.time + ':00');
            const endLocal = new Date(startLocal.getTime() + 60 * 60 * 1000); // default 1 hour

            function toLocalStamp(d) {
              const Y = d.getFullYear();
              const M = String(d.getMonth() + 1).padStart(2, '0');
              const D = String(d.getDate()).padStart(2, '0');
              const hh = String(d.getHours()).padStart(2, '0');
              const mm = String(d.getMinutes()).padStart(2, '0');
              const ss = String(d.getSeconds()).padStart(2, '0');
              return `${Y}${M}${D}T${hh}${mm}${ss}`;
            }

            const datesParam = `${toLocalStamp(startLocal)}/${toLocalStamp(endLocal)}`;
            params.set('dates', datesParam);
            // set user's timezone so Google Calendar interprets local times correctly
            try {
              const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
              if (tz) params.set('ctz', tz);
            } catch (e) {}
          } else {
            // all-day event: use YYYYMMDD format and end = next day
            const parts = ev.date.split('-');
            if (parts.length === 3) {
              const start = `${parts[0]}${parts[1]}${parts[2]}`;
              // compute next day
              const dt = new Date(ev.date + 'T00:00:00');
              const next = new Date(dt.getTime() + 24 * 60 * 60 * 1000);
              const Y = next.getFullYear();
              const M = String(next.getMonth() + 1).padStart(2, '0');
              const D = String(next.getDate()).padStart(2, '0');
              const end = `${Y}${M}${D}`;
              params.set('dates', `${start}/${end}`);
            }
          }
        }

        const url = 'https://calendar.google.com/calendar/render?' + params.toString();
        window.open(url, '_blank');
      });

      // Attach click handler for Delete
      col.querySelector('.del-event').addEventListener('click', () => {
        // Ask for confirmation before deleting
        const ok = confirm(`Delete event "${ev.title}"? This action cannot be undone.`);
        if (!ok) return;
        // If this matches a manager event, remember its id so it won't be merged again
        try {
          const managerEvents = window.CAMPUS360_EVENTS_FROM_MANAGER || [];
          const isManager = managerEvents.some(me => me.title === ev.title && (me.crn || '') === (ev.crn || ''));
          if (isManager) {
            const deleted = loadDeleted();
            const id = `${ev.title}__${ev.crn || ''}`;
            if (!deleted.includes(id)) {
              deleted.push(id);
              saveDeleted(deleted);
            }
          }
        } catch (e) {}

        // remove from events list and persist
        const idx = events.indexOf(ev);
        if (idx !== -1) {
          events.splice(idx, 1);
          saveEvents(events);
          render();
        }
      });

      container.appendChild(col);
    });
  }

  // Open modal to add
  const addModalEl = document.getElementById('addEventModal');
  const addModal = addModalEl ? new bootstrap.Modal(addModalEl) : null;
  openAddBtn.addEventListener('click', () => {
    // clear inputs
    titleInput.value = '';
    detailsInput.value = '';
    locationInput.value = '';
    dateInput.value = '';
    timeInput.value = '';
    crnInput.value = '';
    if (addModal) addModal.show();
  });

  saveBtn.addEventListener('click', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const details = detailsInput.value.trim();
    const location = locationInput.value.trim();
    const date = dateInput.value;
    const time = timeInput.value;
    const crn = crnInput.value.trim();
    if (!title) {
      titleInput.focus();
      return;
    }

    const newEvent = { title, details, location, date, time, crn };
    events.unshift(newEvent);
    saveEvents(events);
    render();
    if (addModal) addModal.hide();
  });

  render();
});
