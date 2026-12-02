'use strict';

const PHONE = '966563553535';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const booking = $('#booking-form');
const spaceSelect = $('#space');
const dialog = $('#inquiry');
const inquiry = $('#inquiry-form');
const rentalRates = { bikes: {hour: 20, addOnHalf: 50, full: 100}, atvs: {hour: 35, addOnHalf: 75, full: 150} };
let selected = 'cabin';
let mapChoice;
let category = 'outdoor';
let galleryPlace = 'grove1';

const categories = {
  outdoor: ['grove1', 'tent', 'lawn3', 'grove2', 'lawn4', 'lawn5', 'lawn6', 'grove3', 'grove4', 'grove5'],
  stays: ['cabin', 'retreat'],
  whole: ['farm']
};
const galleryPicker = $('#gallery-space');
const galleryPick = $('#pick-gallery');
const findSpace = id => spaces.find(space => space.id === id);
const bookingReview = $('#booking-review');
let activeInquiry;
let inquiryTrigger;

const t = key => copy[key];
const number = value => new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 2 }).format(value);
const money = value => number(value) + ' ' + t('sar');
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#' + name + '"/></svg>';
const waUrl = lines => 'https://wa.me/' + PHONE + '?text=' + encodeURIComponent(lines.join('\n'));
const messageLine = (key, value) => t(key) + ': ' + value;

function farmToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts();
  const byType = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [byType.year, byType.month, byType.day].join('-');
}

function niceDate(value) {
  return new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
  }).format(new Date(value + 'T12:00:00Z'));
}

function updateStaticCopy() {
  for (const element of $$('[data-t]')) element.textContent = t(element.dataset.t);
  for (const element of $$('[data-aa]')) element.setAttribute('aria-label', t(element.dataset.aa));
  for (const element of $$('[data-alt]')) element.alt = t(element.dataset.alt);
  for (const link of $$('[data-wa="general"]')) link.href = waUrl([t('greet'), t('general')]);
}

function renderGalleryPlace() {
  const space = findSpace(galleryPlace);
  galleryPicker.value = galleryPlace;
  const scene = space.image || (space.id.startsWith('grove') ? 'grove' : 'lawn');
  const image = $('#gallery-image');
  const source = 'assets/' + scene + '.webp';
  if (image.getAttribute('src') !== source) image.src = source;
  $('#gallery-title').textContent = space.title;
  $('#gallery-description').textContent = space.desc;
  $('#gallery-capacity').textContent = space.cap;

}

function renderGallery() {
  const ids = categories[category];
  for (const button of $$('[data-filter]')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === category));
  }
  $('#gallery-navigation').hidden = ids.length === 1;
  galleryPicker.innerHTML = ids.map(id => '<option value="' + id + '">' + findSpace(id).title + '</option>').join('');
  renderGalleryPlace();
}

function renderMap() {
  const pins = spaces.filter(space => space.pin);
  $('#map-markers').innerHTML = '<span class="map-label map-nursery">' + t('nursery') + '</span><span class="map-label map-entry">' + t('entry') + '</span>' +
    pins.map(space => '<button type="button" class="map-pin" data-map="' + space.id + '" aria-pressed="false" style="--x:' + space.pin[0] + '%;--y:' + space.pin[1] + '%" aria-label="' + space.title + '">' + (space.short || space.title) + '</button>').join('');
  $('#place-list-buttons').innerHTML = spaces.map(space =>
    '<button type="button" data-list-place="' + space.id + '" aria-pressed="false"><b>' + space.title + '</b><span>' + space.cap + '</span></button>'
  ).join('');
  spaceSelect.innerHTML = spaces.map(space => '<option value="' + space.id + '">' + space.title + '</option>').join('');
}

function selectMapPlace(id, reveal = false) {
  mapChoice = id;
  const space = findSpace(id);
  for (const marker of $$('.map-pin')) marker.setAttribute('aria-pressed', String(marker.dataset.map === mapChoice));
  for (const button of $$('[data-list-place]')) button.setAttribute('aria-pressed', String(button.dataset.listPlace === mapChoice));
  document.dispatchEvent(new CustomEvent('aykah:place-selected', {detail:{space,reveal}}));
}

function goToSection(section, heading) {
  if (location.hash !== '#' + section.id) history.pushState(null, '', '#' + section.id);
  heading.focus({preventScroll:true});
  section.scrollIntoView({block:'start'});
}

function rentalField(key) {
  const options = Object.keys(rentalRates[key]).map(duration => '<option value="' + duration + '">' + t(duration) + '</option>').join('');
  return '<div class="addon"><div><b>' + t(key) + '</b><label><span>' + t('duration') + '</span><select name="' + key + 'Duration">' + options + '</select></label></div>' +
    '<label><span>' + t('quantity') + '</span><input name="' + key + '" type="number" inputmode="numeric" min="0" max="3" step="1" value="0"></label></div>';
}

function quantityField(key) {
  return '<div class="addon" id="add-' + key + '"><b>' + t(key) + '</b>' +
    '<label><span>' + t('quantity') + '</span><input name="' + key + '" type="number" inputmode="numeric" min="0" step="1" value="0" disabled></label></div>';
}

function renderAddons() {
  const fields = ['bikes', 'bikesDuration', 'atvs', 'atvsDuration', 'extraGuests', 'tents'];
  const saved = Object.fromEntries(fields.map(key => [key, booking.elements.namedItem(key)?.value]));
  const confirmed = booking.elements.namedItem('quadRules')?.checked;
  $('#addons').innerHTML = rentalField('bikes') + rentalField('atvs') + quantityField('extraGuests') + quantityField('tents') +
    '<label class="check quad-rules" hidden><input type="checkbox" name="quadRules"><span>' + t('quadRules') + '</span></label><p class="form-note">' + t('extrasNote') + '</p>';
  for (const key of fields) if (saved[key] !== undefined) booking.elements.namedItem(key).value = saved[key];
  booking.elements.quadRules.checked = Boolean(confirmed);
}

function addonState(space, period) {
  const n = key => Number(booking.elements.namedItem(key).value) || 0;
  const extraGuests = booking.elements.extraGuests;
  const tents = booking.elements.tents;
  const rules = booking.elements.quadRules;
  extraGuests.disabled = period !== 'night' || space.camping || space.id === 'tent';
  tents.disabled = period !== 'night' || !space.camping;
  $('#add-extraGuests').hidden = extraGuests.disabled;
  $('#add-tents').hidden = tents.disabled;
  rules.required = n('atvs') > 0;
  rules.disabled = !rules.required;
  rules.closest('label').hidden = rules.disabled;
  return [
    ...Object.entries(rentalRates).map(([key, rates]) => {
      const duration = booking.elements.namedItem(key + 'Duration').value;
      return { title: t(key) + ' (' + t(duration) + ')', qty: n(key), rate: rates[duration] };
    }),
    { title: t('extraGuests'), qty: extraGuests.disabled ? 0 : n('extraGuests'), rate: 50 },
    { title: t('tents'), qty: tents.disabled ? 0 : n('tents'), rate: 50 }
  ].filter(extra => extra.qty > 0);
}

function getQuote() {
  const space = spaces.find(item => item.id === selected);
  const period = booking.elements.period.value;
  const addons = addonState(space, period);
  const total = space.rate[period === 'night' ? 1 : 0] + addons.reduce((sum, item) => sum + item.qty * item.rate, 0);
  return { space, period, addons, total };
}

function renderEstimate() {
  const { space, period, addons, total } = getQuote();
  if (bookingReview.hidden) return;
  const base = space.rate[period === 'night' ? 1 : 0];
  const priceLines = [{title: space.title + ' · ' + t(period), cost: base}, ...addons.map(item => ({title: item.title + ' × ' + number(item.qty), cost: item.rate * item.qty}))];
  const camping = period === 'night' && space.id.startsWith('lawn');
  $('#estimate').innerHTML = '<div class="estimate-meta"><span>' + t(period + 'Hours') + '</span><span>' + t('vat') + '</span></div>' +
    priceLines.map(item => '<div class="estimate-item"><span>' + item.title + '</span><b>' + money(item.cost) + '</b></div>').join('') +
    '<div class="estimate-total"><span>' + t('estimated') + '</span><strong>' + money(total) + '</strong></div>' +
    '<div class="estimate-deposit"><span>' + t('deposit') + '</span><span>' + money(total / 2) + '</span></div>' +
    (camping ? '<p class="form-note">' + t('campingNote') + '</p>' : '');
}

function showBookingReview() {
  const invalid = $$('#addons input').find(field => field.willValidate && !field.validity.valid);
  if (invalid) {
    invalid.closest('details').open = true;
    invalid.reportValidity();
    return;
  }
  bookingReview.hidden = false;
  renderEstimate();
  $('#estimate').focus();
}

function render() {
  updateStaticCopy();
  renderGallery();
  renderMap();
  renderAddons();
  $('#faq-list').innerHTML = faqs.map(([question, answer]) => '<details><summary>' + question + '</summary><p>' + answer + '</p></details>').join('');
  spaceSelect.value = selected;
  renderEstimate();
  booking.elements.date.min = farmToday();
}

function openWhatsApp(lines) {
  const link = document.createElement('a');
  link.href = waUrl(lines);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.append(link);
  link.click();
  link.remove();
}

function validateRequest(form, nameField) {
  const name = form.elements.namedItem(nameField);
  const date = form.elements.date;
  name.setCustomValidity(name.value.trim() ? '' : t('requiredName'));
  date.min = farmToday();
  date.setCustomValidity(date.value && date.value < date.min ? t('invalidDate') : '');
  return form.reportValidity();
}

function clearValidation(event) {
  event.target.setCustomValidity?.('');
}

function localizeValidation(event) {
  const field = event.target;
  const errors = {
    name: 'requiredName', date: 'requiredDate', guests: 'requiredGuests',
    contact: 'requiredName', organisation: 'requiredOrganisation', quadRules: 'quadRequired'
  };
  if (field.validity.customError) return;
  if (field.validity.valueMissing && errors[field.name]) {
    field.setCustomValidity(t(errors[field.name]));
  } else if (field.name === 'date') {
    field.setCustomValidity(t('invalidDate'));
  } else if (field.type === 'number') {
    field.setCustomValidity(t('invalidGuests'));
  }
}

booking.addEventListener('input', clearValidation);
booking.addEventListener('invalid', localizeValidation, true);
inquiry.addEventListener('invalid', localizeValidation, true);
booking.addEventListener('invalid', event => {
  const extras = event.target.closest('.extras');
  if (extras) extras.open = true;
}, true);
inquiry.addEventListener('input', clearValidation);
booking.addEventListener('change', event => {
  if (event.target === spaceSelect) selected = spaceSelect.value;
  renderEstimate();
});
$('#review-booking').addEventListener('click', showBookingReview);
booking.addEventListener('input', event => {
  if (event.target.closest('#addons')) renderEstimate();
});

booking.addEventListener('submit', event => {
  event.preventDefault();
  if (bookingReview.hidden) {
    showBookingReview();
    return;
  }
  if (!validateRequest(booking, 'name')) return;
  const fields = new FormData(booking);
  const { space, period, addons, total } = getQuote();
  const lines = [t('greet'), t('askBooking'), '', messageLine('place', space.title),
    messageLine('period', t(period) + ' (' + t(period + 'Hours') + ')'), messageLine('date', niceDate(fields.get('date'))),
    messageLine('guests', number(Number(fields.get('guests')))), messageLine('name', fields.get('name').trim())];
  if (addons.length) lines.push(messageLine('extras', addons.map(item => item.title + ' × ' + number(item.qty)).join(' · ')));
  if (fields.get('quadRules')) lines.push(t('quadRules'));
  if (fields.get('notes').trim()) lines.push(messageLine('notes', fields.get('notes').trim()));
  lines.push('', messageLine('estimated', money(total) + ' (' + t('vat') + ')'), messageLine('deposit', money(total / 2)));
  openWhatsApp(lines);
});

function field(key, name, attributes) {
  return '<label><span>' + t(key) + '</span><input name="' + name + '" ' + attributes + '></label>';
}

function showInquiry(key, trigger) {
  activeInquiry = key;
  inquiryTrigger = trigger;
  const group = groups[key];
  $('#inquiry-title').textContent = group.title;
  $('#inquiry-intro').textContent = group.desc + (key === 'company' || key === 'community' || key === 'embassy' ? ' يقدّم الفريق عرض السعر بعد معرفة العدد والتفاصيل.' : '');
  const contact = field(group.organisation ? 'contact' : 'name', 'contact', 'required maxlength="90" autocomplete="name"');
  const date = field('date', 'date', 'type="date" min="' + farmToday() + '" required');
  const guests = key === 'school'
    ? field('students', 'guests', 'type="number" min="30" max="50" step="1" value="30" required')
    : field('guests', 'guests', 'type="number" min="1" step="1" required');
  const org = group.organisation ? field(group.organisation, 'organisation', 'required maxlength="120" autocomplete="organization"') : '';
  const gear = key !== 'event' ? '' : '<fieldset class="event-gear"><legend>' + t('gear') + '</legend>' +
    ['lighting', 'audio', 'stage', 'shade', 'tables', 'decor'].map(id => '<label class="check"><input type="checkbox" name="gear" value="' + id + '">' + t(id) + '</label>').join('') + '</fieldset>';
  $('#inquiry-fields').innerHTML = org + contact + '<div class="form-row">' + date + guests + '</div>' + gear +
    '<label><span>' + t('notes') + '</span><textarea rows="2" name="notes" maxlength="400"></textarea></label>' +
    (key === 'school' ? '<p class="school-price" aria-live="polite"></p>' : '');
  if (key === 'school') showSchoolPrice();
  dialog.showModal();
}

function showSchoolPrice() {
  const count = Number(inquiry.elements.guests.value);
  $('.school-price', inquiry).textContent = inquiry.elements.guests.validity.valid ? t('schoolTotal') + ' · ' + money(count * 30) + ' · ' + t('vat') : '';
}

inquiry.addEventListener('input', event => {
  if (activeInquiry === 'school' && event.target.name === 'guests') showSchoolPrice();
});
inquiry.addEventListener('submit', event => {
  event.preventDefault();
  const organisation = inquiry.elements.namedItem('organisation');
  if (organisation) organisation.setCustomValidity(organisation.value.trim() ? '' : t('requiredOrganisation'));
  if (!validateRequest(inquiry, 'contact')) return;
  const fields = new FormData(inquiry);
  const key = activeInquiry;
  const group = groups[key];
  const lines = [t('greet'), 'أود إرسال الطلب التالي إلى أيكة قروف.', '', 'الطلب: ' + group.title];
  if (fields.has('organisation')) lines.push(messageLine(group.organisation, fields.get('organisation').trim()));
  lines.push(messageLine(group.organisation ? 'contact' : 'name', fields.get('contact').trim()), messageLine('date', niceDate(fields.get('date'))));
  const guests = Number(fields.get('guests'));
  lines.push(messageLine(key === 'school' ? 'studentsCount' : 'guests', number(guests)));
  if (key === 'school') lines.push(messageLine('schoolTotal', money(guests * 30)));
  if (fields.has('gear')) lines.push(messageLine('gear', fields.getAll('gear').map(t).join(' · ')));
  if (fields.get('notes').trim()) lines.push(messageLine('notes', fields.get('notes').trim()));
  openWhatsApp(lines);
});

$('.close-dialog', dialog).addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => inquiryTrigger?.focus());
$('#price-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (!button || category === button.dataset.filter) return;
  category = button.dataset.filter;
  const ids = categories[category];
  galleryPlace = ids[0];
  renderGallery();
});
galleryPicker.addEventListener('change', () => {
  galleryPlace = galleryPicker.value;
  renderGalleryPlace();
});
$('#gallery-navigation').addEventListener('click', event => {
  const button = event.target.closest('[data-step]');
  if (!button) return;
  const ids = categories[category];
  const next = (ids.indexOf(galleryPlace) + Number(button.dataset.step) + ids.length) % ids.length;
  galleryPlace = ids[next];
  renderGalleryPlace();
});
const individualSection = $('#spaces');
const bookingSection = $('#booking-details');
document.addEventListener('aykah:restart-tour', () => {
  individualSection.hidden = true;
  bookingSection.hidden = true;
  bookingReview.hidden = true;
  $('#estimate').replaceChildren();
});
$('#choose-individual').addEventListener('click', event => {
  event.preventDefault();
  individualSection.hidden = false;
  goToSection(individualSection, $('#places-title'));
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#spaces') individualSection.hidden = false;
});
if (location.hash === '#spaces') individualSection.hidden = false;

galleryPick.addEventListener('click', () => {
  selected = galleryPlace;
  spaceSelect.value = selected;
  bookingReview.hidden = true;
  $('#estimate').replaceChildren();
  renderEstimate();
  bookingSection.hidden = false;
  goToSection(bookingSection, $('#booking-title'));
});
$('#map-markers').addEventListener('click', event => {
  const button = event.target.closest('[data-map]');
  if (button) selectMapPlace(button.dataset.map, true);
});
$('#place-list-buttons').addEventListener('click', event => {
  const button = event.target.closest('[data-list-place]');
  if (!button) return;
  selectMapPlace(button.dataset.listPlace, true);
  const list = button.closest('details');
  list.open = false;
  list.querySelector('summary').focus({preventScroll:true});
});
document.addEventListener('click', event => {
  const button = event.target.closest('[data-inquiry]');
  if (button) showInquiry(button.dataset.inquiry, button);
});

render();
