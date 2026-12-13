// --- Retro Audio Player (p5.js + p5.sound) ---
// 老功放怀旧版 + 算法混响（p5.Reverb）
// 圆盘小幅呼吸；Amplitude 监听 master；可折叠面板；复古拨杆开关

/* ======= 黑胶/光环 & 可视化参数 ======= */
let discAngle = 0, discVel = 0;
const BASE_RPM = 26;
const BASE_VEL = BASE_RPM * Math.PI * 2 / 60;
const VEL_GAIN = 0.6;
const VEL_SMOOTH = 0.12;

let recordGfx;
const RECORD_TEX_SIZE = 1024;
const LABEL_RATIO = 0.40;
const HOLE_RATIO  = 0.022;
const GROOVE_STEP = 3;
const DUST_COUNT  = 120;

/* ======= 播放/声音状态 ======= */
let uploadedSound = null;
let hasTrack = false;      // a file is loaded and ready
let isPaused = true;
let seekTime = 0;          // playhead while paused / pending seek
let isSeeking = false;     // user is dragging the progress bar
let seekHoldUntil = 0;     // ignore stale currentTime() right after a seek

let amp;
let lofiFilter;

/* ======= 水波纹 ======= */
let ripples = [];
let lastEmitMs = 0;
const EMIT_HZ = 2;
const RIPPLE_SPEED = 40;
const RIPPLE_LIFE = 1.8;
const RIPPLE_STROKE = 4;

/* ======= 可视化尺寸（随音量） ======= */
let displayLevel = 0;
const LEVEL_SMOOTH = 0.25;
const DISC_R_MIN = 90;
const DISC_R_MAX = 440;

/* ======= 算法混响（p5.Reverb） ======= */
let reverb;
const rvb = { enabled:false, mix:0.18, room:2.2, decay:2.5 };

const SEEK_STEP = 5;   // seconds for ←/→
const CUTOFF_MIN = 20, CUTOFF_MAX = 20000;

/* ======= DOM 缓存 ======= */
const $ = (id) => document.getElementById(id);
let ui = {};
let lastProgressText = '';

/* ======= 提示条（替代 alert） ======= */
let toastTimer = null;
function showToast(msg){
  const el = ui.toast;
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> el.classList.remove('show'), 3200);
}

/* ======= 折叠面板：开合工具 ======= */
function initDrawerToggle(){
  const panel = ui.panel;
  const toggleBtn = $('drawer-toggle');
  const backdrop = $('drawer-backdrop');

  const open = ()=>{
    panel.classList.add('open');
    panel.inert = false;
    backdrop.classList.add('open');
    toggleBtn.setAttribute('aria-expanded','true');
  };
  const close = ()=>{
    if (panel.contains(document.activeElement)) toggleBtn.focus();
    panel.classList.remove('open');
    panel.inert = true;   // closed drawer is not reachable by Tab
    backdrop.classList.remove('open');
    toggleBtn.setAttribute('aria-expanded','false');
  };
  const toggle = ()=> panel.classList.contains('open') ? close() : open();

  panel.inert = true;
  toggleBtn.addEventListener('click', toggle);
  backdrop.addEventListener('click', close);

  window.__openDrawer__ = open;
  window.__closeDrawer__ = close;
  window.__toggleDrawer__ = toggle;
}
function closeControlsDrawer(){
  if (window.__closeDrawer__) window.__closeDrawer__();
}

/* ======= 键盘快捷键 ======= */
function initShortcuts(){
  document.addEventListener('keydown', (e)=>{
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') { closeControlsDrawer(); return; }

    // Let focused controls keep their native keys (sliders, buttons, file picker)
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    const k = e.key.toLowerCase();
    if (k === 'h'){ e.preventDefault(); window.__toggleDrawer__ && window.__toggleDrawer__(); }
    else if (e.key === ' ' || k === 'k'){ e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowRight'){ e.preventDefault(); seekBy(SEEK_STEP); }
    else if (e.key === 'ArrowLeft'){ e.preventDefault(); seekBy(-SEEK_STEP); }
  });
}

/* ======= p5 基础 ======= */
function setup() {
  createCanvas(windowWidth, windowHeight);

  ui = {
    panel: $('upper-controls'),
    playBtn: $('pause-play'),
    progress: $('progress'),
    progressText: $('progressDisplay'),
    fileInput: $('fileInput'),
    speed: $('speed'),
    volume: $('volume'),
    lofiEnable: $('lofi-enable'),
    lofiCutoff: $('lofi-cutoff'),
    lofiReso: $('lofi-reso'),
    rvbEnable: $('rvb-enable'),
    toast: $('toast'),
  };

  initDrawerToggle();
  initShortcuts();

  amp = new p5.Amplitude();
  lofiFilter = new p5.LowPass();
  reverb = new p5.Reverb();
  reverb.drywet(0);
  amp.setInput(); // 监听 p5.master

  // 预渲染黑胶纹理
  recordGfx = createGraphics(RECORD_TEX_SIZE, RECORD_TEX_SIZE);
  recordGfx.pixelDensity(1);
  prerenderRecordTexture(recordGfx);

  /* ---------- 绑定 UI ---------- */
  ui.speed.addEventListener('input', () => {
    const v = Number(ui.speed.value);
    if (isReady()) uploadedSound.rate(v);
    $('speedDisplay').textContent = v.toFixed(1) + 'x';
  });

  ui.volume.addEventListener('input', () => {
    const v = Number(ui.volume.value);
    if (isReady()) uploadedSound.setVolume(v);
    $('volumeDisplay').textContent = v.toFixed(2);
  });

  // Lo-Fi 开关/参数
  ui.lofiEnable.addEventListener('change', applyLofi);
  ui.lofiCutoff.addEventListener('input', () => {
    $('lofi-cutoff-display').textContent = getCutoffFromSlider().toFixed(0) + ' Hz';
    applyLofi();
  });
  ui.lofiReso.addEventListener('input', () => {
    $('lofi-reso-display').textContent = Number(ui.lofiReso.value).toFixed(2) + ' Q';
    applyLofi();
  });

  ui.fileInput.addEventListener('change', () => {
    const file = ui.fileInput.files[0];
    if (!file) return;
    if (file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name)) {
      getAudioContext().resume(); // unlock audio inside the user gesture (iOS)
      handleUploadedAudio(file);
      closeControlsDrawer();
    } else {
      showToast('Please choose an audio file (MP3, WAV, OGG…)');
    }
  });

  // click (not mousedown) so Enter/Space on the focused button works too
  ui.playBtn.addEventListener('click', () => {
    closeControlsDrawer();
    togglePlay();
  });

  // Progress bar: preview while dragging, seek once on release
  let pendingSeek = null;
  ui.progress.addEventListener('pointerdown', () => { if (hasTrack) { isSeeking = true; loop(); } });
  window.addEventListener('pointerup', () => {
    if (isSeeking) setTimeout(() => { isSeeking = false; }, 0);
  });
  ui.progress.addEventListener('input', () => {
    if (!isReady()) return;
    pendingSeek = Number(ui.progress.value);
    setProgressText(pendingSeek * uploadedSound.duration(), uploadedSound.duration());
  });
  ui.progress.addEventListener('change', () => {
    isSeeking = false;
    const frac = pendingSeek !== null ? pendingSeek : Number(ui.progress.value);
    pendingSeek = null;
    if (!isReady()) return;
    seekTo(frac * uploadedSound.duration());
  });

  // Reverb 拨杆
  ui.rvbEnable.addEventListener('change', () => {
    rvb.enabled = ui.rvbEnable.checked;
    refreshAudioRouting();
  });
  $('rvb-mix').addEventListener('input', () => {
    rvb.mix = Number($('rvb-mix').value);
    $('rvb-mix-display').textContent = rvb.mix.toFixed(2);
    if (reverb) reverb.drywet(rvb.enabled ? rvb.mix : 0);
  });
  $('rvb-room').addEventListener('input', () => {
    rvb.room = Number($('rvb-room').value);
    $('rvb-room-display').textContent = rvb.room.toFixed(1) + ' s';
    if (rvb.enabled && isReady()) applyReverbParams();
  });
  $('rvb-decay').addEventListener('input', () => {
    rvb.decay = Number($('rvb-decay').value);
    $('rvb-decay-display').textContent = rvb.decay.toFixed(1);
    if (rvb.enabled && isReady()) applyReverbParams();
  });

  // Show the real starting cutoff (slider is log-scaled)
  $('lofi-cutoff-display').textContent = getCutoffFromSlider().toFixed(0) + ' Hz';
}

function draw() {
  clear();

  if (isReady() && hasTrack) {
    const duration = uploadedSound.duration();

    // Track finished on its own
    if (!isPaused && !uploadedSound.isPlaying()) onTrackEnded();

    const holding = millis() < seekHoldUntil;
    const usedTime = (isPaused || holding) ? seekTime : uploadedSound.currentTime();

    if (!isSeeking) {
      ui.progress.value = duration > 0 ? usedTime / duration : 0;
      setProgressText(usedTime, duration);
    }

    const raw = isPaused ? 0 : amp.getLevel();
    displayLevel = lerp(displayLevel, raw, LEVEL_SMOOTH);

    const targetVel = isPaused ? 0 : (BASE_VEL + VEL_GAIN * displayLevel);
    discVel = lerp(discVel, targetVel, VEL_SMOOTH);
    discAngle += discVel * (deltaTime / 1000);

    if (!isPaused) {
      const now = millis();
      const intervalMs = 1000 / EMIT_HZ;
      if (now - lastEmitMs >= intervalMs) {
        const r0 = map(displayLevel, 0, 1, 40, 110);
        const a0 = map(displayLevel, 0, 1, 90, 220);
        ripples.push({ r: r0, a0: a0, age: 0, life: RIPPLE_LIFE });
        lastEmitMs = now;
      }
    }
  } else {
    displayLevel = lerp(displayLevel, 0, LEVEL_SMOOTH);
    discVel = lerp(discVel, 0, VEL_SMOOTH);
    discAngle += discVel * (deltaTime / 1000);
  }

  drawVinylAndNeon(displayLevel);
  drawRipples();

  /* ===== 小挂钩：根据电平给 <body> 加类，驱动极光提亮/加速 ===== */
  document.body.classList.toggle('has-level', (displayLevel || 0) > 0.02);

  // Nothing moving: stop redrawing until playback/seek/resize wakes us up
  const idle = (!hasTrack || isPaused) && !isSeeking;
  if (idle && ripples.length === 0 && displayLevel < 0.001 && Math.abs(discVel) < 0.001) {
    noLoop();
  }
}

/* ------------------- 黑胶 + 克制光环 ------------------- */
function drawVinylAndNeon(level){
  const cx = width/2, cy = height/2;

  // 基准 + 小幅呼吸（保留当前基准比例 0.12）
  const base = lerp(DISC_R_MIN, DISC_R_MAX, 0.12);
  const pulsePct = 0.18;
  const pulse = (DISC_R_MAX - DISC_R_MIN) * pulsePct;
  const eased = 1 - Math.pow(1 - constrain(level, 0, 1), 1.8);
  const r = base + pulse * eased;

  push();
  translate(cx, cy);
  rotate(discAngle);
  imageMode(CENTER);
  image(recordGfx, 0, 0, r*2, r*2);
  pop();

  const NEON_A_MIN = 70, NEON_A_MAX = 140;
  const neonA = map(level, 0, 1, NEON_A_MIN, NEON_A_MAX);
  noFill();

  stroke(255, 184, 92, neonA * 0.25);
  strokeWeight(26);
  ellipse(cx, cy, (r*2) + 26, (r*2) + 26);

  stroke(255, 184, 92, neonA * 0.35);
  strokeWeight(16);
  ellipse(cx, cy, (r*2) + 16, (r*2) + 16);

  stroke(255, 234, 208, neonA);
  strokeWeight(8);
  ellipse(cx, cy, r*2, r*2);
}

/* ------------------- 预渲染黑胶 ------------------- */
function prerenderRecordTexture(gfx){
  const s = gfx.width;
  const cx = s/2, cy = s/2;
  gfx.clear();

  gfx.noStroke();
  const baseInner = color(16,19,26);
  const baseOuter = color(10,12,18);
  for(let i=s/2;i>0;i-=2){
    const t = 1 - (i/(s/2));
    gfx.fill( lerpColor(baseOuter, baseInner, 0.2 + 0.8*(1-t)) );
    gfx.ellipse(cx, cy, i*2, i*2);
  }

  gfx.noFill();
  gfx.stroke(160,162,179, 22);
  gfx.strokeWeight(1);
  const outer = s*0.49;
  const inner = s*0.49 * (1 - LABEL_RATIO) * 0.55;
  for(let rad=inner; rad<=outer; rad+=GROOVE_STEP){
    gfx.ellipse(cx, cy, rad*2, rad*2);
  }

  const labelR = (s*0.98) * LABEL_RATIO * 0.5;
  gfx.noStroke();
  gfx.fill(214,167,122, 235);
  gfx.ellipse(cx, cy, labelR*2, labelR*2);

  gfx.noFill();
  gfx.stroke(140,102,64, 120);
  gfx.strokeWeight(2);
  gfx.ellipse(cx, cy, labelR*1.6, labelR*1.6);
  gfx.stroke(140,102,64, 90);
  gfx.ellipse(cx, cy, labelR*1.2, labelR*1.2);

  const holeR = (s*0.98) * HOLE_RATIO * 0.5;
  gfx.noStroke();
  gfx.fill(0,0,0,220);
  gfx.ellipse(cx, cy, holeR*2, holeR*2);

  gfx.noStroke();
  for(let i=0;i<DUST_COUNT;i++){
    const angle = random(TWO_PI);
    const radius = random(s*0.1, s*0.48);
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    const a = random(16,36);
    gfx.fill(230,230,230, a);
    gfx.ellipse(x, y, random(1,2.2), random(1,2.2));
  }
}

/* ------------------- 水波纹 ------------------- */
function drawRipples(){
  noFill();
  strokeWeight(RIPPLE_STROKE);

  const dt = deltaTime / 1000;
  for(let i=ripples.length-1;i>=0;i--){
    const rp = ripples[i];
    rp.age += dt;
    rp.r += RIPPLE_SPEED * dt;

    const t = rp.age / rp.life;
    if(t >= 1){ ripples.splice(i,1); continue; }

    const alpha = (1 - t) * rp.a0;
    stroke(255, alpha);
    ellipse(width/2, height/2, rp.r*2, rp.r*2);
  }
}

/* ------------------- 音频链路 ------------------- */
// 基础：Sound -> LoFi -> master
// 开启 Reverb：LoFi -> Reverb（dry/wet）-> master
function refreshAudioRouting(){
  if (!isReady()) return;

  try { uploadedSound.disconnect(); } catch(e){}
  try { lofiFilter.disconnect(); } catch(e){}

  lofiFilter.process(uploadedSound);

  if (rvb.enabled){
    enableReverb();
  } else {
    disableReverb();
  }

  amp.setInput(); // 监听 master
}

function enableReverb(){
  try { lofiFilter.disconnect(); } catch(e){}
  reverb.connect(); // 确保 Reverb 输出连回 master
  reverb.process(lofiFilter, rvb.room, rvb.decay);
  reverb.drywet(rvb.mix);
}

function disableReverb(){
  try { lofiFilter.disconnect(); } catch(e){}
  lofiFilter.connect();  // 回接 p5.master
  reverb.drywet(0);      // 让 Reverb 静音即可
}

function applyReverbParams(){
  reverb.process(lofiFilter, rvb.room, rvb.decay);
  reverb.drywet(rvb.mix);
}

// Apply the Lo-Fi switch + sliders to the filter (bypass = wide open)
function applyLofi(){
  if (!lofiFilter) return;
  if (ui.lofiEnable.checked) {
    lofiFilter.freq(getCutoffFromSlider());
    lofiFilter.res(Number(ui.lofiReso.value));
  } else {
    lofiFilter.freq(22050);
    lofiFilter.res(0.001);
  }
}

/* ------------------- 加载与控制 ------------------- */
function isReady(){
  return !!(uploadedSound && uploadedSound.isLoaded());
}

function handleUploadedAudio(file){
  if (uploadedSound) {
    try { uploadedSound.stop(); } catch(e){}
    try { uploadedSound.disconnect(); } catch(e){}
    try { uploadedSound.dispose(); } catch(e){}
  }
  hasTrack = false;
  setPlayingUI(false);
  showToast('Loading ' + file.name + '…');

  const snd = loadSound(
    file,
    () => {
      if (snd !== uploadedSound) return; // a newer file was picked meanwhile
      getAudioContext().resume();

      snd.disconnect();
      lofiFilter.process(snd);
      applyLofi();

      rvb.enabled = ui.rvbEnable.checked;
      if (rvb.enabled) enableReverb(); else disableReverb();

      amp.setInput(); // 监听 master

      // keep the current speed/volume sliders
      snd.rate(Number(ui.speed.value));
      snd.setVolume(Number(ui.volume.value));

      hasTrack = true;
      ripples = [];
      displayLevel = 0;
      discVel = 0;
      startAt(0);
      ui.toast.classList.remove('show');
    },
    (err) => {
      if (snd !== uploadedSound) return;
      showToast('Could not load that file. Try an MP3 or WAV.');
      console.error(err);
    }
  );
  uploadedSound = snd;
}

// Start playback from t seconds (also used to resume and to seek)
function startAt(t){
  if (!isReady()) return;
  const duration = uploadedSound.duration();
  t = constrain(t, 0, Math.max(0, duration - 0.05));
  getAudioContext().resume();
  uploadedSound.stop();
  uploadedSound.play(0, Number(ui.speed.value), undefined, t);
  seekTime = t;
  seekHoldUntil = millis() + 150;
  isPaused = false;
  lastEmitMs = millis();
  setPlayingUI(true);
  loop();
}

function pausePlayback(){
  if (!isReady()) return;
  seekTime = uploadedSound.currentTime();
  uploadedSound.pause();
  isPaused = true;
  setPlayingUI(false);
}

function togglePlay(){
  if (!hasTrack) {
    if (uploadedSound && !isReady()) return; // still loading
    showToast('Choose an audio file to start');
    if (window.__openDrawer__) window.__openDrawer__(); // drawer must be open (not inert) for the picker
    ui.fileInput.click();
    return;
  }
  if (isPaused) startAt(seekTime);
  else pausePlayback();
}

function seekTo(t){
  if (!isReady()) return;
  const duration = uploadedSound.duration();
  t = constrain(t, 0, duration);
  ripples.push({ r: 70, a0: 160, age: 0, life: 0.9 });
  if (isPaused) {
    seekTime = t;
    setProgressText(t, duration);
    ui.progress.value = duration > 0 ? t / duration : 0;
    loop();
  } else {
    startAt(t);
  }
}

function seekBy(dt){
  if (!hasTrack || !isReady()) return;
  const now = isPaused ? seekTime : uploadedSound.currentTime();
  seekTo(now + dt);
}

function onTrackEnded(){
  isPaused = true;
  seekTime = 0;
  setPlayingUI(false);
}

function setPlayingUI(playing){
  ui.playBtn.classList.toggle('playing', playing);
  ui.playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  ui.playBtn.dataset.state = playing ? 'playing' : 'paused';
}

function setProgressText(t, duration){
  const txt = formatTime(t) + ' / ' + formatTime(duration);
  if (txt !== lastProgressText) {
    ui.progressText.textContent = txt;
    ui.progress.setAttribute('aria-valuetext', formatTime(t) + ' of ' + formatTime(duration));
    lastProgressText = txt;
  }
}

/* ------------------- 工具 ------------------- */
// Slider is 0..1, mapped on a log scale to 20 Hz..20 kHz
function getCutoffFromSlider(){
  const t = Number(ui.lofiCutoff.value);
  return Math.exp(Math.log(CUTOFF_MIN) + t * (Math.log(CUTOFF_MAX) - Math.log(CUTOFF_MIN)));
}
function formatTime(seconds){
  seconds = Math.max(0, seconds || 0);
  const minutes = floor(seconds / 60);
  const secs = floor(seconds % 60);
  return minutes + ':' + nf(secs, 2, 0);
}
function windowResized(){ resizeCanvas(windowWidth, windowHeight); redraw(); }
