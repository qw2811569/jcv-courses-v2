from pathlib import Path
import hashlib
import json

R = Path(__file__).resolve().parent
C = R.parent.parent
REL = R.relative_to(C).as_posix()
BASELINE = "1e4b29fefc7577575b47355fd466d55d1e16dfa8df4e5059dff6c3719734a4c2"


def read(path: Path):
    return json.loads(path.read_text())


m = read(C / "current-materials-manifest.json")
vm = read(R / "remote-publish.json")
http = read(R / "live-http-r81-reread.json")
services = read(R / "service-http-r81-reread.json")

assert vm["baseline_release"] == BASELINE
assert http["release"] == "R81" and services["release"] == "R81"
assert http["release_id"] == vm["release_id"] == services["release_id"]
assert len(http["routes"]) == 7 and len(services["routes"]) == 5
assert http["all_body_equal_local"] and services["all_body_equal_local"]
for route in http["routes"] + services["routes"]:
    local_sha = hashlib.sha256((C / route["local_path"]).read_bytes()).hexdigest()
    assert local_sha == route["sha256"]

# R81 has no new native Artifact receipt. Preserve the prior private_artifact
# object and require its existing status to remain explicit about viewer proof.
artifact = m["private_artifact"]
assert "viewer unverified" in artifact.get("current_source_status", "")

m.update(
    version="R81",
    local_content_release="R81",
    public_release="R81",
    vm_release="R81",
    public_release_id=vm["release_id"],
    vm_release_id=vm["release_id"],
    public_rollback_id=vm["baseline_release"],
    vm_routes_verified_at=http["verified_at"],
    vm_verified_content_release="R81",
    published_content_release="R81",
    release_note="R81 修正模型覆蓋宣稱、排名標題與評分白話說明；事件K線納入40分鐘上半場，總計95分鐘；HTTP原文已回讀。",
)
for key in [
    "public_release_receipt",
    "vm_routes_latest_reread_receipt",
    "vm_latest_receipt",
    "public_release_receipt_archive",
]:
    m[key] = REL + "/live-http-r81-reread.json"
m["public_release_receipt_tmp"] = None
for key in ["public_release_receipt_round", "vm_routes_latest_reread_receipt_round"]:
    m[key] = "R81"
m["vm_routes_latest_reread_receipt_archive"] = REL + "/"
m["vm_route_sha256"] = {route["key"]: route["sha256"] for route in http["routes"]}
classroom = next(route for route in http["routes"] if route["key"] == "classroom")
m["public_classroom_sha256"] = classroom["sha256"]
m["public_classroom_bytes"] = classroom["bytes"]
for key in ["service_routes_latest_receipt", "service_routes_latest_reread_receipt"]:
    m[key] = REL + "/service-http-r81-reread.json"
m["service_routes_latest_reread_at"] = services["verified_at"]
m["service_routes_sha256"] = {
    route["key"]: route["sha256"] for route in services["routes"]
}

m["private_artifact"]["vm_status"] = vm

(C / "current-materials-manifest.json").write_text(
    json.dumps(m, ensure_ascii=False, indent=2) + "\n"
)
print(vm["release_id"])
