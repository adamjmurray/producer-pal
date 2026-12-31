# Sample Audio

`read-clip` with `include: ["sample-audio"]` attaches each audio clip's source
file to the result as an MCP `audio` block. It works on session and arrangement
clips.

- **It is offered only when asked for.** With the `sampleAudioEnabled` setting
  off (the default), in small-model mode, or over REST, the value isn't in the
  schema and is refused like any unknown one. `"*"` never includes it.
- **Any client that can reach the server can turn it on**, by request header or
  `POST /config`, the same as the Direct Live API.
- **Every clip's entry says what happened to its file**, in `sampleAudio`. A
  clip with no file to send is still read, and the others still get theirs. A
  target that can't be read keeps its usual skip entry, with no `sampleAudio`.
- **Audio blocks follow the text, in entry order**, one per file sent.
- **Files are sent as stored, except uncompressed AIFF**, which is repackaged as
  WAV (same samples, `audio/wav`) so more models can understand it. That covers
  plain AIFF, and AIFF-C of type `NONE`, `twos`, `sowt`, `in24`, `in32`, `fl32`,
  `FL32`, `fl64` or `FL64`, at 8, 16, 24 or 32 bits (64 for `fl64` and `FL64`).
  Other bit depths go as stored, with no caution. Any other AIFF-C but `able`,
  and a malformed file, also goes as stored. The entry doesn't mention the
  change.
- **Files aren't shrunk or cropped.** Converting to 16-bit mono WAV or to MP3
  was rejected, to keep stereo and bit depth. Only the size limit holds a file
  back.
- **AIFF-C of type `able` isn't sent.** It is Ableton's own encoding, used by
  many factory samples, and models can't read it. It doesn't count toward the
  limit.
- **FLAC, raw AAC (`.aac`) and any other compressed AIFF-C are sent with a
  caution**: GPT-6.3 Astra in Codex didn't understand them, but another model
  may. An AIFF whose header there was no time to read gets no caution. Astra did
  understand WAV, uncompressed AIFF, MP3, Ogg Vorbis, and M4A with AAC or Apple
  Lossless (tested December 2026).
- **A file is sent once per call**, however many clips use it. It counts once
  toward the limit, and later entries name the first clip that uses it.
- **One call sends at most 10 MB of files**, counted before base64 (1 MB =
  1,000,000 bytes). Files are taken in entry order; one that doesn't fit is left
  out, and a later smaller one can still go.

| `sampleAudio`                                                                                | When                                          |
| -------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `attached`                                                                                   | The file is in the result                     |
| `attached: FLAC, which your model may not be able to read`                                   | A `.flac` file                                |
| `attached: raw AAC, which your model may not be able to read`                                | An `.aac` file                                |
| `attached: compressed AIFF, which your model may not be able to read`                        | AIFF-C we neither convert nor skip            |
| `attached: same file as clip 123`                                                            | An earlier entry, clip 123, has the same file |
| `not attached: not an audio clip`                                                            | MIDI, envelope or step sequencer clip         |
| `not attached: the clip has no file`                                                         | Live gives no path for it                     |
| `not attached: file not found`                                                               | The path leads nowhere                        |
| `not attached: can't read the file`                                                          | No permission, or not a file                  |
| `not attached: unsupported file type ".xyz"`                                                 | The extension isn't one we have a type for    |
| `not attached: the file is 12 MB, over the 10 MB limit per call`                             | Too big for any call                          |
| `not attached: its 4 MB would pass the 10 MB limit per call; read this clip in another call` | Fits alone, but not with the files before it  |
| `not attached: Ableton's compressed AIFF, which models can't read`                           | AIFF-C of type `able`, 10 MB or less          |
| `not attached: the request ran out of time`                                                  | No time is left to check the file             |

If Node can't answer the check, each audio clip gets `not attached: ` and the
error. The check waits no longer than the request has left.

Node checks each file again as it reads it, after the entries are written. A
file it can't send then is the one case an entry can't carry: its block is
replaced by `WARNING: sample-audio not attached: ` and one of these.

| Warning                                                      | When                                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `can't read <file>`                                          | It went away, or can't be read                                                |
| `unsupported file type: <file>`                              | We have no type for its extension                                             |
| `Ableton's compressed AIFF, which models can't read: <file>` | It changed since the check, or the check had no time or saw no AIFF extension |
| `over the 10 MB limit per call: <file>`                      | It grew past what is left of the limit                                        |
| `ran out of time reading <file>`                             | Reading the call's files took over 4 seconds, or the client went away         |
