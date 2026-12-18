#!/bin/zsh
# heavy.sh <command...>: run a heavy job (node, esbuild, tsc, bundles) only when one of TWO
# Mac-wide slots is free. The fanless 16 GB Air hangs under three or more heavy jobs.
# Every swarm agent wraps every node, esbuild, tsc or build command in this.
L=${TMPDIR:-/tmp}/row-heavy-locks
mkdir -p $L
while true; do
  for s in 1 2; do
    if mkdir $L/slot$s 2>/dev/null; then
      print $$ > $L/slot$s/pid
      TRAPEXIT() { rm -f $L/slot$s/pid; rmdir $L/slot$s 2>/dev/null }
      perl -e 'alarm 600; exec @ARGV' -- "$@"
      exit $?
    fi
  done
  for s in 1 2; do
    p=$(cat $L/slot$s/pid 2>/dev/null)
    if [[ -n $p ]] && ! kill -0 $p 2>/dev/null; then rm -f $L/slot$s/pid; rmdir $L/slot$s 2>/dev/null; fi
  done
  sleep 3
done
