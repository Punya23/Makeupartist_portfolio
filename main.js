/* Page behaviour outside the 3D look: menu, gallery, viewer, reels, enquiry form. */
import { enquiryText } from './js/enquiry.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* Dialogs: native <dialog> gives focus trapping and Esc for free. */
$$('dialog').forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d || e.target.closest('[data-close], nav a')) d.close();
}));
$('#menu-open').addEventListener('click', () => $('#menu').showModal());

/* Gallery filter */
const shots = $$('.shot');
const filters = $$('[data-filter]');
filters.forEach((btn) => btn.addEventListener('click', () => {
  const apply = () => {
    filters.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    shots.forEach((s) => { s.hidden = btn.dataset.filter !== 'all' && s.dataset.cat !== btn.dataset.filter; });
  };
  if (document.startViewTransition) document.startViewTransition(apply); else apply();
}));

/* Photo viewer: a sideways scroll-snap strip, so swiping is the browser's own. */
const viewer = $('#viewer');
const track = $('#viewer-track');
$('#gallery').addEventListener('click', (e) => {
  const shot = e.target.closest('.shot');
  if (!shot) return;
  const open = shots.filter((s) => !s.hidden);
  track.replaceChildren(...open.map((s) => {
    const small = $('img', s);
    const img = new Image(small.width, small.height);
    img.loading = 'lazy';
    img.alt = small.alt;
    img.src = small.src.replace('-480.webp', '-1000.webp');
    return img;
  }));
  viewer.showModal();
  track.scrollTo({ left: open.indexOf(shot) * track.clientWidth, behavior: 'instant' });
});
const page = (dir) => track.scrollBy({ left: dir * track.clientWidth, behavior: 'smooth' });
$('.viewer-prev').addEventListener('click', () => page(-1));
$('.viewer-next').addEventListener('click', () => page(1));
viewer.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') page(-1);
  if (e.key === 'ArrowRight') page(1);
});

/* Reels play only while in view. Autoplay can be refused (low power mode);
   the poster stays and a tap starts it. */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const play = (v) => v.play().catch(() => {});
const reelWatch = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
  if (isIntersecting && !calm) play(target); else target.pause();
}), { threshold: 0.6 });
$$('.reels video').forEach((v) => {
  reelWatch.observe(v);
  v.addEventListener('click', () => (v.paused ? play(v) : v.pause()));
});

/* The header floats over the opening look and gets a solid strip the moment the look
   starts to scroll away. The booking bar shows once the look is gone, until the form. */
const inView = { opening: true, look: true, form: false };
const watch = (key, selector, rootMargin) => new IntersectionObserver((entries) => {
  inView[key] = entries.at(-1).isIntersecting;
  $('.bar').classList.toggle('is-over', inView.opening);
  $('#book').classList.toggle('is-up', !inView.look && !inView.form);
}, { rootMargin }).observe($(selector));
watch('opening', '#look', '-95% 0px 0px');
watch('look', '#look', '0px');
watch('form', '#contact', '0px');

/* Enquiry: compose the WhatsApp message, then let the form submit itself. */
const today = new Date();
$('#f-date').min = new Date(today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
$('#enquiry').addEventListener('submit', (e) => {
  e.target.elements.text.value = enquiryText({
    name: $('#f-name').value, occasion: $('#f-occasion').value, date: $('#f-date').value, note: $('#f-note').value,
  });
});
