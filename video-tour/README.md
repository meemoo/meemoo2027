# Video tour

The app is filmed by scripts, so a shot can be taken again after any change. You write
the words and record the voice.

```sh
node video-tour/build.ts              # films what is missing, and cuts it together
node video-tour/build.ts 05-wire      # takes one shot again
node video-tour/build.ts all          # takes every shot again
node video-tour/build.ts --vertical   # also makes the version for phones
```

It needs `ffmpeg`. The result is `out/tour.mp4`.

1. **Words:** rewrite the `>` lines in [storyboard.md](storyboard.md), then build again:
   they are the captions. [outline.md](outline.md) has the idea and the order.
2. **Voice:** one file per shot in `voice/`, named as the shot: `voice/01-made.m4a`, or
   wav, mp3, ogg. Silence at the ends is cut, loudness is evened out, and the shot gets
   as long as the line. Say something else than you wrote? Change the line too.
3. **Camera:** put a clip of something moved by hand in `footage/`. It is what the webcam
   sees in every shot; without it that is a paper creature. Then build `all`. Half a
   second per pose works best: every frame is taken half a second after the last.

`footage/`, `voice/` and `out/` are not in git.
