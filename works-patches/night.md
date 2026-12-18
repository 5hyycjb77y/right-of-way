# Night readiness on The Works

**Design.** The [site exporter](../checks/night-site.ts) commissions the v4 yard, checks for the crane extension and Civil surface, replaces the crane spur centreline and adds the haul ramp lane. Its [snapshot](night-site.json) keeps the district locations, placed lights, laydowns, rail fit and step-free access report. [Lighting](../checks/night_light.py) and [noise](../checks/night_noise.py) consume that export and write the game tables to [results/night](../results/night/). They do not modify the site.

**Design.** The [lobby](../night.ts) reads the derived tables directly. The warning arrow points to the west from a fixed, north-facing listener. A masked warning tells the player to wait or take the southern route. The match still owns its own crossing arms. A source-free lighting task stays unassessed. Tower alignment, glare, exposure targets and warning margins are game criteria.

**Ran.** [Check output](../results/night-checks.txt) records the commissioned model hash and the two before and after cases. Rebuild from the game folder, in this order, before bundling the page.

```sh
zsh heavy.sh zsh checks/run.sh night-site
zsh heavy.sh python3 -I checks/night_light.py
zsh heavy.sh python3 -I checks/night_noise.py
```
