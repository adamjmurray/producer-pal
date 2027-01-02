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
- **A clip that is still recording isn't sent.** Live writes the file's header
  when the take ends, so a partial file can't be played. The clip's `recording`
  flag goes away once the file is complete. An arrangement take isn't a clip
  until it ends.
- **A locked file is read by Live and sent as WAV.** On Windows, Live keeps a
  new take locked after it ends. The WAV is always 24-bit, since the file's
  header can't be read. The entry doesn't mention the change. The file counts
  toward the limit at its size on disk; a 16-bit one makes a WAV half as big
  again, so it can still be refused as it is read.
- **Audio blocks follow the text, in entry order**, one per file sent.
- **Other files are sent as stored, except FLAC and two kinds of AIFF.**
  Uncompressed AIFF is repackaged as WAV (same samples, `audio/wav`) so more
  models can understand it. That covers plain AIFF, and AIFF-C of type `NONE`,
  `twos`, `sowt`, `in24`, `in32`, `fl32`, `FL32`, `fl64` or `FL64`, at 8, 16, 24
  or 32 bits (64 for `fl64` and `FL64`). Other bit depths go as stored, with no
  caution. Any other AIFF-C but `able`, and a malformed file, also goes as
  stored. The entry doesn't mention the change.
- **Files aren't shrunk or cropped.** Converting to 16-bit mono WAV or to MP3
  was rejected, to keep stereo and bit depth. Only the size limit holds a file
  back.
- **AIFF-C of type `able` is decoded by Live and sent as WAV.** It is Ableton's
  own encryption, used by many factory samples. The WAV is 16-bit for a source
  of 16 bits or less, and 24-bit for a deeper one. The entry doesn't mention the
  change. The file counts toward the limit at the size of its WAV, even if Live
  then can't decode it. An AIFF file on disk more than a third over the limit is
  refused by its own size, without opening it. How it works is in
  [encrypted-aiff-sample-audio.md](../../../tools/encrypted-aiff-sample-audio.md).
- **FLAC is decoded by Max and sent as WAV**, with the same samples. On Live
  12.3 some come out 1 lower, which can't be heard. The WAV's bit depth follows
  the same rule as above, so a 32-bit FLAC loses 8 bits. The entry doesn't
  mention the change. The file counts toward the limit at the size of its WAV or
  its own size, whichever is bigger, since it goes as stored if Max can't decode
  it. One over the limit on disk is refused by its own size, without opening it.
- **A FLAC that can't be decoded is sent as stored, with a caution.** That is
  one with more than 2 channels, with no length in its header, or with an ID3
  tag first; one whose WAV alone would be over the limit; one whose header there
  was no time to read; and one Max gives no audio for, as when the Set holds an
  older device.
- **Files are checked two at a time, AIFFs first, for up to a second.** One slow
  file then doesn't use up the time an encrypted AIFF needs, which can't be sent
  without its header. Two slow ones at once can.
- **Raw AAC (`.aac`) and any other compressed AIFF-C are sent with a caution**,
  like a FLAC sent as stored: GPT-6.3 Astra in Codex didn't understand them, but
  another model may. An AIFF whose header there was no time to read gets no
  caution. Astra did understand WAV, uncompressed AIFF, MP3, Ogg Vorbis, and M4A
  with AAC or Apple Lossless (tested December 2026).
- **A file is sent once per call**, however many clips use it. It counts once
  toward the limit, and later entries name the first clip that uses it.
- **One call sends at most 10 MB of files**, counted before base64 (1 MB =
  1,000,000 bytes). Files are taken in entry order; one that doesn't fit is left
  out, and a later smaller one can still go.

| `sampleAudio`                                                                                | When                                          |
| -------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `attached`                                                                                   | The file is in the result                     |
| `attached: FLAC, which your model may not be able to read`                                   | A `.flac` file that couldn't be decoded       |
| `attached: raw AAC, which your model may not be able to read`                                | An `.aac` file                                |
| `attached: compressed AIFF, which your model may not be able to read`                        | AIFF-C that neither we nor Live convert       |
| `attached: same file as clip 123`                                                            | An earlier entry, clip 123, has the same file |
| `not attached: not an audio clip`                                                            | MIDI, envelope or step sequencer clip         |
| `not attached: the clip is still recording`                                                  | An audio take that hasn't ended               |
| `not attached: the clip has no file`                                                         | Live gives no path for it                     |
| `not attached: file not found`                                                               | The path leads nowhere                        |
| `not attached: can't read the file`                                                          | No permission, or not a file                  |
| `not attached: unsupported file type ".xyz"`                                                 | The extension isn't one we have a type for    |
| `not attached: the file is 12 MB, over the 10 MB limit per call`                             | Too big for any call                          |
| `not attached: its 4 MB would pass the 10 MB limit per call; read this clip in another call` | Fits alone, but not with the files before it  |
| `not attached: Live couldn't decode Ableton's encrypted AIFF`                                | AIFF-C of type `able`, and Live gave no audio |
| `not attached: the file is in use, and Live couldn't read it`                                | It is locked, and Live gave no audio          |
| `not attached: the request ran out of time`                                                  | No time is left to check or decode the file   |

If Node can't answer the check, each audio clip gets `not attached: ` and the
error. The check waits no longer than the request has left.

Node checks each file again as it reads it, after the entries are written. A
file it can't send then is the one case an entry can't carry: its block is
replaced by `WARNING: sample-audio not attached: ` and one of these.

In place of `<file>`, a decoded WAV says `an encrypted AIFF that Live decoded`,
`a file in use that Live decoded` or `a FLAC that Max decoded`.

| Warning                                                     | When                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `can't read <file>`                                         | It went away, or can't be read. Also a locked file's or a FLAC's WAV that isn't there |
| `unsupported file type: <file>`                             | We have no type for its extension                                                     |
| `Live couldn't decode Ableton's encrypted AIFF`             | An encrypted AIFF's WAV isn't there, or can't be read                                 |
| `Ableton's encrypted AIFF, which models can't read: <file>` | It changed since the check, or the check had no time or saw no AIFF extension         |
| `over the 10 MB limit per call: <file>`                     | It grew past what is left of the limit, or is a locked 16-bit file's WAV              |
| `ran out of time reading <file>`                            | Reading the call's files took over 4 seconds, or the client went away                 |
