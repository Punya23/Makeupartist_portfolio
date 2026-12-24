/* The WhatsApp message an enquiry turns into. Check: node js/enquiry.test.mjs */
export function enquiryText({ name, occasion, date, note }) {
  const when = date ? new Date(`${date}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return [
    `Hi Dhruvi, I'm ${name.trim()}.`,
    `I'd like to ask about: ${occasion}`,
    when && `Date: ${when}`,
    note.trim(),
  ].filter(Boolean).join('\n');
}
