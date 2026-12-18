#!/bin/zsh
# Acquire one shared slot outside this script.
set -euo pipefail
cd "${0:A:h}/.."
mkdir -p checks/out results
{
 zsh build.sh
 shasum -a 256 Right-of-Way.html
 cp Right-of-Way.html checks/out/first-build.html
 zsh build.sh
 shasum -a 256 Right-of-Way.html
 cmp Right-of-Way.html checks/out/first-build.html
 python3 -I - <<'PY'
from pathlib import Path
p=Path("Right-of-Way.html")
size=p.stat().st_size
assert size<30_000_000 and size>1_000_000
doc=p.read_text()
assert all(k in doc for k in ["THE WORKS","CROSSDOCK 8","The Pour","Certified Time Trial","row-boot-worker","row-earth-worker","right-of-way/4"])
assert "__TRAP_BUNDLE__" not in doc and "/*APP*/" not in doc
from html.parser import HTMLParser
class Shell(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.options = []
        self.movement = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            assert a["id"] not in self.ids, a["id"]
            self.ids.add(a["id"])
        if tag == "select": self.movement = a.get("id") == "movement"
        if self.movement and tag == "option": self.options.append(a.get("value"))
        if tag in ("script", "img", "audio", "source", "video", "iframe", "link"):
            for attr in ("src", "href"):
                assert attr not in a or a[attr].startswith(("data:", "#")), (tag,attr)
    def handle_endtag(self, tag):
        if tag == "select": self.movement = False
shell = Shell()
shell.feed(doc)
assert shell.options == ["classic","surface"], shell.options
expected={"openAccess","pauseAccess","accessPanel","bindingHint","bindings","caption","captionLive","liveVerdict","toolVerdict","loadReplay","take","save"}
assert expected <= shell.ids, expected-shell.ids
assert all(label in doc for label in ["bots/2","trap-recheck/1","right-of-way/4-surface-1","origin not authenticated"])
assert "qa-rt1b-wall-" not in doc
print("Two identical offline builds. Delta from 16,784,402-byte v0.3",size-16_784_402,"bytes.")
PY
} | tee results/build.txt
