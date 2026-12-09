# Recording: AI receptionist (Harbor & Pine Injury Law)

Target: **75–90 seconds**. Hook → the call → the proof on screen → the human in the loop.

## Before you hit record (5 min)

1. Reset to a clean state (empties test rows, cancels test bookings):
   ```bash
   npm --prefix web run reset
   ```
2. Start the page: `npm --prefix web run dev`, open http://localhost:3000. It should say **0 new**.
3. Chrome: **light theme, zoom 125%**, bookmarks bar hidden, no other tabs visible, extensions hidden.
4. Open three windows/tabs and arrange them so you can switch fast:
   - Enquiries page (localhost:3000)
   - Gmail inbox (delete the old "New enquiry" test emails first)
   - Cal.com → Bookings → Upcoming
5. Mac: Do Not Disturb on, hide desktop icons, close Slack/WhatsApp.
6. Recorder: **OBS** (free) or Screen Studio. You need **desktop audio + mic**: macOS's built-in Cmd+Shift+5 can't record the AI's voice.
7. Do one practice call off camera so the voice and tools are "warm".

## The call

Record **http://localhost:3000/call**: call panel with live captions on the left, the firm's enquiries list on the right, one screen. Click **Call the firm** (allow the mic). Captions, "Checking the calendar…" / "✓ Consultation booked" chips and the new row all appear on the same screen, so no caption editing is needed.

Backup: dial **the Vapi number** on speaker while recording the enquiries page.

Play **Mike Johnson**. Short, clear answers; wait for the AI to finish each sentence.

| AI | You (Mike) |
|---|---|
| "Thanks for calling Harbor & Pine Injury Law, this is the firm's AI assistant…" | "Hi, I was in a car accident last week. Someone ran a red light and hit me." |
| Name? | "Mike Johnson." |
| Phone? | "720 555 0148." |
| Email? | "mike dot johnson at example dot com." |
| When? | "Last Tuesday." |
| Where? | "Here in Denver." |
| Injured? | "Yes, my neck and shoulder. I went to urgent care." |
| Lawyer already? | "No, not yet." |
| *(you)* | **"Honestly, do I have a case?"** ← keep this in the edit, it's the money moment |
| Offers 2 slots | "Tuesday at 10 works." |
| Confirms | "Perfect, thank you." |

`example.com` is safe: the booking quietly goes to the firm's inbox instead.

## Shot list (edit)

| Time | On screen | Voice-over / caption |
|---|---|---|
| 0–4s | Black card, white text | **"What happens when someone calls your firm at 9 PM?"** |
| 4–8s | Enquiries page, "0 new". Caption: *Tuesday, 9:04 PM · office closed* | "Most firms: voicemail. The caller rings the next firm on Google." |
| 8–55s | /call screen: live captions + tool chips. Cut the pauses. | Keep: greeting with AI disclosure, "do I have a case?" answer, slot booking. |
| 55–62s | End call → **row appears highlighted, "New tonight: 1"** on the right (clock top-right of the call panel) | "Hung up. Already on the firm's list." |
| 62–72s | Gmail: open "New enquiry: Mike Johnson…" scroll summary → transcript | "The attorney gets the details, a summary and the full transcript." |
| 72–78s | Cal.com upcoming bookings: Tue 10:00 AM | "The consultation is already on the calendar." |
| 78–88s | Back to the email, highlight *"No legal advice was given. Please review before the consultation."* | "No legal advice from the AI. A lawyer reviews every enquiry before the call." |
| 88–90s | End card: name + "Vision Plus Technologies" | "Want this for your firm? Link in comments." |

## Retakes

Between takes, run the reset command again (step 1) and delete the new email in Gmail.

## Known quirks

- Spoken emails are the weakest point. Use the scripted one above.
- Don't click **Publish** in the Vapi dashboard (it overwrites the API setup; see README).
- The phone number is a 734 (Michigan) area code. Don't show it on screen, or get a Denver Twilio number later.
