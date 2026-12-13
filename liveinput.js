// --- Live input: route external audio through the lo-fi chain ---
// Two sources:
//   1) Tab / system audio via getDisplayMedia (Chrome / Edge desktop)
//   2) An audio input device via getUserMedia, e.g. a virtual cable
//      (BlackHole on macOS, VB-Cable on Windows)
// Chain: MediaStreamSource -> liveGain -> lofiFilter -> (Reverb) -> master
//
// This file is loaded after sketch.js and only hooks into it from the
// outside (extra listeners + a draw() wrapper), so sketch.js stays untouched.

const live = {
  active: false,
  kind: null,        // 'tab' | 'device'
  stream: null,
  source: null,      // MediaStreamAudioSourceNode
  gain: null,        // GainNode (volume + mute)
  muted: false,
};

/* ------------------- capability checks ------------------- */
function liveCanCaptureTab(){
  return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
}
function liveCanUseDevice(){
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

/* ------------------- UI helpers ------------------- */
function liveEl(id){ return document.getElementById(id); }

function liveStatus(msg, isError){
  const el = liveEl('live-status');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('error', !!isError);
}

function liveSetPlayButton(playing){
  const btn = liveEl('pause-play');
  if (!btn) return;
  btn.classList.toggle('playing', playing);
  btn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
}

function liveUpdateUI(){
  document.body.classList.toggle('live-mode', live.active);
  const stopBtn = liveEl('live-stop');
  if (stopBtn) stopBtn.disabled = !live.active;
  const disp = liveEl('progressDisplay');
  if (live.active && disp){
    disp.textContent = live.muted ? 'LIVE · muted'
      : (live.kind === 'tab' ? 'LIVE · tab audio' : 'LIVE · input device');
  }
}

/* ------------------- audio chain ------------------- */
// Apply the Lo-Fi switch / cutoff / reso to the shared filter.
function liveApplyLofi(){
  if (!lofiFilter) return;
  if (liveEl('lofi-enable').checked){
    lofiFilter.freq(getCutoffFromSlider());
    lofiFilter.res(Number(liveEl('lofi-reso').value));
  } else {
    lofiFilter.freq(22050);
    lofiFilter.res(0.001);
  }
}

// Route the filter output to master, optionally through the reverb.
function liveApplyRouting(){
  rvb.enabled = liveEl('rvb-enable').checked;
  if (rvb.enabled) enableReverb(); else disableReverb();
  amp.setInput();
}

function liveApplyVolume(){
  if (!live.gain) return;
  const v = live.muted ? 0 : Number(liveEl('volume').value);
  live.gain.gain.setTargetAtTime(v, getAudioContext().currentTime, 0.02);
}

// Pause any file that is playing so the two sources don't mix.
function livePauseFile(){
  if (typeof uploadedSound === 'undefined' || !uploadedSound || !uploadedSound.isLoaded()) return;
  if (uploadedSound.isPlaying()){
    seekTime = uploadedSound.currentTime();
    uploadedSound.pause();
  }
  isPaused = true;
}

async function liveStart(stream, kind){
  const tracks = stream.getAudioTracks();
  if (!tracks.length){
    stream.getTracks().forEach(t => t.stop());
    throw new Error(kind === 'tab'
      ? 'No audio was shared. Pick a tab and turn on "Share tab audio".'
      : 'The selected device has no audio track.');
  }

  liveStop(true); // tear down any previous live source

  const ctx = getAudioContext();
  await ctx.resume();

  // Only the audio track matters; drop video from screen capture.
  stream.getVideoTracks().forEach(t => t.stop());

  live.stream = stream;
  live.kind = kind;
  live.muted = false;
  live.source = ctx.createMediaStreamSource(new MediaStream(tracks));
  live.gain = ctx.createGain();
  live.source.connect(live.gain);

  livePauseFile();

  try { lofiFilter.disconnect(); } catch(e){}
  live.gain.connect(lofiFilter.input);
  liveApplyLofi();
  liveApplyRouting();
  liveApplyVolume();

  // User clicked the browser's "Stop sharing" or unplugged the device.
  tracks.forEach(t => t.addEventListener('ended', () => {
    if (live.stream === stream) liveStop();
  }));

  live.active = true;
  liveSetPlayButton(true);
  liveUpdateUI();
  ripples = [];
  lastEmitMs = millis();
}

function liveStop(silent){
  if (live.source){ try { live.source.disconnect(); } catch(e){} }
  if (live.gain){ try { live.gain.disconnect(); } catch(e){} }
  if (live.stream){ live.stream.getTracks().forEach(t => t.stop()); }
  const wasActive = live.active;
  live.active = false;
  live.stream = live.source = live.gain = null;
  live.kind = null;
  if (silent) return;

  liveUpdateUI();
  liveSetPlayButton(false);
  if (wasActive) liveStatus('Live input stopped.');

  // Restore the file's progress text if one is loaded.
  const disp = liveEl('progressDisplay');
  if (disp){
    if (typeof uploadedSound !== 'undefined' && uploadedSound && uploadedSound.isLoaded()){
      disp.textContent = formatTime(seekTime) + ' / ' + formatTime(uploadedSound.duration());
    } else {
      disp.textContent = '0:00 / 0:00';
    }
  }
}

/* ------------------- method 1: tab / system audio ------------------- */
async function liveCaptureTab(){
  if (!liveCanCaptureTab()){
    liveStatus('This browser can\'t capture tab audio. Use Chrome or Edge on a computer, or use an input device below.', true);
    return;
  }
  liveStatus('Pick a tab in the share dialog and turn on "Share tab audio".');
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, // required by Chrome; dropped right after capture
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        suppressLocalAudioPlayback: true, // mute the source tab so you only hear the lo-fi version
        restrictOwnAudio: true,           // keep this page out of system-audio capture (no feedback)
      },
      systemAudio: 'include',
      selfBrowserSurface: 'exclude',
      preferCurrentTab: false,
    });
    await liveStart(stream, 'tab');
    closeControlsDrawer();

    const settings = stream.getAudioTracks()[0] && stream.getAudioTracks()[0].getSettings
      ? stream.getAudioTracks()[0].getSettings() : {};
    const surface = (stream.getVideoTracks()[0] && stream.getVideoTracks()[0].getSettings
      ? stream.getVideoTracks()[0].getSettings().displaySurface : '') || '';
    if (surface === 'browser' && settings.suppressLocalAudioPlayback){
      liveStatus('Capturing tab audio. The original tab is muted for you.');
    } else {
      liveStatus('Capturing audio. Mute the original source (tab or system volume) so you only hear the lo-fi version. Don\'t play this page into itself.');
    }
  } catch (err){
    if (err && err.name === 'NotAllowedError'){
      liveStatus('Sharing was cancelled.', true);
    } else {
      liveStatus('Couldn\'t capture audio: ' + (err && err.message ? err.message : err), true);
    }
  }
}

/* ------------------- method 2: input device / virtual cable ------------------- */
async function liveRefreshDevices(){
  const sel = liveEl('live-device');
  if (!sel || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  const prev = sel.value;
  const devices = (await navigator.mediaDevices.enumerateDevices())
    .filter(d => d.kind === 'audioinput');

  sel.innerHTML = '';
  if (!devices.length){
    sel.add(new Option('No input devices found', ''));
    return;
  }
  const hasLabels = devices.some(d => d.label);
  devices.forEach((d, i) => {
    sel.add(new Option(d.label || ('Input ' + (i + 1)), d.deviceId));
  });
  if (!hasLabels){
    sel.add(new Option('Allow access to see device names…', '__ask__'), 0);
    sel.value = '__ask__';
  }
  // Keep the previous choice, else prefer a known virtual cable.
  const cable = devices.find(d => /blackhole|vb-?cable|cable output|loopback|soundflower|voicemeeter/i.test(d.label));
  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
  else if (cable) sel.value = cable.deviceId;
}

async function liveUseDevice(){
  if (!liveCanUseDevice()){
    liveStatus('This browser can\'t open audio input devices.', true);
    return;
  }
  const sel = liveEl('live-device');
  let deviceId = sel ? sel.value : '';
  if (deviceId === '__ask__') deviceId = '';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        // Voice cleanup would wreck music, so turn it all off.
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: { ideal: 2 },
        latency: { ideal: 0 },
      },
    });
    await liveStart(stream, 'device');
    await liveRefreshDevices(); // labels are visible once permission is granted
    await liveRefreshOutputs();
    const label = stream.getAudioTracks()[0].label || 'input device';
    if (sel){
      const id = stream.getAudioTracks()[0].getSettings().deviceId;
      if (id) sel.value = id;
    }
    liveStatus('Listening to "' + label + '". Send your apps to this cable and set the player\'s Output to your speakers.');
    closeControlsDrawer();
  } catch (err){
    if (err && err.name === 'NotAllowedError'){
      liveStatus('Microphone permission was denied. Allow it in the address bar to use an input device.', true);
    } else if (err && err.name === 'OverconstrainedError'){
      liveStatus('That device is no longer available. Pick another one.', true);
      liveRefreshDevices();
    } else {
      liveStatus('Couldn\'t open the device: ' + (err && err.message ? err.message : err), true);
    }
  }
}

/* ------------------- output device (avoid feedback loops) ------------------- */
// When the system output is the virtual cable, this page must play to the
// real speakers instead, or it would feed itself. AudioContext.setSinkId
// (Chrome / Edge 110+) lets us pick that.
function liveCanPickOutput(){
  return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
}

async function liveRefreshOutputs(){
  const sel = liveEl('live-output');
  if (!sel || !liveCanPickOutput()) return;
  const prev = sel.value;
  const outs = (await navigator.mediaDevices.enumerateDevices())
    .filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default');
  sel.innerHTML = '';
  sel.add(new Option('Output: system default', ''));
  outs.forEach((d, i) => sel.add(new Option('Output: ' + (d.label || ('Device ' + (i + 1))), d.deviceId)));
  if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
}

async function liveSetOutput(){
  const id = liveEl('live-output').value;
  try {
    await getAudioContext().setSinkId(id);
    liveStatus(id ? 'Player output set to "' + liveEl('live-output').selectedOptions[0].text.replace(/^Output: /, '') + '".' : 'Player output follows the system default.');
  } catch (err){
    liveStatus('Couldn\'t switch output: ' + (err && err.message ? err.message : err), true);
  }
}

/* ------------------- hooks into sketch.js ------------------- */
function liveInitUI(){
  const tabBtn = liveEl('live-tab');
  const devBtn = liveEl('live-device-use');
  const stopBtn = liveEl('live-stop');

  if (!liveCanCaptureTab()){
    tabBtn.disabled = true;
    tabBtn.title = 'Needs Chrome or Edge on a computer';
  }
  if (!liveCanUseDevice()){
    devBtn.disabled = true;
    liveEl('live-device').disabled = true;
  }
  if (!liveCanCaptureTab() && !liveCanUseDevice()){
    liveStatus('Live input isn\'t supported in this browser.', true);
  }

  tabBtn.addEventListener('click', liveCaptureTab);
  devBtn.addEventListener('click', liveUseDevice);
  stopBtn.addEventListener('click', () => liveStop());
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener){
    navigator.mediaDevices.addEventListener('devicechange', liveRefreshDevices);
  }
  liveRefreshDevices();

  const outSel = liveEl('live-output');
  if (liveCanPickOutput()){
    outSel.hidden = false;
    outSel.addEventListener('change', liveSetOutput);
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener){
      navigator.mediaDevices.addEventListener('devicechange', liveRefreshOutputs);
    }
    liveRefreshOutputs();
  }

  // Effects controls also drive the live chain.
  ['lofi-enable', 'lofi-cutoff', 'lofi-reso'].forEach(id => {
    liveEl(id).addEventListener(id === 'lofi-enable' ? 'change' : 'input', () => {
      if (live.active) liveApplyLofi();
    });
  });
  liveEl('rvb-enable').addEventListener('change', () => {
    if (live.active) liveApplyRouting();
  });
  liveEl('volume').addEventListener('input', () => {
    if (live.active) liveApplyVolume();
  });

  // Loading a file leaves live mode.
  liveEl('fileInput').addEventListener('change', () => {
    if (live.active) liveStop();
  });

  // In live mode the play button mutes / unmutes. A window capture
  // listener runs before sketch.js's handler, which only knows about files.
  window.addEventListener('mousedown', (e) => {
    if (!live.active || !e.target.closest || !e.target.closest('#pause-play')) return;
    e.stopImmediatePropagation();
    closeControlsDrawer();
    live.muted = !live.muted;
    liveApplyVolume();
    liveSetPlayButton(!live.muted);
    liveUpdateUI();
  }, true);
}

// Wrap p5's draw(): in live mode, animate from the live level and skip
// the file progress bar.
const __fileDraw = window.draw;
window.draw = function(){
  if (!live.active) return __fileDraw();

  clear();
  const raw = live.muted ? 0 : amp.getLevel();
  displayLevel = lerp(displayLevel, raw, LEVEL_SMOOTH);

  const targetVel = live.muted ? 0 : (BASE_VEL + VEL_GAIN * displayLevel);
  discVel = lerp(discVel, targetVel, VEL_SMOOTH);
  discAngle += discVel * (deltaTime / 1000);

  if (!live.muted){
    const now = millis();
    if (now - lastEmitMs >= 1000 / EMIT_HZ){
      ripples.push({
        r: map(displayLevel, 0, 1, 40, 110),
        a0: map(displayLevel, 0, 1, 90, 220),
        age: 0, life: RIPPLE_LIFE,
      });
      lastEmitMs = now;
    }
  }

  drawVinylAndNeon(displayLevel);
  drawRipples();
  document.body.classList.toggle('has-level', (displayLevel || 0) > 0.02);
};

if (document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', liveInitUI);
} else {
  liveInitUI();
}
