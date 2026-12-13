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
- 🎙️ **Live input**: run anything your computer plays (YouTube, Spotify, games…) through the lo-fi filter and reverb, no install needed  

---

## 🎙️ Live Input

Open the controls (⚙️ or `H`) and use the **Live input** row. Nothing needs installing; it works in Chrome or Edge on a computer.

**Capture system audio** (every app, including the Spotify desktop app)
1. Click **Capture system audio**.
2. Pick **Entire screen**, turn on **Also share system audio**, and click **Share**.
3. On a Mac the first time, allow Chrome under **System Settings → Privacy & Security → Screen & System Audio Recording**, then restart Chrome. System audio sharing needs a recent macOS and Chrome 140 or newer, which also keeps the player from capturing itself.

You'll hear the original sound under the lo-fi one, because muting your computer also mutes what's captured. To hear only the lo-fi version, plug in headphones and pick them in the player's **Output** list, set your computer's sound output to its built-in speakers, and turn those down. Raise **Boost** if the lo-fi gets quiet.

**Capture a tab** (YouTube, open.spotify.com…)
Click **Capture a tab** and pick the tab. The original tab is muted for you, so you only hear the lo-fi version.

**Advanced: audio input device** (optional)
You can also feed in a mic or a virtual cable such as [BlackHole](https://existential.audio/blackhole/) (Mac) or [VB-Cable](https://vb-audio.com/Cable/) (Windows). Send your apps to the cable, pick it under **Advanced**, click **Use device**, and set **Output** to your real speakers. Echo cancellation, noise suppression and auto-gain are turned off so the music isn't damaged.

In live mode the play button mutes and unmutes, and seek and speed are hidden because it's a live stream. **Stop live** or loading a file returns to file playback. Firefox, Safari and phones can't capture audio this way.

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
