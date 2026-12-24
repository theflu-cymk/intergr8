# Control reference

The interface uses icons in place of labels. Point at any control, tap it, or move to it with `Tab`, and the white strip at the bottom shows its name, what it does, and its current value. The names below are the ones the strip shows, and they come from the `guide` table in `instrument/dist/controls.js`.

## Reading the panel

| Colour | Meaning |
| --- | --- |
| Coral | The sub, or low layer |
| Yellow | The upper voice, and the play button |
| Mint | Anything that moves another control: generators, macros, the phrase, and routes |
| White | Everything else |

- **Dials** turn when you drag up or right, and back when you drag down or left. Hold `Shift` for fine steps. On a touch screen, drag sideways. Arrow keys move the focused dial one step.
- **Typing a value:** double-click a dial, or press `Enter` on it, then type in the strip. `Enter` or clicking away keeps the value, and `Escape` cancels.
- **Outlined icon squares** open a list of choices, and the icon changes to match the choice.
- **Filled icons** are switched on.
- **Drawings** redraw as you turn the dials. They show the shape of the settings. Only Output wave, Output spectrum, and the meters measure real audio.

## Getting sound

Press the yellow **Play** button or `Space`. Browsers only allow the audio worklet on `localhost` or HTTPS, so serve `dist/` over HTTP rather than opening the file directly. If audio cannot start, the strip says why.

## Top bar

| Control | What it does |
| --- | --- |
| Automated | Shows only the macros. |
| Simple | Shows the generators and the bass engine. |
| Advanced | Adds the routes between generators and sounds. |
| Previous patch | Loads the patch before this one. |
| Next patch | Loads the patch after this one. |
| Save patch | Names this patch and downloads a backup. |
| Patches | Opens your patches, the factory patches, and backup files. |
| Mutate | Makes a new variation of this patch. |
| Lock sub | Keeps the sub unchanged when you mutate. |
| Lock rhythm | Keeps the phrase unchanged when you mutate. |
| Connect MIDI | Plays Intergr8 from a hardware keyboard. |
| Panic | Stops every note at once. |

Switching between Automated, Simple, and Advanced never changes the sound and never marks the patch as modified. An asterisk after the patch name, and a yellow dot on the save icon, mean unsaved edits.

The **Patches** panel holds four factory patches, **Sub pressure**, **Half-time wobble**, **Vowel growl**, and **Metal barrage**, followed by your own. Each tile draws the patch's wave. The panel stays open while you try patches, and closes with `Escape` or a click on the instrument.

## Generators

The left screen draws the selected generator. The icons under it select one of up to eight generators, and the dials below change it.

| Type | Outputs | Dials |
| --- | --- | --- |
| Lorenz attractor | 3 | Rate, Sigma, Rho, Beta, with a choice of Lorenz, Rössler, Logistic, or Hénon |
| Euclidean rhythm | 2 | Rate, Steps, Beats, Shift |
| Quadrature LFO | 4 | Rate, Phase spread, Ratio, Drift |
| Custom waveform | 2 | Rate, Steps, Skew, Smooth |
| Sub oscillator | 2 | Frequency, Harmonics, Sub weight, Saturation |

| Control | What it does |
| --- | --- |
| Orbit shape | Lorenz, Rössler, Logistic, or Hénon. Click to choose. |
| Mute generator | Stops this generator from moving anything. |
| Add generator | Adds another generator. You can have eight. |
| Reset generator | Puts this generator back to its starting settings. |

The icons on the screen change what it draws:

| Control | What it does |
| --- | --- |
| Orbit | Draws the selected generator as a shape. |
| Waveform | Draws the selected generator over time. |
| Output wave | Draws the sound you are hearing. |
| Output spectrum | Shows how loud each part of the range is, from 20 Hz to 20 kHz. |
| Freeze | Holds the picture still. The sound keeps playing. |

Output wave shows the full sound in white and the sub in coral. Output spectrum is coral below the Character low cut and yellow above it, and its thin line holds recent peaks. While a sound plays, a pulse of light also runs along the open module's picture once per bar.

If your system asks for reduced motion, the picture starts frozen.

## Sound modules

The right screen draws the open module. The row of icons under it opens another one, and the arrow keys move along the row.

### Voice

| Control | What it does |
| --- | --- |
| Carrier wave | The basic shape of the voice. Click to choose. |
| FM modulator | The shape that bends the carrier. Click to choose. |
| Hollow morph | Fades the voice towards a hollow, reedy tone. |
| Phase warp | Leans the wave to one side for a brighter edge. |
| FM ratio | Tunes the modulator against the note. Whole numbers sound in tune. |
| Modulator offset | Detunes the modulator so the tone slowly beats. |
| FM amount | How hard the modulator bends the voice. |
| FM feedback | Feeds the modulator into itself for grit. |

Both waves can be sine, saw, square, triangle, metal, or hollow.

### Envelope

| Control | What it does |
| --- | --- |
| Attack | Time for the note to reach full level. |
| Decay | Time to fall to the held level. |
| Sustain | Level while the note is held. |
| Release | Time to fade after you let go. |
| Glide | Slides from one note to the next. |
| Legato | Keeps the envelope running when notes overlap. |
| Reset phase | Starts the wave at the same point on every note. |
| Bend range | How far a pitch wheel bends. Click to choose. |

### Sub and attack

| Control | What it does |
| --- | --- |
| Sub wave | Sine or triangle for the low layer. Click to choose. |
| Sub octave | Drops the sub by one or two octaves. Click to choose. |
| Sub attack | Time for the sub to swell in. |
| Sub release | Time for the sub to fade out. |
| Sub saturation | Thickens the sub so small speakers can hear it. |
| Attack layer | Adds a click to the front of each note. |
| Attack length | How long the click lasts. |
| Pitch attack | Starts each note high and drops it into pitch. |
| Pitch decay | How fast the pitch drops. |

### Filter

| Control | What it does |
| --- | --- |
| Filter type | Low pass, band pass, high pass, or notch. Click to choose. |
| Filter cutoff | Moves the point where the filter starts to act. |
| Resonance | Lifts a peak right at the cutoff. |
| Filter envelope | How far each note opens the filter. |

### Vowel and ring

| Control | What it does |
| --- | --- |
| Vowel position | Moves the mouth shape through A, E, I, O, and U. |
| Vowel mix | Blends the talking tone into the voice. |
| Comb mix | Adds a metallic, ringing tone. |
| Comb frequency | Tunes the ring. |
| Comb feedback | How long the ring lasts. |
| Dispersion mix | Smears each note into a laser-like drop. |
| Dispersion frequency | Where the smear happens. |
| Dispersion focus | Makes the smear tighter or looser. |

### Drive

| Control | What it does |
| --- | --- |
| Distortion type | Saturate, clip, asymmetric, fold, or phase. Click to choose. |
| Low-band drive | Drives the lowest band. |
| Mid-band drive | Drives the middle band, where growl lives. |
| High-band drive | Drives the top band for bite. |
| Parallel distortion | Blends the driven sound with the clean one. |
| Multiband dynamics | Evens out each band so the sound stays loud. |
| Character low cut | Clears room for the sub below this point. |
| High crossover | Where the middle band ends and the top band begins. |
| Pre-drive high pass | Removes lows before the distortion. |
| Post-drive low pass | Softens the top after the distortion. |
| Oversampling | Higher settings sound cleaner and use more of your processor. |

In Advanced, this module also shows the order of the effects. The arrows move filter, vowel, comb, dispersion, drive, and echo earlier or later.

### Echo and width

| Control | What it does |
| --- | --- |
| Delay time | Gap between echoes, in time with the tempo. |
| Dub delay mix | Level of the echoes. |
| Delay feedback | How many times the echo repeats. |
| Delay low pass | Darkens the echoes. |
| Character width | Spreads the voice across the speakers. The sub stays centred. |

### Phrase

Sixteen bars show the steps. Height is the note, width is the gate, thickness is the velocity, and splits are retriggers. Click a bar to select its step, and click the circle under it to turn the step on or off. The playing step is outlined.

| Control | What it does |
| --- | --- |
| Phrase on | Lets the phrase run when you press play. |
| Grid | Length of each step. Click to choose. |
| Root note | The note the phrase is built on. |
| Swing | Pushes every second step late. |
| Note | Pitch of the selected step. |
| Velocity | How hard the selected step hits. |
| Gate | How long the selected step holds. |
| Retriggers | Splits the selected step into quick repeats. |
| FM lock | Sets the FM amount for the selected step only. |
| Cutoff lock | Sets the filter cutoff for the selected step only. |
| Shift | Moves the whole phrase one step later. |
| Variation | Changes which steps play. |
| Clear | Empties every step. |

A lock turned all the way down reads Off, and the step then follows the main dial.

### Resample

| Control | What it does |
| --- | --- |
| Capture | Records the next bar of your phrase. |
| Capture length | Records one bar or two. Click to choose. |
| Include sub | Records the sub along with the voice. |
| Region start | Where playback begins. |
| Region end | Where playback stops. |
| Time stretch | Slows or speeds the recording without changing pitch. |
| Resample blend | Mixes the recording into the voice. |
| Reverse | Plays the recording backwards. |
| Import audio | Uses a sound file from your computer. |
| Export WAV | Downloads the selected region. |

Capture starts playback if it was stopped, and stops it again at the end. Raise **Resample blend** to hear the recording. **Export WAV** writes 16-bit mono. **Import audio** accepts any file the browser can decode and keeps the first eight seconds. The recording is stored inside the saved patch.

### Routes

Shown in Advanced only. Each row connects one generator to one control, and the screen draws every connection.

| Control | What it does |
| --- | --- |
| Route source | The generator that does the moving. Click to choose. |
| Route target | The control that gets moved. Click to choose. |
| Route depth | How strongly the generator moves its target. |
| Route lag | Smooths the movement. |
| Route curve | How the movement ramps up. Click to choose. |
| Both directions | Moves the target up and down. When off, it only moves up. |
| Invert | Flips the movement upside down. |
| Remove route | Disconnects this generator from its target. |
| Add route | Connects a generator to something it can move. |

## Bottom row

| Control | What it does |
| --- | --- |
| Play | Starts the audio and the phrase. Press Space. |
| Tempo | Speed of the phrase and the echoes, in beats per minute. |
| Sync | Locks the phrase and the echoes to the tempo. |
| Chaos | Makes everything less predictable. |
| Density | Packs in more movement. |
| Drift | Lets the sound wander slowly. |
| Harmonics | Adds brightness above the note. |
| Sub weight | Makes the low end heavier. |
| Intensity | Pushes the whole sound harder. |
| Sub level | Volume of the low layer. |
| Character level | Volume of the upper voice. |
| Output level | Volume of everything you hear. |
| Sub meter | Average level of the low layer. |
| Stereo match | Near 1 is safe in mono. Below 0, parts of the sound cancel out. |
| Peak | Loudest point of the output right now. |
| Solo | Hear both layers, the sub alone, or the character alone. |
| Bypass effects | Lets you hear the voice with no effects. |
| Match gain | Keeps the volume level when you bypass effects. |
| Soft clip | Rounds off peaks so loud notes do not crackle. |
| Octave down | Moves the keyboard down an octave. Press Z. |
| Octave up | Moves the keyboard up an octave. Press X. |

The six macros each move several settings at once. They are the only sound dials shown in Automated.

## Keyboard and MIDI

| Input | Action |
| --- | --- |
| `A W S E D F T G Y H U J K` | Chromatic run from the current octave |
| `Z` / `X` | Octave down / up (C0–C5 range) |
| `Space` | Transport on/off |
| Mouse/touch on the on-screen keyboard | Press and hold to play |
| MIDI note on/off | Plays the voice, with velocity |
| MIDI pitch bend | Uses the bend range set in the Envelope tab |
| MIDI CC 120 / 123 | All notes off (same as Panic) |

Typing is ignored while a text field or the save dialog has focus, so patch names and the tempo are safe to edit.

## Saving and backups

Patches live in browser `localStorage`, so they are per-browser and per-origin. Saving a patch also downloads a JSON file named after it, such as `night-bus.json`; that file is a complete backup including bass settings and any captured audio. WAV exports are named `intergr8-capture.wav`. Loading a factory preset, a saved patch or a backup discards unsaved edits without warning, so save first if the sound matters.

### Restoring a backup

Open **Patches**, press **Load backup** at the top of the panel, and choose the JSON file. The patch is added to the Patches panel and loaded, captured audio included. A backup never overwrites a saved patch: if the original is still in memory, the restored one is added as `(copy)`.

The file is checked before anything changes. If it cannot be used, your current sound and saved patches stay as they were and a message says why:

| Message | Meaning |
| --- | --- |
| This is not a JSON file, or it is cut off. | The wrong kind of file, or an incomplete download |
| This file is not an intergr8 patch. | Valid JSON from something else |
| This backup is damaged: … | A patch with an unusable setting, which the message names |
| This file is too large to be a patch. | Over 8 MB |
| Browser storage is full. Delete a saved patch and try again. | No room left; captured audio takes the most space |

Numbers outside a control's range are moved to the nearest allowed value, and settings missing from an older backup use the factory bank's defaults.

### Deleting a patch

Open **Patches**, press the bin on a saved patch, and confirm. This removes it from this browser only; its JSON file is untouched and can restore it. Deleting the patch you are playing keeps the sound on the panel as unsaved edits.
