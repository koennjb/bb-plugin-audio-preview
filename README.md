# Audio Preview

A [bb](https://getbb.app) plugin that plays audio files inside bb, so you don't
have to download them first. It works in the phone web UI too.

```sh
bb plugin install https://github.com/koennjb/bb-plugin-audio-preview
```

Open an `mp3`, `m4a`, `aac`, `wav`, `ogg`, `oga`, `opus`, `flac` or `weba` file
and it shows a player with the file's name, size and a download link. Files from
a thread's workspace, its storage or another connected machine all stream.

When you're using bb on the Mac that runs the bb server and the file is on that
Mac, the player also has **Show in Finder**. For other file types, right-click a
file link and choose **Open in → Open in Finder**.

- Whether a format plays depends on the browser. Older iOS versions can't play
  some Ogg, Opus or WebM files; the download link still works.
- `mp4` and `webm` keep bb's video preview.
- To go back to bb's own preview for an extension, use Settings → Files → File
  openers.
