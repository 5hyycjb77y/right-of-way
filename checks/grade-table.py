"""Render each reported Neon beat directly from the recorded referee run."""
import json
import re
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
reports = json.loads((root/'results/script-grade.json').read_text())
assert len(reports) == 7 and reports[0]['status'] == 'passed'
print('# Neon match grades\n')
print('Each row comes from the enclosed script-grade.json. The stated basis belongs to the requested beat. A pending outcome gives no credit for a pass.\n')
labels = ('passed', 'failed', 'pending')
expected_blocked_spawns = {
    'match1.json': ('amber-3',),
    'match2.json': ('teal-1',),
    'match3.json': ('amber-3',),
    'scripts/match1-row-fallback.json': ('amber-2', 'teal-1', 'teal-3'),
    'scripts/match2-works-adaptation.json': ('amber-2', 'teal-1', 'teal-3'),
    'scripts/match3-blackout-adaptation.json': ('amber-2', 'teal-1', 'teal-3'),
}

def geometry_only_rejection(report):
    errors = report.get('errors', [])
    geometry_errors = report.get('geometryErrors', [])
    return (
        report.get('schemaValid') is True
        and report.get('geometryValid') is False
        and report.get('expectedGeometryRejection') is True
        and bool(geometry_errors)
        and errors == geometry_errors
    )

def rejected_start_is_no_credit(report):
    simulation = report.get('simulation', {})
    adjusted = report.get('adjustedRun') or {}
    beats = report.get('beats', [])
    diagnostic_beats = adjusted.get('beats', [])
    expected = tuple(sorted(expected_blocked_spawns.get(report.get('label'), ())))
    observed = tuple(sorted(report.get('blockedSpawnIds', ())))
    rejected_crew = re.match(r'^Spawn obstructed · ([^\s@]+) @ ', simulation.get('warmupError', ''))
    return (
        simulation.get('started') is False
        and bool(simulation.get('warmupError'))
        and report.get('expectedWarmupRejection') is True
        and bool(expected)
        and observed == expected
        and tuple(sorted(report.get('expectedBlockedSpawnIds', ()))) == expected
        and rejected_crew is not None
        and rejected_crew.group(1) == expected[0]
        and adjusted.get('attempted') is True
        and adjusted.get('status') != 'error'
        and bool(beats)
        and all(beat.get('status') == 'pending' for beat in beats)
        and len(diagnostic_beats) == len(beats)
        and all(beat.get('status') == 'pending' for beat in diagnostic_beats)
    )

for n in (1, 2, 3):
    label = f'match{n}.json'
    (report,) = (row for row in reports if row.get('label') == label)
    script = json.loads((root/label).read_text())
    beats = report['beats']
    assert report.get('schemaValid') is True, f"Match {n} failed schema validation"
    assert (report['valid'] and not report['errors']) or geometry_only_rejection(report), \
        f"Match {n} has an unexpected validation failure: {report.get('errors')}"
    assert [beat['id'] for beat in beats] == [beat['id'] for beat in script['beats']]
    assert all(b['status'] in labels for b in beats)
    if not report['simulation']['started']:
        adjusted = report.get('adjustedRun')
        assert rejected_start_is_no_credit(report), f"Match {n} did not preserve a rejected start as pending/no credit"
    if geometry_only_rejection(report):
        assert report.get('geometryErrors') == report['errors'], f"Match {n} geometry errors were not preserved exactly"
        print('Expected geometry rejection · no credit:')
        for error in report['geometryErrors']:
            print(f"- {error}")
        print()
    if n == 3:
        assert all(beat['basis'] != 'certified' for beat in beats)
    totals = Counter(b['status'] for b in beats)
    print(f"## Match {n} · {script['map']}\n")
    print(' · '.join(f'{totals[label]} {label}' for label in labels)+'\n')
    if report['simulation']['started']:
        print(f"Original script simulation: started · {report['simulation']['ticks']} ticks.\n")
    else:
        print(f"Original script simulation: rejected before tick 0 · {report['simulation']['warmupError']}\n")
    print('| Beat | Basis | Outcome | Observation |')
    print('| --- | --- | --- | --- |')
    for beat in beats:
        notes = beat.get('reason') or ', '.join(
            str(k)+' '+str(v) for k,v in beat.items() if k not in ('id','basis','status')
        )
        notes = str(notes).replace('|','/').replace('\n',' ')
        print(f"| {beat['id']} | {beat['basis']} | {beat['status']} | {notes} |")
    print()
    adjusted = report.get('adjustedRun')
    if adjusted:
        print(f"### Alternate placement diagnostic · {adjusted['status']} · no credit\n")
        print(adjusted.get('label', 'alternate placement diagnostic'))
        print(f"Simulation: {'started' if adjusted['simulation']['started'] else 'not started'} · {adjusted['simulation']['ticks']} ticks.")
        if adjusted['simulation'].get('warmupError'):
            print(f"Warmup: {adjusted['simulation']['warmupError']}")
        print()
        if adjusted.get('placements'):
            print('| Crew | District | Lane | Original (mm) | Alternate (mm) | Offset | Clearance |')
            print('| --- | --- | --- | --- | --- | ---: | ---: |')
            for placement in adjusted['placements']:
                source, alternate = placement['source'], placement['alternate']
                print(f"| {placement['crew']} | {placement.get('district', '—')} | {placement.get('lane', '—')} | "
                      f"{source['x']}, {source['y']} | {alternate['x']}, {alternate['y']} | "
                      f"{placement['offsetMm']} mm | {placement['clearanceMm']} mm |")
            print()
        for unplaced in adjusted.get('unplaced', []):
            print(f"Unplaced {unplaced.get('crew', '<unknown>')}: {unplaced['reason']}")
        if adjusted.get('routes'):
            reachable = sum(route.get('reachable') is True for route in adjusted['routes'])
            print(f"Alternate route observations: {reachable}/{len(adjusted['routes'])} reachable; these do not change beat outcomes.\n")
        print('All alternate-run beat outcomes remain pending and receive no credit.\n')

adaptations = [row for row in reports if str(row.get('label', '')).startswith('scripts/')]
assert len(adaptations) == 3, 'Expected three Astra adaptation reports'
print('## Astra adaptation diagnostics · no credit\n')
for report in adaptations:
    assert report.get('schemaValid') is True, f"{report.get('label')} failed schema validation"
    if report.get('errors'):
        assert geometry_only_rejection(report), f"{report.get('label')} has an unexpected validation failure: {report['errors']}"
    if not report.get('simulation', {}).get('started'):
        assert rejected_start_is_no_credit(report), f"{report.get('label')} rejected start is not pending/no credit"
    print(f"### {report['label']}\n")
    if geometry_only_rejection(report):
        print('Expected geometry rejection · no credit:')
        for error in report['geometryErrors']:
            print(f"- {error}")
        print()
    simulation = report.get('simulation', {})
    if simulation.get('started'):
        print(f"Simulation: started · {simulation.get('ticks', 0)} ticks.\n")
    else:
        print(f"Simulation: rejected before tick 0 · {simulation.get('warmupError', '<missing reason>')}\n")
    adjusted = report.get('adjustedRun')
    if adjusted:
        print(f"Nearest-lane diagnostic: {adjusted.get('status', '<missing status>')} · no credit.")
        if adjusted.get('originalSpawnRejection'):
            print(f"Original spawn rejection: {adjusted['originalSpawnRejection']}")
        for placement in adjusted.get('placements', []):
            print(f"- {placement['crew']}: {placement.get('lane', placement.get('district', '<lane>'))}; "
                  f"offset {placement.get('offsetMm', '<n/a>')} mm; clearance {placement.get('clearanceMm', '<n/a>')} mm")
        for unplaced in adjusted.get('unplaced', []):
            print(f"- Unplaced {unplaced.get('crew', '<unknown>')}: {unplaced['reason']}")
        print('All adaptation beat outcomes remain pending and receive no credit.\n')
    else:
        print('No alternate placement was attempted.\n')
