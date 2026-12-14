"""Single-slot conversion service. The container never receives the API token."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import quote, urlsplit
import uuid

SITE = urlsplit(os.environ["EMFONT_URL"])
TOKEN = os.environ["RUNNER_TOKEN"]
if SITE.scheme != "https" and not (SITE.scheme == "http" and SITE.hostname in ("localhost", "127.0.0.1")):
    raise ValueError("EMFONT_URL requires HTTPS")


def request(path, body=None, lease=None, mime="application/octet-stream"):
    client = http.client.HTTPSConnection if SITE.scheme == "https" else http.client.HTTPConnection
    connection = client(SITE.hostname, SITE.port, timeout=90)
    headers = {"Authorization": "Bearer " + TOKEN, "Content-Type": mime}
    if lease:
        headers["X-Job-Lease"] = lease
    try:
        connection.request("GET" if body is None else "POST", "/api/runner/" + path, body, headers)
        response = connection.getresponse()
        data = response.read()
        if not 200 <= response.status < 300:
            # Never log arbitrary response content or send it to another service.
            raise RuntimeError(f"{path}: HTTP {response.status}")
        return data
    finally:
        connection.close()


def multipart(files):
    boundary = uuid.uuid4().hex
    body = bytearray()
    for key, path in files:
        if path.is_symlink() or not path.is_file() or len(body) + path.stat().st_size > 16 * 1024 * 1024:
            raise ValueError("Invalid converter output")
        body.extend((f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"; '
                     f'filename="{path.name}"\r\nContent-Type: application/octet-stream\r\n\r\n').encode())
        body.extend(path.read_bytes())
        body.extend(b"\r\n")
    body.extend(f"--{boundary}--\r\n".encode())
    return body, "multipart/form-data; boundary=" + boundary


def convert(work, job):
    name = "emfont-" + uuid.uuid4().hex
    env = {"PATH": os.environ["PATH"]}
    args = [
        "docker", "run", "--rm", "--name", name, "--pull=never", "--network=none",
        "--read-only", "--cap-drop=ALL", "--security-opt=no-new-privileges",
        "--pids-limit=64", "--memory=1g", "--cpus=2", "--ulimit", "fsize=33554432:33554432",
        "--user", f"{os.getuid()}:{os.getgid()}",
        "-v", f"{work}/input:/input:ro", "-v", f"{work}/output:/output:rw",
        "emfont-runner:local", "/input/source", "/input/plan.bin", job["family"],
        str(job["weight"]), "/output",
    ]
    try:
        subprocess.run(args, check=True, timeout=1800, env=env, stderr=subprocess.PIPE)
    except subprocess.CalledProcessError as error:
        print(error.stderr[-1000:].decode("utf-8", "replace"), file=sys.stderr)
        raise
    except subprocess.TimeoutExpired:
        subprocess.run(["docker", "rm", "-f", name], timeout=30, env=env, check=False)
        raise


def heartbeat(base, lease, stop):
    while not stop.wait(30):
        try:
            request(base + "heartbeat", b"", lease)
        except Exception as error:
            print("Heartbeat failed:", error, file=sys.stderr)


def process(job, work):
    base = "jobs/" + quote(job["id"], safe="") + "/"
    lease = job["leaseToken"]
    source = work / "input"
    output = work / "output"
    source.mkdir()
    output.mkdir()
    for endpoint, filename, digest in [
        ("source", "source", job["sourceKey"][8:-4]), ("plan", "plan.bin", job["planHash"])
    ]:
        data = request(base + endpoint, lease=lease)
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(endpoint + " digest mismatch")
        (source / filename).write_bytes(data)
    convert(work, job)
    files = sorted(output.glob("*.woff2"))
    if not files or any(not re.fullmatch(r"[0-9a-f]{64}\.woff2", f.name) for f in files):
        raise ValueError("Unexpected converter output")
    for start in range(0, len(files), 16):
        data, mime = multipart(("pack", f) for f in files[start:start + 16])
        request(base + "packs", data, lease, mime)
    data, mime = multipart((key, output / key) for key in ("manifest.json", "font.css", "index.bin"))
    result = request(base + "publish", data, lease, mime)
    print("Published", job["id"], json.loads(result))


def run_once():
    claim = request("claim", b"")
    if not claim:
        return False
    job = json.loads(claim)
    base = "jobs/" + quote(job["id"], safe="") + "/"
    lease = job["leaseToken"]
    print("Claimed", job["id"], job["family"])
    stop = threading.Event()
    threading.Thread(target=heartbeat, args=(base, lease, stop), daemon=True).start()
    try:
        with tempfile.TemporaryDirectory(dir=os.environ.get("STATE_DIRECTORY")) as directory:
            process(job, Path(directory))
    except Exception as error:
        message = "Conversion failed" if isinstance(error, subprocess.SubprocessError) else str(error)
        request(base + "fail", message.encode()[:500], lease)
        raise
    finally:
        stop.set()
    return True


if __name__ == "__main__":
    if "--once" in sys.argv:
        run_once()
    else:
        while True:
            try:
                if run_once():
                    continue
            except Exception as error:
                print("Runner error:", error, file=sys.stderr)
            time.sleep(20)
