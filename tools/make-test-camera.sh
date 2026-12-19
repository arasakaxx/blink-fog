#!/bin/sh
# tools/make-test-camera.sh clip.mp4 out.mjpeg : a clip for Chromium's fake camera, frame number burned in as 12 black/white squares.
F=""; i=0; while [ $i -lt 12 ]; do F="$F,drawbox=x=$((i*40)):y=0:w=40:h=40:color=white:t=fill:enable='mod(trunc(n/$((1<<i)))\,2)'"; i=$((i+1)); done
ffmpeg -y -v error -i "$1" -vf "fps=30,scale=1280:720,drawbox=x=0:y=0:w=520:h=40:color=black:t=fill$F" -q:v 3 -an -f mjpeg "$2"
