# Puts ingest/ on sys.path so tests can `import common`.
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
