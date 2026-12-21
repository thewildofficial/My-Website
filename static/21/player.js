import { addInterval, coveredSeconds, minuteCoverage, cueAt } from './listening.mjs';

const $ = (id) => document.getElementById(id);
const audio = $('audio');
const seek = $('seek');
const storage = {
  get(key) { try { return localStorage.getItem('twenty-one:' + key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem('twenty-one:' + key, value); } catch { /* Playback works without storage. */ } },
};
const format = (seconds) => `${Math.floor(Math.max(0, seconds) / 60).toString().padStart(2, '0')}:${Math.floor(Math.max(0, seconds) % 60).toString().padStart(2, '0')}`;
let episode, cues = [], photos = [], activeCue = -2, captionsOn = true, visualsOn = true;
let lastPhoto = -1, photoGeneration = 0, started = false, restored = false;
let frontMemory = 'memory';
let toastTimer, progressSaveAt = 0, lastTick = null, intervals = [], listenedSeconds = 0, reportAt = 0;
let analyticsOn = storage.get('analytics') !== 'off' && navigator.globalPrivacyControl !== true && navigator.doNotTrack !== '1';
const milestones = new Set();
const reportedMinutes = new Map();
const listeningSession = crypto.randomUUID();
const pendingUmami = [];
let reportedUniqueSeconds = 0;

function toast(message) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}
function event(name, extra = {}) {
  if (!analyticsOn || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
  const data = { episode: 'twenty-one-2026', listening_session: listeningSession, position_seconds: Math.round(audio.currentTime || 0), ...extra };
  if (window.umami) window.umami.track(name, data);
  else pendingUmami.push({ name, data });
  window.gtag?.('event', name, data);
}
function analyticsLabel() { $('analytics-choice').textContent = `Listening analytics ${analyticsOn ? 'on' : 'off'}`; }
function loadAnalytics() {
  if (!analyticsOn || !episode || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
  if (!document.getElementById('umami-script')) {
    const script = document.createElement('script'); script.id = 'umami-script'; script.async = true;
    script.src = 'https://cloud.umami.is/script.js'; script.dataset.websiteId = episode.analytics.umamiWebsiteId;
    script.dataset.autoTrack = 'false';
    script.addEventListener('load', () => {
      if (!analyticsOn) { pendingUmami.length = 0; return; }
      for (const item of pendingUmami.splice(0)) window.umami?.track(item.name, item.data);
    });
    document.head.append(script);
  }
  if (!window.gtag) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', episode.analytics.gaId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    const script = document.createElement('script'); script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(episode.analytics.gaId)}`;
    document.head.append(script);
  }
  window.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  window[`ga-disable-${episode.analytics.gaId}`] = false;
}
analyticsLabel();
$('analytics-choice').addEventListener('click', () => {
  analyticsOn = !analyticsOn; storage.set('analytics', analyticsOn ? 'on' : 'off'); analyticsLabel();
  if (analyticsOn) loadAnalytics();
  else {
    if (episode) window[`ga-disable-${episode.analytics.gaId}`] = true;
    window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
    intervals = []; listenedSeconds = 0; lastTick = null; reportAt = 0; reportedUniqueSeconds = 0;
    reportedMinutes.clear(); pendingUmami.length = 0;
  }
  toast(analyticsOn ? 'Anonymous playback events help measure listening and retention.' : 'Listening analytics disabled on this device.');
});
function report(reason) {
  if (!started || !analyticsOn || listenedSeconds <= reportAt) return;
  event('podcast_listening', {
    reason, listened_seconds: Math.round(listenedSeconds), unique_seconds: Math.round(coveredSeconds(intervals)),
    listened_delta_seconds: Math.round(listenedSeconds - reportAt), unique_delta_seconds: Math.round(coveredSeconds(intervals) - reportedUniqueSeconds),
    duration_seconds: Math.round(audio.duration || episode.duration || 0), speed: audio.playbackRate,
  });
  const endMinute = Math.floor((audio.duration || episode.duration || 0) / 60);
  for (let minute = 0; minute <= endMinute; minute++) {
    const seconds = Math.floor(minuteCoverage(intervals, minute));
    if (seconds > (reportedMinutes.get(minute) || 0)) {
      event('podcast_retention', { minute, seconds_listened: seconds - (reportedMinutes.get(minute) || 0) });
      reportedMinutes.set(minute, seconds);
    }
  }
  reportAt = listenedSeconds;
  reportedUniqueSeconds = coveredSeconds(intervals);
}
function measure() {
  const current = audio.currentTime, now = performance.now();
  if (lastTick && !audio.paused && !audio.seeking) {
    const mediaDelta = current - lastTick.position;
    const wallDelta = (now - lastTick.clock) / 1000;
    // A seek jump is never counted as listening, including when timeupdate follows seeked.
    if (mediaDelta > 0 && mediaDelta <= wallDelta * audio.playbackRate * 1.5 + 0.4) {
      if (analyticsOn) {
        intervals = addInterval(intervals, lastTick.position, current);
        listenedSeconds += Math.min(wallDelta, mediaDelta / audio.playbackRate);
        const coverage = coveredSeconds(intervals) / (audio.duration || Infinity) * 100;
        for (const percent of [10, 25, 50, 75, 90, 95]) if (coverage >= percent && !milestones.has(percent)) {
          milestones.add(percent); event('podcast_coverage', { percent });
        }
        if (listenedSeconds - reportAt >= 30) report('heartbeat');
      }
    }
  }
  lastTick = audio.paused || audio.seeking ? null : { position: current, clock: now };
}
function savePosition() {
  if (Number.isFinite(audio.currentTime) && started) storage.set('position', audio.currentTime);
}
function renderCue() {
  const next = cueAt(cues, audio.currentTime);
  if (next === activeCue) return;
  if (activeCue >= 0) $('transcript').children[activeCue]?.classList.remove('active');
  activeCue = next;
  if (next >= 0) {
    $('caption').textContent = cues[next].text;
    $('transcript').children[next]?.classList.add('active');
  } else if (started) $('caption').textContent = '';
}
async function renderPhoto() {
  // Background listening should use the browser's native audio path without image work.
  if (document.visibilityState === 'hidden') return;
  const index = visualsOn && started && audio.currentTime >= 12 && photos.length ? Math.floor((audio.currentTime - 12) / 18) % (photos.length + 1) : -1;
  if (index === lastPhoto) return;
  lastPhoto = index; const generation = ++photoGeneration;
  if (index < 0 || index === photos.length) {
    $('portrait-stage').classList.remove('show-memory'); $('portrait').removeAttribute('aria-hidden');
    $('memory').setAttribute('aria-hidden', 'true'); $('memory-next').setAttribute('aria-hidden', 'true');
    $('photo-label').textContent = 'FROM THE FAMILY ARCHIVE'; return;
  }
  const photo = photos[index];
  const preload = new Image(); preload.src = photo.src;
  try { await preload.decode(); } catch { return; }
  if (generation !== photoGeneration) return;
  const incoming = frontMemory === 'memory' ? 'memory-next' : 'memory';
  $(incoming).src = photo.src; $(incoming).alt = photo.alt;
  $(incoming).classList.add('is-visible'); $(incoming).removeAttribute('aria-hidden');
  $(frontMemory).classList.remove('is-visible'); $(frontMemory).setAttribute('aria-hidden', 'true'); frontMemory = incoming;
  $('portrait').setAttribute('aria-hidden', 'true');
  $('portrait-stage').classList.add('show-memory'); $('photo-label').textContent = `A MEMORY · ${String(index + 1).padStart(2, '0')} / ${photos.length}`;
  if (photos[index + 1]) { const upcoming = new Image(); upcoming.src = photos[index + 1].src; }
}
function update() {
  const duration = audio.duration;
  if (Number.isFinite(duration) && duration > 0) {
    seek.max = duration;
    if (document.activeElement !== seek) seek.value = audio.currentTime;
    seek.style.setProperty('--progress', `${audio.currentTime / duration * 100}%`);
    seek.setAttribute('aria-valuetext', `${format(audio.currentTime)} of ${format(duration)}`);
    $('total').textContent = format(duration);
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState) {
      try { navigator.mediaSession.setPositionState({ duration, playbackRate: audio.playbackRate, position: Math.min(audio.currentTime, duration) }); } catch { /* Some browsers expose only playback controls. */ }
    }
  }
  $('elapsed').textContent = format(audio.currentTime);
  renderCue(); renderPhoto();
  if (performance.now() - progressSaveAt > 3000) { savePosition(); progressSaveAt = performance.now(); }
}
async function play() {
  try { await audio.play(); }
  catch { $('player-error').hidden = false; $('player-error').textContent = 'The recording could not start. Please tap play to try again.'; }
}
$('play').addEventListener('click', () => audio.paused ? play() : audio.pause());
$('back').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
$('forward').addEventListener('click', () => { audio.currentTime = Math.min(audio.duration, audio.currentTime + 15); });
seek.addEventListener('input', () => { lastTick = null; audio.currentTime = Number(seek.value); update(); });
$('speed').addEventListener('change', () => { lastTick = null; audio.playbackRate = Number($('speed').value); event('podcast_speed', { speed: audio.playbackRate }); });
$('captions').addEventListener('click', () => {
  captionsOn = !captionsOn; $('captions').setAttribute('aria-pressed', captionsOn); $('captions').textContent = `Captions ${captionsOn ? 'on' : 'off'}`;
  $('caption-section').hidden = !captionsOn;
});
$('visuals').addEventListener('click', () => {
  visualsOn = !visualsOn; $('visuals').setAttribute('aria-pressed', visualsOn); $('visuals').textContent = `Memories ${visualsOn ? 'on' : 'off'}`;
  renderPhoto();
});
audio.addEventListener('timeupdate', () => { measure(); update(); });
audio.addEventListener('seeking', () => { lastTick = null; });
audio.addEventListener('seeked', () => { lastTick = null; update(); });
audio.addEventListener('play', () => {
  if (!$('thank-you').hidden) {
    $('thank-you').hidden = true; $('caption-section').hidden = !captionsOn;
    activeCue = -2; renderCue();
  }
  $('play-icon').setAttribute('hidden', ''); $('pause-icon').removeAttribute('hidden'); $('play').setAttribute('aria-label', 'Pause recording');
  $('play-label').textContent = 'Now listening'; $('player-error').hidden = true;
  if (!started) { started = true; event('podcast_start'); }
  lastTick = { position: audio.currentTime, clock: performance.now() };
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
});
audio.addEventListener('pause', () => {
  $('play-icon').removeAttribute('hidden'); $('pause-icon').setAttribute('hidden', ''); $('play').setAttribute('aria-label', 'Play recording');
  $('play-label').textContent = 'Whenever you’re ready'; lastTick = null; savePosition(); report('pause');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
});
audio.addEventListener('ended', () => {
  event('podcast_end', { coverage_percent: Math.round(coveredSeconds(intervals) / audio.duration * 100) });
  report('ended'); storage.set('position', '0'); $('caption').textContent = '';
  $('caption-section').hidden = true;
  $('thank-you').hidden = false;
  $('thank-you').focus({ preventScroll: true });
  $('thank-you').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
});
audio.addEventListener('waiting', () => { $('loading').textContent = 'Buffering…'; lastTick = null; });
audio.addEventListener('playing', () => { $('loading').textContent = ''; lastTick = { position: audio.currentTime, clock: performance.now() }; });
audio.addEventListener('canplay', () => { $('loading').textContent = ''; });
audio.addEventListener('error', () => {
  $('loading').textContent = ''; $('player-error').hidden = false;
  $('player-error').textContent = 'The audio could not load. Check your connection, then tap play to retry.';
});
audio.addEventListener('loadedmetadata', () => {
  if (!restored) {
    const linkTime = new URL(location.href).searchParams.get('t');
    const storedTime = Number(storage.get('position'));
    const time = linkTime !== null ? Number(linkTime) : storedTime;
    if (Number.isFinite(time) && time > 0 && time < audio.duration - 1) {
      audio.currentTime = time; $('resume-label').textContent = `${linkTime !== null ? 'Shared moment' : 'Saved your place'} · ${format(time)}`;
      $('play-label').textContent = 'Pick up here';
    }
    restored = true;
  }
  update();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { savePosition(); report('background'); }
  else { update(); }
});
window.addEventListener('pagehide', () => { savePosition(); report('leave'); });

async function share(moment = false) {
  const url = new URL('/21/', location.origin);
  if (moment) url.searchParams.set('t', String(Math.floor(audio.currentTime)));
  const data = { title: 'Twenty-one — Aban Hasan', text: 'Correspondence to the nations. A recording on turning twenty-one.', url: url.href };
  try {
    if (navigator.share) await navigator.share(data);
    else { await navigator.clipboard.writeText(url.href); toast(moment ? 'Link to this moment copied.' : 'Listening link copied.'); }
    event('podcast_share', { kind: moment ? 'moment' : 'episode' });
  } catch (error) {
    if (error.name !== 'AbortError') { toast(`Share this link: ${url.href}`); }
  }
}
$('share').addEventListener('click', () => share());
$('share-moment').addEventListener('click', () => share(true));
function renderTranscript() {
  const fragment = document.createDocumentFragment();
  cues.forEach((cue, index) => {
    const row = document.createElement('button'); row.type = 'button'; row.className = 'transcript-cue';
    row.dataset.search = cue.text.toLocaleLowerCase();
    const time = document.createElement('time'); time.textContent = format(cue.start);
    const text = document.createElement('span'); text.textContent = cue.text;
    row.append(time, text); row.setAttribute('aria-label', `Play from ${format(cue.start)}: ${cue.text}`);
    row.addEventListener('click', () => { audio.currentTime = cue.start; play(); });
    if (index === activeCue) row.classList.add('active'); fragment.append(row);
  });
  $('transcript').replaceChildren(fragment);
}
$('transcript-search').addEventListener('input', () => {
  const query = $('transcript-search').value.trim().toLocaleLowerCase(); let visible = 0;
  for (const row of $('transcript').children) { row.hidden = !row.dataset.search.includes(query); if (!row.hidden) visible++; }
  $('transcript-status').textContent = query ? `${visible} matching passages` : (episode.transcriptStatus === 'reviewed' ? '' : 'Timed transcript · review in progress');
});
document.addEventListener('keydown', (e) => {
  if (/INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY|A/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || !episode?.audio) return;
  if (e.code === 'Space') { e.preventDefault(); audio.paused ? play() : audio.pause(); }
  if (e.code === 'ArrowLeft') { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 15); }
  if (e.code === 'ArrowRight') { e.preventDefault(); audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 15); }
});
async function getJSON(path) { const response = await fetch(path); if (!response.ok) throw new Error(`${path}: ${response.status}`); return response.json(); }
async function init() {
  try {
    episode = await getJSON('/21/episode.json');
    const results = await Promise.allSettled([getJSON(episode.transcript), getJSON(episode.photos)]);
    if (results[0].status === 'fulfilled') cues = results[0].value;
    if (results[1].status === 'fulfilled') photos = results[1].value;
    if (!photos.length) { visualsOn = false; $('visuals').disabled = true; $('visuals').textContent = 'Cover art'; }
    if (cues.length) {
      renderTranscript(); $('transcript-status').textContent = episode.transcriptStatus === 'reviewed' ? '' : 'Timed transcript · review in progress';
    } else {
      $('captions').disabled = true; $('caption-note').textContent = 'TRANSCRIPT BEING PREPARED';
      $('transcript-panel').hidden = true;
    }
    if (!episode.audio) {
      $('play-label').textContent = 'The recording is being prepared';
      $('player-error').hidden = false; $('player-error').textContent = 'This is a design preview. The complete recording and synchronized transcript will appear here.';
      return;
    }
    audio.src = episode.audio;
    $('play-label').textContent = 'Press play. Stay a while.';
    $('duration-label').textContent = `${Math.round(episode.duration / 60)} MIN`;
    $('total').textContent = format(episode.duration);
    for (const id of ['play', 'back', 'forward', 'seek']) $(id).disabled = false;
    loadAnalytics();
    event('podcast_visit');
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: episode.title, artist: episode.artist, album: 'Correspondence to the nations', artwork: [{ src: new URL('/21/cover-square.jpg', location.origin).href, sizes: '512x512', type: 'image/jpeg' }] });
      for (const [name, handler] of Object.entries({ play, pause: () => audio.pause(), seekbackward: () => { audio.currentTime = Math.max(0, audio.currentTime - 15); }, seekforward: () => { audio.currentTime = Math.min(audio.duration, audio.currentTime + 15); }, seekto: (details) => { audio.currentTime = details.seekTime; } })) {
        try { navigator.mediaSession.setActionHandler(name, handler); } catch { /* Unsupported on this browser. */ }
      }
    }
  } catch {
    $('play-label').textContent = 'Please refresh to load the recording';
    $('player-error').hidden = false; $('player-error').textContent = 'The recording details could not load. Please check your connection and refresh.';
  }
}
init();
