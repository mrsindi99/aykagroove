'use strict';

const film = document.querySelector('.film');
const clip = film.querySelector('video');
const motion = document.querySelector('#film-motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 650px)');
let visible = false;
let sourceRequest;

function shouldPlay() {
  return visible && !document.hidden && !motion.checked && !reduced.matches && !navigator.connection?.saveData;
}

function loadFilm() {
  if (clip.src) return Promise.resolve();
  if (sourceRequest) return sourceRequest;

  const address = mobile.matches ? clip.dataset.mobileSrc : clip.dataset.src;
  if (!mobile.matches && !clip.canPlayType('application/vnd.apple.mpegurl')) {
    clip.src = address;
    return Promise.resolve();
  }

  // The static host returns whole MP4 files even when WebKit asks for a byte range.
  sourceRequest = fetch(address).then(response => {
    if (!response.ok) throw new Error('تعذر تحميل الفيديو');
    return response.blob();
  }).then(file => {
    clip.src = URL.createObjectURL(file);
  }).finally(() => {
    sourceRequest = undefined;
  });
  return sourceRequest;
}

async function updateFilm() {
  if (!shouldPlay()) {
    clip.pause();
    return;
  }
  try {
    await loadFilm();
    if (shouldPlay()) await clip.play();
  } catch {
    film.classList.remove('has-played');
  }
}

clip.addEventListener('playing', () => film.classList.add('has-played'));
clip.addEventListener('error', () => film.classList.remove('has-played'));

motion.closest('label').hidden = false;
try {
  motion.checked = localStorage.getItem('aykah-still-hero') === 'true';
} catch {
  // The setting still applies on this page when storage is unavailable.
}
motion.addEventListener('change', () => {
  try { localStorage.setItem('aykah-still-hero', String(motion.checked)); } catch {}
  if (motion.checked) film.classList.remove('has-played');
  updateFilm();
});

const observer = new IntersectionObserver(entries => {
  visible = entries[0].isIntersecting && entries[0].intersectionRatio >= 0.15;
  updateFilm();
}, {threshold: 0.15});
observer.observe(film);
reduced.addEventListener('change', () => {
  if (reduced.matches) film.classList.remove('has-played');
  updateFilm();
});
document.addEventListener('visibilitychange', updateFilm);

function dateCaption(input) {
  const container = document.createElement('span');
  container.className = 'date-field';
  input.before(container);
  container.append(input);
  const sync = () => container.classList.toggle('is-empty', !input.value);
  input.addEventListener('input', sync);
  input.addEventListener('change', sync);
  sync();
}
dateCaption(document.querySelector('#booking-form input[type=date]'));
new MutationObserver(() => {
  const field = document.querySelector('#inquiry input[type=date]');
  if (field && !field.closest('.date-field')) dateCaption(field);
}).observe(document.querySelector('#inquiry-fields'), {childList:true,subtree:true});
