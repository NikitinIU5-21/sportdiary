import json
from pathlib import Path
import sys
import reg_remote as r

contract=json.loads(Path("scripts/schema-contract.json").read_text())
fixture=json.loads(Path(sys.argv[1]).read_text())
r.compare_metadata(fixture,fixture,contract)
