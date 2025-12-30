// Show a list of events and allow adding them to Google Calendar

document.addEventListener("DOMContentLoaded", function () {
  const eventsBtn = document.getElementById("eventsBtn");
  if (!eventsBtn) return;

  // Example events queue
  const eventsQueue = [
    {
      title: "AI Seminar",
      details: "A seminar on the latest trends in Artificial Intelligence.",
  location: "Main Auditorium",
  date: "2025-09-15",
  time: "14:00",
  crn: "12345"
    },
    {
      title: "Resume Workshop",
      details: "Improve your resume with expert tips.",
  location: "Room 204",
  date: "2025-09-20",
  time: "11:00",
  crn: "23456"
    },
    {
      title: "Hackathon",
      details: "24-hour coding challenge for all students.",
  location: "Innovation Lab",
  date: "2025-10-05",
  time: "09:00",
  crn: "34567"
    }
  ];

  // Expose these events globally so other pages (events.html) can reuse them
  try {
    window.CAMPUS360_EVENTS_FROM_MANAGER = eventsQueue;
  } catch (e) {
    // ignore in non-browser environments
  }

  // Redirect to a dedicated events page
  eventsBtn.addEventListener("click", function (e) {
    e.preventDefault();
    window.location.href = 'events.html';
  });
});