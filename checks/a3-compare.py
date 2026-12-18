"""Cross-check the route table and the separately labelled wall diagnostic."""
import json,sys
from pathlib import Path
here=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]) if len(sys.argv)>1 else Path("avatar/checks/a3-routes.json")
ref=json.loads(source.read_bytes())
actual=json.loads((here/"avatar/checks/a3-routes.json").read_bytes())
assert len(ref["routes"])==26 and actual["routes"]==ref["routes"]
assert actual["worldTsComparison"]["state"]=="clear"
print("All 26 A3 route records match the supplied route table.")
for label,row in [("Source",ref),("v4",actual)]:
 print(label,row["generated"],row["checks"],"calls in",round(row["ms"]/1000,1),"s")
 print("Separate D1 diagnostic",row["worldTsComparison"]["state"],str(row["worldTsComparison"]["firstTouch"])[:260])
print(actual["worldTsComparison"]["finding"])
