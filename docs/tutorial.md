# Tutorial: MakeShift

## Overview

MakeShift is a website that turns a printed piano keyboard into
an instrument you can play using a webcam.

This tutorial takes you through setting up your keyboard,
playing notes, recording, and downloading your recording.

## Prerequisites

You will need:

- A computer with a webcam.
- Speakers or headphones.
- An internet connection.
- Access to a printer to print the MakeShift keyboard.
- A flat surface with good lighting.

## Setup / Installation

### 1. Print your keyboard

Download the [starter keyboard PDF](piano-sheet-starter.pdf).

Print it in landscape orientation at **Actual size** or **100%**,
with **Fit to page** and **Shrink to fit** disabled.

Check that the printed 50 mm ruler measures 50 mm.

If you want a larger keyboard, follow the
[printing and assembly guide](piano_sheet.md)
to add extension sheets.

### 2. Position the paper and camera

Place the printed piano sheet on a flat surface between you and your webcam,
with all four markers visible in the camera view.

Use even lighting and avoid strong shadows across the paper.

### 3. Open MakeShift

Open the [MakeShift website](https://make-shift-chi.vercel.app).
Check that the address bar shows exactly `make-shift-chi.vercel.app`; other
addresses are not run by the MakeShift team.

1. On your first visit, select **Go to Tutorial** for a short tour, or **Skip**.
   The first tour starts with **Set up**. Later, choose **Set up**, **Record** or
   **Use pedals**, or press **1**, **2** or **3**.
   Open the tour again at any time with the **Tutorial** tab. Set up waits at
   **Scan the keyboard** and **Turn on sound** until each is done. Without a saved
   calibration, **Scan the keyboard** opens calibration first and returns to the scan. Steps where you look down at the paper
   are read aloud; press **T** there to turn the voice off or on. On a touch
   screen, tap **Next** instead of pressing keys. Press **Enter** or the right arrow for the next step, the left
   arrow to go back, **D** to download the piano sheet, and **Escape** to close.
2. Select **Calibration**.
3. Read the preparation instructions and select **Begin calibration**.

Select **Allow** whenever your browser asks for camera access.

## First Workflow

### 1. Calibrate your keyboard

Calibration validates your keyboard setup and camera view.
With the calibration screen open:

1. Choose how many octaves you want to play. Set the number of
   paper octaves to match your printed keyboard: one for the starter
   sheet, plus one for each extension sheet you added. To reuse a
   setup, pick it from **Profile**, or select **Save profile** to name
   the current one. A profile only fills in these settings; the paper
   is still checked again.
2. Follow the lighting instructions.
3. Remove your hands and other objects, show all four markers, and
   select **Capture reference**. Select **?** on the camera for tips.
4. After **Sheet geometry validated**, select **Next Step**, then
   **Start Playing** to save your setup and return to Home.

Keep the camera and paper in their calibrated positions.
If you move either, you may need to repeat calibration.

### 2. Enable sound and play

On Home, remove your hands and other objects, keep all four markers
in view, and select **Scan keyboard**. Home needs its own empty-keyboard
reference after navigation or reload; the saved setup does not restore it.

Once **Turn on sound** becomes available, select it or press **A**.

On Home, choose **Lowest C** to set the pitch of the leftmost printed key.
You can change it during free play without scanning again. Release and press
held keys again after switching.

Press and release inside the striped rectangles to play notes. You should
hear sound and see visual feedback for detected presses.

### 3. Record your playing

1. Select the recording button.
2. Wait until the count-in finishes and recording begins.
3. Play your notes.
4. Select **Stop** when finished.
5. When asked **Keep this recording?**, select **Keep**. Name
   your recording, choose **Only me** to keep it on this device,
   and select **Save**.

You can also use **Pause** and **Resume** to take a break
without starting a new recording.

### 4. Download your recording

Open **My recordings**, select your recording, and choose
**Download MIDI**.

Your browser downloads a `.mid` file containing the notes
you recorded.

MIDI stores note instructions rather than recorded sound.
To hear the file in another music application, open it there
and assign an instrument.

### 5. Use pedals

While sound is on, select **Sustain**, **Sostenuto** or **Soft** under the
camera, or press its key. The up-arrow button releases every pedal.
Sostenuto holds only notes that are already pressed. Soft affects new notes.

Select the gear to change pedal keys and choose **Hold** or **Toggle**. Select
**Pedal help** there to open the pedal tutorial.
Foot pedals that type a key work too. New recordings and MIDI downloads
include pedal changes.

## Expected Results

You should now be able to:

- Play notes using your printed keyboard.
- Record and save your playing.
- Download your recording as a MIDI file.

## Troubleshooting

### The camera does not appear

Check that camera access is allowed in your browser.
Close other applications using the webcam, then retry.

### MakeShift cannot identify the keyboard

Check that the whole sheet and all four markers are visible.
Improve the lighting and remove anything covering the markers.

### Turn on sound or recording is unavailable

Clear the keyboard, show all four markers, select **Scan keyboard**,
and wait for tracking to settle.

If you moved the paper or camera, restore their calibrated
positions or repeat calibration. A visible keyboard outline
alone does not guarantee that the app is ready.

### I cannot hear notes

Check your volume and audio output, and make sure you selected
**Turn on sound**.

### Notes are missed or extra notes appear

Try slower presses, lift your fingers clearly between notes,
and check that your hands are visible to the camera.

### My downloaded MIDI file is silent

Open it in a music application that supports MIDI and assign
an instrument to its track. MIDI files do not contain recorded
speaker audio.
