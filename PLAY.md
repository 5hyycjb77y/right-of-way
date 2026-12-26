# Right of Way · v0.4

Open [Right-of-Way.html](Right-of-Way.html) directly in a desktop browser. Everything needed to play lives in that file. The game starts in **The Works**. Pick **Crossdock 8** for a tighter round.

## A first lap through The Works

1. Pick **Capture the Beacon**, **All districts** and the yard flatbed. Try **Drive solo** or bring a second driver into **Split screen**.
2. Follow the gold marker. Brake inside the pickup ring for 0.7 seconds. Bring the Beacon home to the pad in your team colour. Only machines carry it. Walkers and chair users can scout, ping and tag.
3. Press **M** for the site plan. Click to ping your crew. The minimap shows the bridge status. Press **H** to request a lift of the bridge and take the southern route around the channel.
4. For a quieter tour choose **Watch bots**. Use **V** to change which crew you follow and **C** for automatic camera cuts. Try **X** at the rail crossing and **O** at the folding bay.

## Meet your crew

Open **Locker room** to change your name, build, gear and mobility. The chair’s build slider stops at the tyre clearance limit. Save, then try **Walk garage** to explore on foot or roll through the shed. Follow the amber stripes through the crew door with **W** or **↑**, then press **E** to change your kit. **Return to door** resets your position. **Ranked** fixes the walking width and eye height for each mobility class. **Casual** uses your fitted body. In a match, pick the wheelchair at **The Works**. The chair moves at walking speed.

## Take the night shift

In **The Works**, open **Night readiness** in the crew panel. Try aiming the rail tower, then moving it. Bring the bell closer and turn up the crusher. A masked bell gets a direction and a written warning. Wait or take the southern route. The two targets are game rules and the crossing arms still control passage. A dash means the area has no light assessment.

## Access and movement

Open **Accessibility** in the garage or while paused. You can reassign the 33 shortcuts below and in the controls guide. If another action already uses a key, the panel names the conflict and keeps your old binding. These are the default keys.

- Choose hold or toggle for driving, steering and the manual crank. At an unpowered Crossdock bay, use the crank near the jamb. Pausing, switching away or leaving the jamb releases the crank.
- Drag on the driving view to glance around. Double-click to centre the camera. Adjust horizontal and vertical sensitivity, invert the vertical axis or change the field of view. **Reduced motion** disables automatic camera cuts.
- Choose captions, sound, an alternate palette and larger type. Look for **CLEAR** with a circle and a rising double chime, **BLOCKED** with an octagon and two low falling tones, or **NOT PROVEN** with a triangle and two separated descending tones. The shape and word work together even in greyscale.
- **Movement** starts on **Classic**. Choose **Surface physics · preview** to try changes to grip, rolling resistance and stopping. The driving display shows the surface under your rig. Balance testing for this preview is still open.

## Controls

| Action | Amber | Teal |
| --- | --- | --- |
| Drive, brake and reverse | W / S | ↑ / ↓ |
| Steer | A / D | ← / → |
| Survey laser | E | / |
| Use | F | Enter |
| Mast or boom while stopped | R | Right Shift |
| Foam at Crossdock | Q | . |

**Esc** pauses and opens the controls, garage and replay save. **N** toggles sound. At Crossdock, **B** operates the mains and **L** the local tower light. **G** requests a dig or backfill and **T** operates the trench box.

## Saving a match

Choose **Save replay** while paused. Use **Open replay** in either garage and pick the v0.4 JSON file. It plays with the original map and movement setting. The long examples in the results folder are gzip-compressed for transport. Expand one to JSON first.

“Matches this runtime · origin not authenticated” means the replay matched here. It makes no claim about who recorded it. A receipt that cannot be reproduced gives “Worker evidence imported, not rechecked”. The included Node verifier handles the historical v0.3 archive using its original rules. A save must fit within 24 MiB and can include up to 256 trap receipts.

## Make the yard move

In The Works, click an equipment button or use its key. The camera cuts to the job for a few seconds. A held move leaves the load at its last accepted position.

| Key | Job | What to watch for |
| --- | --- | --- |
| **T** | Rail to truck | Request the transfer while the train is parked. The blue flag locks the consist until the load is down. |
| **X** | Crossing | Watch the warning, the 12-second descent and the horizontal hold. A shuttle also runs automatically. |
| **B** | Tower crane | The first press closes the road for the lift. After landing, press again for the return. |
| **G** | East Ring | Each press advances one stage through cut, box and backfill. Leave both the road and the machine’s work area clear. The game pauses between ticks while it checks the next scene. |
| **Y** | Forge ladle | Load, travel and tip with separate presses. Wait for the trolley to reach its stop. A ladle receipt belongs to Forge. Only the mixer scores in The Pour. |
| **U** | Forge power | Cut power during travel, restore it, then press Y to resume. |
| **O** | Folding bay | Toggle all four leaves. Allow about nine seconds for the full stroke. |

For the rail and truck aprons, try the reach stacker. Its standard spreader spans 6.1 m. Take the telehandler through tight alleys. At Crossdock the 3.6 m rack excludes the tender, broom and reach stacker. The 4.2 m brush fits the widened Crossdock doors. The wider brush and spreader stay on the apron. A raised attachment can close a route that was clear while stowed.

## Try these shifts

- **Yard Tag** gives the Surveyor two seconds before a successful tag passes the role to the runner. **Infection** starts with two Surveyors and adds each tagged runner to their team.
- **The Pour** uses the mixer at Batch. Press **P** to start loading. After the belt lines up, allow ten seconds for a full 8 m³ load, then press **P** to request the haul and again to discharge at Forge. A blocked path can refuse a move. The attacking side changes after three minutes.
- **Certified Time Trial** offers 21 gate trips. Follow the numbered markers in order. Stop for the scan at gate five. Finishes are grouped by machine.
- **Crane Yard** gives a walker or chair a start by the lift. Open the landing gate with **K**, drive aboard, stop, then close the gate. Press **J** to change floors and **K** to get off. Try the ramp in **Forge** for the other step-free route.

The rules and measurements describe this game. The provisional 1-in-12 ramp and the synthetic equipment checks do not establish real-world accessibility or site safety.

[Build, test results and remaining limits](RETURN-BIG-3.md) · [Vehicle tuning](BALANCE.md) · [Watch the match](results/Works-watch.mp4)

## Works XL driving

In Seven Yards, hold Gas with one thumb and steer with the other. Slide between Left and Right or Gas and Brake without lifting. Move off a pair to release it. Use a separate tap for Tag. In Royale XL the pairs become Home and Ticket, Move and Brake. Use boards a shuttle where allowed.

On the keyboard use WASD or the arrows. You can swap hands mid-drive by holding the new key before releasing the old one. Space tags a rival. In Royale XL use E to board. Open the map with M. The solo clock pauses while the map is open. A crew race continues.
