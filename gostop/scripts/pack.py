# 짧은 소리들을 한 묶음으로 담는다.
#   python3 pack.py sfx <mp3 폴더> <결과.bin>
#   python3 pack.py voice <wav 폴더> <대사.json> <결과.bin> [kbps] [빠르기]
#   빠르기 1.3이면 목소리 높이는 그대로 두고 1.3배 빨리 말한다(praat-parselmouth가 있어야 한다).
import json, os, struct, subprocess, sys


def mark(t):
    h = 0x811c9dc5
    for c in t.encode(): h = (h ^ c)*0x01000193 & 0xffffffff
    return h


def spoken(path, speed):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', '24000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    if speed == 1: return raw
    import numpy as np, parselmouth
    from parselmouth.praat import call
    # 성대가 한 번 떠는 만큼씩 덜어 내는 방법(PSOLA). 말소리에서는 다른 방법보다 음색이 덜 변한다.
    x = parselmouth.Sound(np.frombuffer(raw, np.float32).astype('float64'), 24000)
    y = call(x, 'Lengthen (overlap-add)', 65, 600, 1/speed).values[0]
    return np.clip(y, -.98, .98).astype(np.float32).tobytes()


kind, src = sys.argv[1:3]; index = {}; body = b''
if kind == 'sfx':
    out = sys.argv[3]
    for f in sorted(os.listdir(src)):
        b = open(f'{src}/{f}', 'rb').read(); index[f[:-4]] = [len(body), len(b)]; body += b
else:
    lines = json.load(open(sys.argv[3], encoding='utf8')); out = sys.argv[4]; k = sys.argv[5] if len(sys.argv) > 5 else '40'; speed = float(sys.argv[6]) if len(sys.argv) > 6 else 1; miss = [n for n in lines if not os.path.exists(f'{src}/{n}.wav')]
    if miss: sys.exit('녹음이 없는 줄: '+', '.join(miss))
    for n, t in lines.items():
        b = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ac', '1', '-ar', '24000', '-i', '-', '-b:a', k+'k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=spoken(f'{src}/{n}.wav', speed), capture_output=True, check=True).stdout; index[n] = [len(body), len(b), mark(t)]; body += b
head = json.dumps(index, ensure_ascii=False, separators=(',', ':')).encode(); os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
open(out, 'wb').write(struct.pack('<I', len(head))+head+body); print(out, len(index), '개', round((len(head)+len(body)+4)/1024), 'KB')
