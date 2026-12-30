# Free Drive · Astrodome

The ordinary trip (start=dig-west) uses the completed park. Follow the
Astrodome route in M. The east service drive turns off the amber road at
E −291.5, N −90. Follow the bend west through the ramp to the field.
Pause for Dome excavation (start=dig). It keeps the original earthworks
and excavation save. A visit borrows the trip clock. The historic steel
and crane exhibits still use their own site.

## Model boundary

Source XL-Rain-Dome.zip, SHA-256
6d69e8b13e1e81400c4a33a25fa2897bccc6e83b8d03d159d3ba0a97febcfba1.
Opus DOME-PACK-01 slice 56. Data bytes are the original gzip streams
renamed from .dome to .bin for the two XL asset providers. The two readers
are unchanged. The typed cull adapter follows Graphics' cull.js, preserving
the source matrices and sector bounds, and restores all visible instances
outside the bowl. Only the camera's current LOD is drawn. No cached still
or rain postprocess. Layer 5 rooms, inventory tags, moving stands and the
football change are separate work.

## Registration and limits

No rotation. East −472.5 and north −155 metres at centre, ground 0, field
−7.315. The added asphalt bend, 15 m tie-in and corner patches belong to
XL. The ramp/field seam may interpolate between two surfaces 24 cm apart
only within the ramp and with less than 5 cm rise. The field's dry core
is a conservative rain mask, radius 104 m below 32 m, not runoff routing.
Existing Mutiny moves and the XL bearing plane use the active rig. The
additional sampled solid test is a game contact guard, not continuous
3D swept clearance or a rating for any real vehicle. Tiered floor and
chair access aren't commissioned as complete accessible routes.

## Replay

Run zsh heavy.sh zsh checks/run.sh rain-dome. After building, run
zsh heavy.sh node checks/rain-dome.mjs, then repeat with phone.
The isolated browser creates an old-format pit pose and an east approach
fixture. It drives through the portal, rests, reloads, and reverses. The
phone option emulates Chrome touch and viewport. DOME_SHOTS optionally
names an existing output directory for stills. No user save is needed.
