'use strict';

const tourPhotos = [
  {id:'grove', title:'جلسة تحت أشجار المانجا', file:'grove.webp', alt:'جلسة أرضية مظللة تحت شجرة مانجا'},
  {id:'cabin', title:'الكوخ بين النخيل', file:'cabin.webp', alt:'كوخ دافئ الإضاءة محاط بالنخيل'},
  {id:'lawn', title:'النجيلة', file:'lawn.webp', alt:'مساحة خضراء مفتوحة تحت النخيل'},
  {id:'bike', title:'مسار الدراجات', file:'visit-bikes.webp', alt:'دراجة على ممر ترابي في المزرعة'},
  {id:'quad', title:'مسار الدبابات', file:'visit-atvs.webp', alt:'دباب كهربائي بين صفوف الأشجار'},
  {id:'dining', title:'مائدة بين الأشجار', file:'visit-dining.webp', alt:'طاولة ضيافة في ظل أشجار المزرعة'}
];
const photoGrid = document.querySelector('#tour-photo-grid');
const favoriteFilter = document.querySelector('#show-favorites');
const favoritesStatus = document.querySelector('#favorite-status');
const favoritesKey = 'aykah-tour-favorites';
let showOnlyFavorites = false;
let favoriteIds = new Set();

try {
  const saved = JSON.parse(localStorage.getItem(favoritesKey) || '[]');
  if (Array.isArray(saved)) favoriteIds = new Set(tourPhotos.filter(photo => saved.includes(photo.id)).map(photo => photo.id));
} catch {
  // Favorites work for the current visit if browser storage is unavailable.
}

photoGrid.innerHTML = tourPhotos.map(photo => `<figure class="tour-photo" data-photo="${photo.id}">
  <img src="assets/${photo.file}" alt="${photo.alt}" width="1100" height="740" loading="lazy">
  <figcaption>${photo.title}</figcaption>
  <button class="favorite-heart" type="button" data-favorite="${photo.id}" aria-label="تفضيل صورة ${photo.title}" aria-pressed="false">
    <svg class="icon" aria-hidden="true"><use href="#heart"/></svg>
  </button>
</figure>`).join('');

function paintFavorites() {
  for (const card of photoGrid.querySelectorAll('[data-photo]')) {
    const saved = favoriteIds.has(card.dataset.photo);
    card.hidden = showOnlyFavorites && !saved;
    card.querySelector('button').setAttribute('aria-pressed', String(saved));
  }
  favoriteFilter.setAttribute('aria-pressed', String(showOnlyFavorites));
  favoriteFilter.querySelector('span').textContent = showOnlyFavorites ? 'كل الصور' : 'المفضلة';
  document.querySelector('#favorite-empty').hidden = !showOnlyFavorites || favoriteIds.size > 0;
}

photoGrid.addEventListener('click', event => {
  const button = event.target.closest('[data-favorite]');
  if (!button) return;
  const id = button.dataset.favorite;
  const photo = tourPhotos.find(item => item.id === id);
  const saved = favoriteIds.has(id);
  if (saved) favoriteIds.delete(id);
  else favoriteIds.add(id);
  try { localStorage.setItem(favoritesKey, JSON.stringify([...favoriteIds])); } catch {}
  paintFavorites();
  if (showOnlyFavorites && saved) favoriteFilter.focus();
  favoritesStatus.textContent = saved ? 'أُزيلت من المفضلة: ' + photo.title : 'أُضيفت إلى المفضلة: ' + photo.title;
});

favoriteFilter.addEventListener('click', () => {
  showOnlyFavorites = !showOnlyFavorites;
  paintFavorites();
});
paintFavorites();

document.querySelector('#replay-tour').addEventListener('click', () => {
  document.dispatchEvent(new Event('aykah:restart-tour'));
  showOnlyFavorites = false;
  paintFavorites();
  const openingVideo = document.querySelector('.film video');
  if (openingVideo.readyState > 0) openingVideo.currentTime = 0;
  history.replaceState(null, '', '#top');
  document.querySelector('#top .wordmark').focus({preventScroll:true});
  document.querySelector('#top').scrollIntoView({block:'start'});
});
