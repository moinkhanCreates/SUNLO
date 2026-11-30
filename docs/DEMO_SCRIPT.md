# SunLo — 90-Second Judge Demo Script

This script walks through the live voice-first counter flow in ~90 seconds.

1. **Home Screen (0:00–0:10)**
   - Open `http://localhost:3000` (or `http://localhost:3000/?dev=1` to also show the live debug strip).
   - Point out the offline badge: **`"Works offline: nothing leaves this phone"`**, the **Devanagari / Roman** toggle, and the large **`Start Listening`** button.
   - Tap **`Start Listening`** and allow microphone access.

2. **Speak the Pharmacy Line (0:10–0:30)**
   - Wait until the header says **`"Sun raha hoon / Listening"`**.
   - Speak clearly:
     > *"Ye goli din mein do baar lena hai. Total pachhattar rupaye hue."*
   - **What you see:** Live captions stream in `28px` text, extracting two amber chips: **`2 times a day`** and **`₹75`**.

3. **Confirm First Chip by Voice (0:30–0:45)**
   - The first queued confirmation card opens: **`"Aapne kaha 2 times a day? / Did you say 2 times a day?"`**.
   - Say:
     > *"Haan"*
   - **What you see:** **`"Heard: haan"`** appears with a **3-second Undo** button. After 3 seconds, **`2 times a day`** turns green (**`✓ Confirmed`**) and the next card opens.

4. **Confusable Guard + Number Pad Correction (0:45–1:10)**
   - The second card opens as a **Confusable Number Check**: **`"₹75 ya ₹70?"`** with two `80px`-tall buttons (**`₹75`** and **`₹70`**).
   - Tap **`Neither`** to open the Number Pad, enter **`80`**, and tap **`Save`**.
   - **What you see:** The chip updates to **`₹80 (corrected by staff)`**.

5. **Stop by Voice & Copy Key Facts (1:10–1:30)**
   - Say:
     > *"Band karo"*
   - **What you see:** **`"Heard: band karo"`** with a 3-second Undo, then **Key Facts** opens showing **`2 times a day`** (`✓ Confirmed`) and **`₹80`** (`✓ Corrected by staff • was ₹75`).
   - Tap **`Copy text`** (copies plain-text summary to clipboard) or **`Save image`** (downloads `sunlo-key-facts.png` locally).
