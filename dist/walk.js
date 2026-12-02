'use strict';

(() => {
  const assets = 'assets/walk/';
  const mapDetails = document.querySelector('#place-info');
  const walk = document.querySelector('#farm-walk');
  const stage = document.querySelector('#walk-stage');
  const canvas = document.querySelector('#walk-canvas');
  const hotspots = document.querySelector('#walk-hotspots');
  const directionButtons = [...walk.querySelectorAll('[data-direction]')];
  const nearby = document.querySelector('#walk-neighbors');
  const walkDetails = document.querySelector('#walk-place');
  const walkState = document.querySelector('#walk-state');
  const resetButton = document.querySelector('#walk-reset');
  const rad = Math.PI / 180;

  const nodes = new Map([
    ['entry', {title:'بوابة المزرعة', position:[52,95]}],
    ['fork', {title:'مفترق الممرات', position:[49,79]}],
    ['nursery', {title:'المشتل المفتوح', position:[40,13]}],
    ...spaces.map(place => [place.id, {title:place.title, position:place.pin ?? [64,10], place}])
  ]);
  const edges = [
    ['entry','fork'], ['fork','grove5'], ['fork','grove4'], ['fork','tent'], ['fork','lawn6'],
    ['grove5','grove4'], ['grove5','grove3'], ['grove4','grove3'], ['grove4','grove2'],
    ['grove3','grove2'], ['grove3','grove1'], ['grove2','grove1'], ['grove2','lawn4'],
    ['grove1','nursery'], ['nursery','farm'], ['nursery','lawn3'],
    ['tent','retreat'], ['tent','lawn6'], ['retreat','lawn5'], ['lawn6','lawn4'], ['lawn6','lawn5'],
    ['lawn5','lawn4'], ['lawn5','cabin'], ['lawn4','lawn3'], ['lawn3','cabin'], ['cabin','farm']
  ];
  const directionAngles = {forward:0, right:90, left:-90, back:180};
  const angularDistance = angle => ((angle + 540) % 360) - 180;
  let currentId = 'entry';
  let yaw = 0;
  let pitch = 0;
  let viewToken = 0;
  let drag;
  let panorama;
  let mounted = false;
  let repaintPending = false;
  const scenes = new Map();

  function createPanorama(surface) {
    const gl = surface.getContext('webgl', {alpha:false, antialias:false, powerPreference:'low-power'});
    if (!gl) return null;
    const vertex = `
      attribute vec2 position;
      varying vec2 point;
      void main() { point = position; gl_Position = vec4(position, 0.0, 1.0); }
    `;
    const fragment = `
      precision mediump float;
      varying vec2 point;
      uniform sampler2D photo;
      uniform float ratio;
      uniform float yaw;
      uniform float pitch;
      uniform float spread;
      void main() {
        vec3 ray = normalize(vec3(point.x * ratio * spread, point.y * spread, 1.0));
        float y = cos(pitch) * ray.y + sin(pitch) * ray.z;
        float z = cos(pitch) * ray.z - sin(pitch) * ray.y;
        float x = cos(yaw) * ray.x + sin(yaw) * z;
        z = cos(yaw) * z - sin(yaw) * ray.x;
        float u = fract(0.5 + atan(x, z) / 6.2831853);
        float v = 0.5 - asin(clamp(y, -1.0, 1.0)) / 3.1415927;
        gl_FragColor = texture2D(photo, vec2(u, clamp(v, 0.0, 1.0)));
      }
    `;
    function shader(type, code) {
      const handle = gl.createShader(type);
      gl.shaderSource(handle, code);
      gl.compileShader(handle);
      return gl.getShaderParameter(handle, gl.COMPILE_STATUS) ? handle : null;
    }
    const vs = shader(gl.VERTEX_SHADER, vertex);
    const fs = shader(gl.FRAGMENT_SHADER, fragment);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const uniforms = Object.fromEntries(['ratio','yaw','pitch','spread'].map(name => [name,gl.getUniformLocation(program,name)]));
    let hasTexture = false;
    return {
      setImage(image) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        hasTexture = true;
      },
      draw(width, height, angle, tilt, spread) {
        if (!hasTexture) return;
        const density = Math.min(devicePixelRatio || 1, 1.5);
        const w = Math.round(width * density);
        const h = Math.round(height * density);
        if (surface.width !== w || surface.height !== h) {
          surface.width = w;
          surface.height = h;
        }
        gl.viewport(0,0,w,h);
        gl.uniform1f(uniforms.ratio, width / height);
        gl.uniform1f(uniforms.yaw, angle * rad);
        gl.uniform1f(uniforms.pitch, tilt * rad);
        gl.uniform1f(uniforms.spread, spread);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };
  }

  function adjacent(id) {
    const from = nodes.get(id).position;
    return edges.filter(edge => edge.includes(id)).map(edge => {
      const to = edge.find(point => point !== id);
      const position = nodes.get(to).position;
      return {id:to, angle:Math.atan2(position[0] - from[0], from[1] - position[1]) / rad};
    });
  }

  function attachMedia(container, place, inTour) {
    const titles = ['نظرة عامة', 'زاوية جانبية', 'الممر حول المكان'];
    let index = 0;
    const area = place.category || (place.id.startsWith('lawn') ? 'على النجيلة' : '');
    const camping = place.id.startsWith('lawn') ? '<small class="place-visit-note">' + t('campingNote') + '</small>' : '';
    container.innerHTML = `<div class="map-showcase">
      <figure class="place-carousel" tabindex="0" aria-label="صور تصوّرية للمكان">
        <img alt="" width="840" height="560" decoding="async">
        <button type="button" class="carousel-step carousel-prev" data-step="-1" aria-label="الصورة السابقة">${icon('arrow')}</button>
        <button type="button" class="carousel-step carousel-next" data-step="1" aria-label="الصورة التالية">${icon('arrow')}</button>
        <figcaption aria-live="polite"></figcaption>
      </figure>
      <div class="place-copy"><h3>${place.title}</h3>${area ? `<small class="place-area">${area}</small>` : ''}<p>${place.desc}</p>
        <div class="place-capacity">${icon('people')}<span>${place.cap}</span></div>${camping}
        <div class="showcase-actions">
          <a class="btn btn-outline" data-place-inquiry target="_blank" rel="noopener noreferrer">${icon('wa')}استفسر عن المكان</a>
          ${inTour ? '<button class="btn btn-outline" type="button" data-return-walk>تابع الجولة</button>' : '<button class="btn btn-outline" type="button" data-open-map-walk>تجوّل هنا</button>'}
        </div>
      </div></div>`;
    const photo = container.querySelector('img');
    const carousel = container.querySelector('.place-carousel');
    function paint() {
      photo.src = assets + place.id + '-' + (index + 1) + '.webp';
      photo.alt = titles[index] + ' — ' + place.title;
      carousel.querySelector('figcaption').textContent = titles[index] + ' · ' + number(index + 1) + ' من ' + number(titles.length);
    }
    function step(delta) {
      index = (index + delta + titles.length) % titles.length;
      paint();
    }
    carousel.addEventListener('click', event => {
      const button = event.target.closest('[data-step]');
      if (button) step(Number(button.dataset.step));
    });
    carousel.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? 1 : -1);
    });
    container.querySelector('[data-place-inquiry]').href = waUrl([
      t('greet'), 'أود الاستفسار عن زيارة أيكة قروف.', 'المكان: ' + place.title
    ]);
    if (inTour) container.querySelector('[data-return-walk]').addEventListener('click', hideDetails);
    else {
      const open = container.querySelector('[data-open-map-walk]');
      open.addEventListener('click', () => goToWalk(place.id));
    }
    paint();
  }

  document.addEventListener('aykah:place-selected', event => {
    attachMedia(mapDetails, event.detail.space, false);
    if (event.detail.reveal && matchMedia('(max-width: 799px)').matches) mapDetails.scrollIntoView({block:'nearest'});
  });
  selectMapPlace('lawn3');

  function showDetails() {
    const node = nodes.get(currentId);
    if (!node.place) return;
    attachMedia(walkDetails, node.place, true);
    walkDetails.hidden = false;
    walkDetails.querySelector('h3').setAttribute('tabindex','-1');
    walkDetails.querySelector('h3').focus();
  }

  function hideDetails() {
    walkDetails.hidden = true;
    stage.focus({preventScroll:true});
    stage.scrollIntoView({block:'nearest'});
  }

  function loadImage(id) {
    if (!scenes.has(id)) {
      const image = new Image();
      const ready = new Promise((resolve, reject) => {
        image.onload = () => resolve(image);
        image.onerror = () => {
          scenes.delete(id);
          reject(new Error('تعذّر تحميل المشهد'));
        };
      });
      scenes.set(id, ready);
      image.src = assets + id + '-pano.webp';
    }
    return scenes.get(id);
  }

  function paintNavigation() {
    const links = adjacent(currentId);
    const html = links.map(link => `<button type="button" data-walk-to="${link.id}">${icon('arrow')}${nodes.get(link.id).title}</button>`).join('');
    nearby.innerHTML = html;
    hotspots.innerHTML = links.map(link => `<button type="button" class="walk-hotspot" data-walk-to="${link.id}" data-angle="${link.angle}" hidden>${icon('arrow')}${nodes.get(link.id).title}</button>`).join('');
    if (nodes.get(currentId).place) hotspots.insertAdjacentHTML('beforeend', `<button type="button" class="walk-hotspot walk-info-marker" data-angle="0" data-walk-detail hidden>${icon('pin')}تفاصيل المكان</button>`);
    document.querySelector('#walk-actions').innerHTML = nodes.get(currentId).place
      ? '<button type="button" class="btn btn-cream" data-walk-detail>صور وتفاصيل المكان</button>'
      : '';
    updateDirections(links);
  }

  function pathAt(direction, links = adjacent(currentId)) {
    const target = yaw + directionAngles[direction];
    const matches = links.map(link => ({link,offset:angularDistance(link.angle - target)}))
      .filter(({offset}) => offset >= -45 && offset < 45)
      .sort((a,b) => Math.abs(a.offset) - Math.abs(b.offset));
    return matches[0]?.link ?? null;
  }

  function updateDirections(links) {
    const ready = stage.classList.contains('walk-ready');
    for (const button of directionButtons) {
      const path = pathAt(button.dataset.direction, links);
      button.hidden = !ready || !path;
      button.title = path ? nodes.get(path.id).title : 'لا يوجد ممر في هذا الاتجاه';
      if (path) button.dataset.target = path.id;
      else delete button.dataset.target;
    }
  }

  function paint() {
    repaintPending = false;
    if (!mounted) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const spread = Math.min(.8, 1.48 / (width / height));
    if (panorama) panorama.draw(width, height, yaw, pitch, spread);
    else stage.style.backgroundPosition = ((yaw + 540) % 360) / 360 * 100 + '% center';
    updateDirections();
    const visiblePaths = new Set(directionButtons.filter(button => !button.hidden).map(button => button.dataset.target));
    const tilt = pitch * rad;
    for (const button of hotspots.querySelectorAll('[data-angle]')) {
      const relative = angularDistance(Number(button.dataset.angle) - yaw) * rad;
      const altitude = (button.hasAttribute('data-walk-detail') ? -2 : -11) * rad;
      const x = Math.cos(altitude) * Math.sin(relative);
      const y = Math.sin(altitude);
      const z = Math.cos(altitude) * Math.cos(relative);
      const cameraZ = Math.sin(tilt) * y + Math.cos(tilt) * z;
      const cameraY = Math.cos(tilt) * y - Math.sin(tilt) * z;
      const left = 50 + 50 * x / (cameraZ * spread * width / height);
      const top = 50 - 50 * cameraY / (cameraZ * spread);
      button.hidden = visiblePaths.has(button.dataset.walkTo) || cameraZ <= 0 || left < 13 || left > 87 || top < 13 || top > 87;
      if (button.hidden) continue;
      button.style.left = left + '%';
      button.style.top = top + '%';
      button.style.setProperty('--walk-heading', (90 + relative / rad) + 'deg');
    }
  }

  function queuePaint() {
    if (repaintPending) return;
    repaintPending = true;
    requestAnimationFrame(paint);
  }

  async function moveTo(id) {
    if (!nodes.has(id)) return;
    currentId = id;
    yaw = 0;
    pitch = 0;
    const token = ++viewToken;
    walkDetails.hidden = true;
    document.querySelector('#walk-location').textContent = nodes.get(id).title;
    resetButton.hidden = id === 'entry';
    walkState.hidden = false;
    walkState.textContent = 'جارٍ فتح المشهد…';
    stage.classList.remove('walk-ready');
    paintNavigation();
    try {
      const image = await loadImage(id);
      if (token !== viewToken) return;
      stage.style.backgroundImage = 'url("' + image.src + '")';
      try { panorama?.setImage(image); } catch { panorama = null; }
      stage.classList.toggle('walk-flat', !panorama);
      walkState.hidden = true;
      stage.classList.add('walk-ready');
      queuePaint();
    } catch {
      if (token !== viewToken) return;
      walkState.textContent = 'تعذّر فتح المشهد.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'حاول مرة ثانية';
      retry.dataset.walkTo = id;
      walkState.append(' ', retry);
    }
  }

  function mountAt(id) {
    if (!mounted) {
      mounted = true;
      panorama = createPanorama(canvas);
    }
    moveTo(id);
  }

  function goToWalk(id) {
    mountAt(id);
    if (location.hash !== '#nursery') history.pushState(null, '', '#nursery');
    stage.focus({preventScroll:true});
    document.querySelector('#nursery').scrollIntoView({block:'start'});
  }

  walk.addEventListener('click', event => {
    const next = event.target.closest('[data-walk-to]');
    const direction = event.target.closest('[data-direction]');
    if (next || direction?.dataset.target) {
      stage.focus({preventScroll:true});
      moveTo(next?.dataset.walkTo ?? direction.dataset.target);
    }
    if (event.target.closest('[data-walk-detail]')) showDetails();
  });
  resetButton.addEventListener('click', () => {
    stage.focus({preventScroll:true});
    moveTo('entry');
  });
  document.addEventListener('aykah:restart-tour', () => {
    if (mounted) moveTo('entry');
  });
  const visibility = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    visibility.disconnect();
    if (!mounted) mountAt('entry');
  }, {rootMargin:'240px 0px'});
  visibility.observe(stage);
  stage.addEventListener('pointerdown', event => {
    if (event.target.closest('button') || !event.isPrimary || event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    drag = {pointer:event.pointerId, x:event.clientX, y:event.clientY, yaw, pitch};
  });
  stage.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    yaw = angularDistance(drag.yaw - (event.clientX - drag.x) * .28);
    pitch = Math.max(-55, Math.min(55, drag.pitch + (event.clientY - drag.y) * .2));
    queuePaint();
  });
  stage.addEventListener('lostpointercapture', () => {drag = undefined;});
  stage.addEventListener('keydown', event => {
    const turns = {ArrowLeft:-16,ArrowRight:16};
    if (event.target !== stage || !(event.key in turns || event.key === 'ArrowUp' || event.key === 'ArrowDown')) return;
    event.preventDefault();
    if (event.key in turns) yaw = angularDistance(yaw + turns[event.key]);
    else pitch = Math.max(-55, Math.min(55, pitch + (event.key === 'ArrowUp' ? 12 : -12)));
    queuePaint();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    panorama = null;
    stage.classList.add('walk-flat');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    panorama = createPanorama(canvas);
    if (mounted) moveTo(currentId);
  });
  new ResizeObserver(queuePaint).observe(stage);
})();
