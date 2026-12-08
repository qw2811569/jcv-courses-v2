"""P4 research transport: the shared P3 CLI owns every FinMind HTTP send."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import urllib.error
import urllib.request
import urllib.response
import uuid

GATE_CLI = "/home/chenkuichen/app/jcv-podcast/podcast/tools/finmind-research-gate.mjs"
REPO_ROOT = Path(__file__).resolve().parents[4]
RUN_ID = str(uuid.uuid4())


class ResearchGateStopped(RuntimeError):
    no_retry = True

    def __init__(self, exit_code=43):
        self.exit_code = exit_code
        super().__init__(f"RESEARCH_FINMIND_STOPPED (gate exit {exit_code})；研究停止，不重試；請查共用 gate status。")


def research_urlopen(url, *, source, timeout=35, retry=0):
    """One call is one attempt; there is no direct HTTP fallback or retry."""
    try:
        source = Path(source).resolve()
        payload = {
            "entry": "P4:" + source.relative_to(REPO_ROOT).as_posix(),
            "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
            "runId": RUN_ID, "attemptId": str(uuid.uuid4()), "retry": retry,
            "url": url, "method": "GET", "headers": {}, "bodyBase64": None,
            "timeoutMs": max(50, min(45000, int(timeout * 1000))),
        }
        result = subprocess.run(
            [os.environ.get("JCV_FINMIND_GATE_NODE", "node"),
             os.environ.get("JCV_FINMIND_GATE_CLI", GATE_CLI), "send"],
            input=json.dumps(payload), text=True, capture_output=True,
            timeout=95, check=False,
        )
        if result.returncode:
            raise ResearchGateStopped(result.returncode if result.returncode in (42, 43) else 43)
        output = json.loads(result.stdout)
        if (not isinstance(output, dict) or output.get("version") != 1
                or output.get("ok") is not True or type(output.get("status")) is not int
                or not 100 <= output["status"] <= 599 or not isinstance(output.get("headers"), dict)):
            raise ResearchGateStopped()
        body = base64.b64decode(output["bodyBase64"], validate=True)
        response = urllib.response.addinfourl(io.BytesIO(body), output["headers"], url, output["status"])
        if not 200 <= output["status"] < 300:
            raise urllib.error.HTTPError(url, output["status"], "FinMind HTTP error", output["headers"], response)
        return response
    except urllib.error.HTTPError:
        raise
    except (OSError, ValueError, TypeError, KeyError, subprocess.TimeoutExpired) as error:
        raise ResearchGateStopped() from error
