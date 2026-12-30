# Right of Way · XL review

The XL review branch continues the game's history. A push to `review/xl-*` on
the public `5hyycjb77y/right-of-way` repository runs the read-only XL review
workflow on a standard hosted macOS runner. The job has no deployment,
promotion, PR creation or artifact upload step. The separate `candidate`
workflow can update `main`. Keep XL reviews off that branch.

## What the job verifies

1. Match the game commit and three exact MutinyBIM revisions. First Shift and
   stadium conversion need their own Git objects, plus two packages isolated
   from the base engine. Derive both from their lockfiles and require agreement.
2. Run the complete `checks/all.sh` suite. The web checks use the existing voice
   and radio fixtures. The offline build uses the public checkout without a
   recorded voice bank. The runner checks its own frozen HTML digest and all
   the same non-HTML hashes and expected lines as the recorded build.
3. Build the offline page again and verify the digest again. Exercise the
   roadside drive and T04 signal cycle at normal and low rendering tiers.
4. Build the XL web entry locally on the runner and check hosted credits.
   These are browser checks, not a physical phone test.

## Reviewing a change

Keep `voice-clips/` and `chump-fm/` outside version control. A recorded build
keeps its existing HTML pin in `checks/expected.sha256`. Only after reviewing an
intentional change, obtain the voice-free SHA-256 from an isolated checkout
without either bank using the exact engine layout in the workflow, Node
22.23.5, `zsh heavy.sh zsh build.sh` and `shasum -a 256 Right-of-Way.html`.
The reference belongs in `checks/expected-voice-free.sha256`. Never use a hash
from a failing run to accept its own output.

Verify that the **XL review** run's head SHA matches the intended source.
Report failures and any skipped steps. A green run covers the public fixture
build. Playback and timing with the separate recordings remain local checks.
