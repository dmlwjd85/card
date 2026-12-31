# 짧은 소리들을 한 묶음으로 담는다.
#   python3 pack.py sfx <mp3 폴더> <결과.bin>
#   python3 pack.py voice <wav 폴더> <대사.json> <결과.bin> [kbps]
import json, os, struct, subprocess, sys


def mark(t):
    h = 0x811c9dc5
    for c in t.encode(): h = (h ^ c)*0x01000193 & 0xffffffff
    return h


kind, src = sys.argv[1:3]; index = {}; body = b''
if kind == 'sfx':
    out = sys.argv[3]
    for f in sorted(os.listdir(src)):
        b = open(f'{src}/{f}', 'rb').read(); index[f[:-4]] = [len(body), len(b)]; body += b
else:
    lines = json.load(open(sys.argv[3], encoding='utf8')); out = sys.argv[4]; k = sys.argv[5] if len(sys.argv) > 5 else '56'; miss = [n for n in lines if not os.path.exists(f'{src}/{n}.wav')]
    if miss: sys.exit('녹음이 없는 줄: '+', '.join(miss))
    for n, t in lines.items():
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{n}.wav', '-ac', '1', '-ar', '24000', '-b:a', k+'k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], capture_output=True, check=True).stdout; index[n] = [len(body), len(b), mark(t)]; body += b
head = json.dumps(index, ensure_ascii=False, separators=(',', ':')).encode(); os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
open(out, 'wb').write(struct.pack('<I', len(head))+head+body); print(out, len(index), '개', round((len(head)+len(body)+4)/1024), 'KB')
