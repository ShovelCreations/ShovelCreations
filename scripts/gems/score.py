# Score little-known Audius songs for catchiness with MTG Essentia models (ONNX).
# models (CC BY-NC-ND 4.0, essentia.upf.edu/models): discogs-effnet-bsdynamic-1 + engagement_regression, approachability_regression,
#   danceability, mood_party (-discogs-effnet-1) .onnx files in scripts/gems/models/
# usage:uv run --no-project --python 3.12 --with onnxruntime --with numpy --with librosa python scripts/gems/score.py [N] [MAXPLAYS]
import json, os, subprocess, sys, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import numpy as np, librosa, onnxruntime as ort

D = os.path.dirname(os.path.abspath(__file__)); M = os.path.join(D, 'models')
API, APP, UA = 'https://api.audius.co/v1', 'niche', 'niche-gems/1.0'
N = int(sys.argv[1]) if len(sys.argv) > 1 else 40
MAXPLAYS = int(sys.argv[2]) if len(sys.argv) > 2 else 3000
MAXFOLLOWERS = 100000
GENRES = ['Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'House', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Ambient', 'Techno', 'Trap', 'Jazz', 'Folk', 'Acoustic',
          'Experimental', 'Dubstep', 'Drum & Bass', 'Funk', 'Soundtrack', 'Latin', 'Deep House', 'Tech House', 'Trance', 'Hyperpop', 'Soul', 'Reggae', 'Metal', 'Punk']

def get(path, **q):
    q['app_name'] = APP
    req = urllib.request.Request(f'{API}{path}?{urllib.parse.urlencode(q)}', headers={'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)['data']

def candidates():
    # GEMS_SKIP = file of already-scored ids (one per line), so scheduled runs only score new songs
    sk = os.environ.get('GEMS_SKIP'); seen = set(open(sk).read().split()) if sk and os.path.exists(sk) else set()
    out, lists = [], []
    def add(path, **q):
        try: lists.append(get(path, **q))
        except Exception as e: print('skip list', path, q, e)
    for off in (0, 100, 200): add('/tracks/trending/underground', limit=100, offset=off)
    for g in GENRES:
        for when in ('week', 'month', 'year'):  # week = freshest uploads first
            add('/tracks/trending', genre=g, time=when, limit=100)
        for off in range(0, 500, 100): add('/tracks/search', genre=g, sort_method='recent', limit=100, offset=off)  # new uploads, often 0 plays yet
    rr = [t for i in range(100) for l in lists if i < len(l) for t in [l[i]]]  # round-robin so every genre gets in
    per = {}
    for t in rr:
        if t['id'] in seen or not t.get('is_streamable', True) or t.get('is_stream_gated'): continue
        seen.add(t['id']); who = (t.get('user') or {}).get('id') or ''
        if 'u:' + who in seen or per.get(who, 0) >= 3: continue  # artists with 10 new songs already, or 3 in this run: leave room for others
        small = ((t.get('user') or {}).get('follower_count') or 0) <= MAXFOLLOWERS  # niche rule: small artists only (fields can be null)
        if small and (t.get('play_count') or 0) <= MAXPLAYS and 90 <= (t.get('duration') or 0) <= 480: out.append(t); per[who] = per.get(who, 0) + 1
    return out

# MusiCNN-style input used by discogs-effnet: 16 kHz, 512/256 frames, 96 Slaney mel bands, log10(1 + 10000x)
FB = librosa.filters.mel(sr=16000, n_fft=512, n_mels=96, fmin=0, fmax=8000, htk=False, norm='slaney')
def mel(y):
    S = np.abs(librosa.stft(y, n_fft=512, hop_length=256, window='hann', center=False))
    return np.log10(1 + 10000 * (FB @ S ** 2)).T.astype(np.float32)  # Essentia MelBands default type='power'; frames x 96

def patches(m, size=128, hop=62):
    return np.stack([m[i:i + size] for i in range(0, len(m) - size + 1, hop)])

def audio(tid, dur):
    start = max(0, min(45, dur / 4))
    url = f'{API}/tracks/{tid}/stream?app_name={APP}'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-user_agent', UA, '-ss', str(start), '-t', '75', '-i', url, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'],
                         capture_output=True, timeout=120).stdout
    return np.frombuffer(raw, np.float32)

EFF = ort.InferenceSession(os.path.join(M, 'discogs-effnet-bsdynamic-1.onnx'))
HEADS = {k: ort.InferenceSession(os.path.join(M, f)) for k, f in {
    'engagement': 'engagement_regression-discogs-effnet-1.onnx', 'approachability': 'approachability_regression-discogs-effnet-1.onnx',
    'danceability': 'danceability-discogs-effnet-1.onnx', 'party': 'mood_party-discogs-effnet-1.onnx'}.items()}

def score(y):
    emb = EFF.run(['embeddings'], {'melspectrogram': patches(mel(y))})[0]
    s = {}
    for k, h in HEADS.items():
        a = h.run(None, {'embeddings': emb})[0].mean(0)
        s[k] = float(a[1] if k == 'party' else a[0])  # regression value; danceable = class 0, party = class 1
    s['catchy'] = round(100 * (0.4 * s['engagement'] + 0.3 * s['approachability'] + 0.15 * s['danceability'] + 0.15 * s['party']), 1)
    return s

def main():
    c = candidates(); print(f'{len(c)} candidates with <= {MAXPLAYS} plays; scoring {min(N, len(c))}', flush=True)
    c = c[:N]
    with ThreadPoolExecutor(6) as ex: ys = list(ex.map(lambda t: audio(t['id'], t['duration']), c))
    res = []
    for t, y in zip(c, ys):
        if len(y) < 16000 * 20: print('skip (no audio):', t['title']); continue
        s = score(y)
        s['party_mix'] = round(100 * (s['danceability'] + s['party']) / 2, 1)
        s['chill'] = round(100 * max(0, min(1, s['approachability'])) * (1 - s['party']), 1)
        res.append({'id': t['id'], 'title': t['title'], 'artist': t['user']['name'], 'genre': t.get('genre'), 'plays': t.get('play_count', 0), **s, 'raw': t})
    res.sort(key=lambda r: -r['catchy'])
    json.dump(res, open(os.path.join(D, 'gems.json'), 'w'), indent=1)
    q = lambda v: "'" + str(v).replace("'", "''") + "'"
    keep = ('id', 'title', 'user', 'artwork', 'duration', 'genre', 'mood', 'tags', 'is_streamable')
    with open(os.path.join(D, 'gems.sql'), 'w', encoding='utf-8') as f:
        for r in res:
            raw = json.dumps({k: r['raw'].get(k) for k in keep if k in r['raw']}, ensure_ascii=False)
            f.write(f"INSERT OR REPLACE INTO gems(id, raw, genre, catchy, party, chill, plays, t) VALUES({q(r['id'])},{q(raw)},{q(r['genre'] or '')},{r['catchy']},{r['party_mix']},{r['chill']},{int(r['plays'])},{int(__import__('time').time() * 1000)});\n")
    rows = [{'id': r['id'], 'raw': {k: r['raw'].get(k) for k in keep if k in r['raw']}, 'genre': r['genre'] or '', 'catchy': r['catchy'], 'party': r['party_mix'], 'chill': r['chill'], 'plays': int(r['plays'])} for r in res]
    json.dump({'rows': rows}, open(os.path.join(D, 'gems-load.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'wrote gems.sql ({len(res)} rows); load: npx wrangler d1 execute niche-colisten --remote -c wrangler.niche.jsonc --file scripts/gems/gems.sql')
    print(f"\n{'catchy':>6} {'eng':>5} {'appr':>5} {'dance':>5} {'party':>5} {'plays':>6}  song")
    for r in res: print(f"{r['catchy']:6.1f} {r['engagement']:5.2f} {r['approachability']:5.2f} {r['danceability']:5.2f} {r['party']:5.2f} {r['plays']:6}  {r['title'][:45]} - {r['artist'][:20]} [{r['genre']}]")

if __name__ == '__main__': main()
