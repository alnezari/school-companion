"""Run a focused UI UX Pro Max lookup outside the app and its dependency tree."""

import argparse
import base64
import hashlib
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile

PACKAGE = "ui-ux-pro-max-cli@2.15.0"
SHA512 = "D0J/C40xrzzi5si6ZLtRGbEE5v3QjL7d4wJNnasmP3yfDSrGiuqVCdwQiqCNnIkbqOuVoA/uonR2o1WKXh3urw=="

parser = argparse.ArgumentParser(description=__doc__)
topics = "ux web react nextjs style color typography icons chart product".split()
parser.add_argument("topic", choices=topics)
parser.add_argument("query")
args = parser.parse_args()
selector = "--stack" if args.topic == "nextjs" else "--domain"

with tempfile.TemporaryDirectory() as work:
    fetch = subprocess.run(
        ["npm", "pack", "--ignore-scripts", "--prefer-offline", "--fetch-retries=1", PACKAGE],
        cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
    )
    if fetch.returncode:
        sys.exit(f"Could not fetch {PACKAGE}. Check the npm cache and registry access.")
    (archive,) = Path(work).glob("*.tgz")
    if hashlib.sha512(archive.read_bytes()).digest() != base64.b64decode(SHA512):
        sys.exit("UI UX Pro Max package integrity check failed")
    with tarfile.open(archive) as package:
        assets = ("package/assets/scripts/", "package/assets/data/")
        files = (f for f in package if f.isfile() and f.name.startswith(assets))
        package.extractall(work, members=files, filter="data")
    search = [sys.executable, "-EBS", "package/assets/scripts/search.py"]
    sys.exit(subprocess.call(search + [selector, args.topic, "--", args.query], cwd=work))
