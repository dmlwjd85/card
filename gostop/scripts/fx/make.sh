#!/usr/bin/env bash
# 효과 그림을 처음부터 다시 굽는다. numpy scipy pillow opencv와 bpy(블렌더)가 있어야 한다.
#   bash make.sh <작업 폴더>      (작업 폴더에 YeonSung-Regular.ttf를 먼저 넣는다)
set -e
H="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$1/o"; cd "$1"; export FONT="$PWD/YeonSung-Regular.ttf"
python3 "$H/vol.py" boom.png boom_미리보기.png 21; python3 "$H/splat.py" splat.png splat_미리보기.png; python3 "$H/bits.py"
for k in coin petal broom bomb; do "${BPY:-python3}" "$H/obj.py" $k; done
python3 "$H/letter.py" words jjok='쪽!'=pink ttadak='따닥!'=gold ppuk='쌌다!'=ink jappuk='자뻑!'=gold eat='먹었다!'=gold bomb='폭탄!'=fire shake='흔들기!'=jade sweep='싹쓸이!'=jade \
  go1='원고!'=gold go2='투고!'=fire go3='쓰리고!'=fire go4='못먹어도 고!'=fire stop='스톱!'=red godori='고도리!'=green hongdan='홍단!'=red cheongdan='청단!'=blue chodan='초단!'=green \
  samgwang='삼광!'=pearl bisamgwang='비삼광!'=blue sagwang='사광!'=pearl ogwang='오광!'=pearl nagari='나가리'=grey sell='광팔이!'=gold pibak='피박!'=ink gwangbak='광박!'=ink gobak='고박!'=ink meongtta='멍따!'=ink joker='조커!'=pearl cheotppuk='첫뻑!'=gold yeonppuk='연뻑!'=fire samyeonppuk='삼연뻑!'=fire samppuk='삼뻑!'=pearl cheotttadak='첫따닥!'=gold chongtong='총통!'=pearl baepan='배판!'=red
python3 "$H/export.py" . "$H/../../src/art"
