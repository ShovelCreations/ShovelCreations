// YouTube playback through the official IFrame Player API only (visible player, no audio extraction).
// Looks like an <audio> element to app.js: paused, currentTime, duration, play(), pause(), events.
let apiReady;
const loadApi = () => apiReady || (apiReady = new Promise(res => {
  window.onYouTubeIframeAPIReady = res;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
}));

export class YtAudio extends EventTarget {
  constructor(host) { super(); this.host = host; this.p = null; this.vid = ''; this.paused = true; this.timer = 0; this.playbackRate = 1; }
  get src() { return this.vid; }
  getAttribute(k) { return k === 'src' ? this.vid : null; }
  get currentTime() { return this.p && this.p.getCurrentTime ? this.p.getCurrentTime() : 0; }
  set currentTime(v) { if (this.p && this.p.seekTo) this.p.seekTo(v, true); }
  get duration() { return this.p && this.p.getDuration ? this.p.getDuration() || NaN : NaN; }
  emit(n) { this.dispatchEvent(new Event(n)); }
  async load(vid) {
    this.vid = vid; this.host.hidden = false;
    await loadApi();
    if (this.vid !== vid) return;
    if (this.p) { this.p.loadVideoById(vid); return; }
    await new Promise(res => {
      this.p = new window.YT.Player(this.host.querySelector('div'), {
        width: 200, height: 200, videoId: vid, playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: () => { this.p.playVideo(); res(); },
          onError: () => this.emit('error'),
          onStateChange: e => {
            const S = window.YT.PlayerState;
            if (e.data === S.PLAYING) { this.paused = false; this.emit('play'); this.emit('playing'); this.tick(true); }
            else if (e.data === S.PAUSED) { this.paused = true; this.emit('pause'); this.tick(false); }
            else if (e.data === S.ENDED) { this.paused = true; this.tick(false); this.emit('pause'); this.emit('ended'); }
          }
        }
      });
    });
  }
  tick(on) { clearInterval(this.timer); if (on) this.timer = setInterval(() => this.emit('timeupdate'), 500); }
  play() { if (this.p && this.p.playVideo) this.p.playVideo(); return Promise.resolve(); }
  pause() { if (this.p && this.p.pauseVideo) this.p.pauseVideo(); }
  stop() { this.vid = ''; this.tick(false); if (this.p && this.p.stopVideo) this.p.stopVideo(); this.paused = true; this.host.hidden = true; }
}
