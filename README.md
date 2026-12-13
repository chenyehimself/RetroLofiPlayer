# 🎧 Retro Lofi Player

A retro-inspired lo-fi audio player built for the web.  
This project explores the intersection of **music, interaction, and minimal visual design**, presenting a nostalgic listening experience through simple web technologies.

🌐 **Live Demo**  
https://chenyehimself.github.io/RetroLofiPlayer/

---

## ✨ Features

- 🎵 Lo-fi inspired audio playback  
- 🕹️ Retro visual and interaction style  
- 🌐 Fully web-based (no installation required)  
- ⚡ Lightweight and fast loading  
- 🎨 Minimal UI focused on listening experience  
- 🎙️ **Live input**: run any playing audio (YouTube, Spotify, games…) through the lo-fi filter and reverb  

---

## 🎙️ Live Input

Open the controls (⚙️ or `H`) and use the **Live input** row. There are two ways in.

**1. Capture tab audio (easiest, Chrome / Edge on desktop)**
1. Click **Capture tab audio**.
2. Pick the tab that's playing (YouTube, open.spotify.com…) and turn on **Share tab audio**.
3. The original tab is muted automatically, so you only hear the lo-fi version.

On Windows you can pick **Entire screen** and tick **Share system audio** to catch desktop apps too; mute the source yourself if you hear it twice. Firefox, Safari and phones can't capture audio this way, so use method 2.

**2. Virtual audio cable (any app, any modern browser)**
1. Install a loopback driver: [BlackHole 2ch](https://existential.audio/blackhole/) on macOS or [VB-Cable](https://vb-audio.com/Cable/) on Windows.
2. Send the apps you want to lo-fi into the cable:
   - macOS: set **BlackHole 2ch** as the system output (Sound settings or Audio MIDI Setup).
   - Windows: either set **CABLE Input** as the system output, or in **Settings → System → Sound → Volume mixer** set only the apps you want to **CABLE Input**.
3. In the player pick the cable (**BlackHole 2ch** / **CABLE Output**) from the input list and click **Use device**. Allow microphone access when asked.
4. Set the player's **Output** list to your real speakers or headphones, so the lo-fi sound doesn't go back into the cable. (The Output list needs Chrome or Edge 110+. In other browsers, route only the source apps to the cable and keep the browser on your speakers.)

Echo cancellation, noise suppression and auto-gain are turned off so the music isn't damaged. Expect a small delay.

In live mode the play button mutes and unmutes, and seek and speed are hidden because it's a live stream. **Stop live** or loading a file returns to file playback.

---

## 🛠️ Built With

- **HTML5** – structure and audio support  
- **CSS3** – retro-inspired styling  
- **JavaScript** – interaction logic  
- **p5.js** – creative coding for visuals and audio control  
- **GitHub Pages** – deployment and hosting  

---

## 🎼 Concept

*Retro Lofi Player* is designed as a small experiment in digital music presentation.  
Rather than maximizing features, the project emphasizes:

- Slowness and atmosphere  
- Nostalgia through interface design  
- Music as a space, not a tool  

This project was created as part of an exploration into **music, technology, and interactive media**.

---

## 🚀 Getting Started (Local)

If you want to run the project locally:

```bash
git clone https://github.com/chenyehimself/RetroLofiPlayer.git
cd RetroLofiPlayer
```

Then serve the folder (live input and p5.sound need http, not `file://`):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```
