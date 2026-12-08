from pathlib import Path
import hashlib
import json

R = Path(__file__).resolve().parent
C = R.parent.parent
REL = R.relative_to(C).as_posix()
BASELINE = "a92284ec6a4751174986ac65a0033988a05856b3adbe891739d6e6c1abd505dc"


def read(path: Path):
    return json.loads(path.read_text())


m = read(C / "current-materials-manifest.json")
vm = read(R / "remote-publish.json")
http = read(R / "live-http-r78-reread.json")
services = read(R / "service-http-r78-reread.json")

assert vm["baseline_release"] == BASELINE
assert http["release"] == "R78" and services["release"] == "R78"
assert http["release_id"] == vm["release_id"] == services["release_id"]
assert len(http["routes"]) == 7 and len(services["routes"]) == 5
assert http["all_body_equal_local"] and services["all_body_equal_local"]
for route in http["routes"] + services["routes"]:
    local_sha = hashlib.sha256((C / route["local_path"]).read_bytes()).hexdigest()
    assert local_sha == route["sha256"]

# R78 has no new native Artifact receipt. Preserve the prior private_artifact
# object and require its existing status to remain explicit about viewer proof.
artifact = m["private_artifact"]
assert "viewer unverified" in artifact.get("current_source_status", "")

m.update(
    public_release="R78",
    vm_release="R78",
    public_release_id=vm["release_id"],
    vm_release_id=vm["release_id"],
    public_rollback_id=vm["baseline_release"],
    vm_routes_verified_at=http["verified_at"],
    vm_verified_content_release="R78",
    published_content_release=m["local_content_release"],
    release_note="R78 講稿與課後摘要的產業順位、評分狀態及價格日已同步；HTTP原文回讀相符，Artifact viewer仍未驗證。",
)
for key in [
    "public_release_receipt",
    "vm_routes_latest_reread_receipt",
    "vm_latest_receipt",
    "public_release_receipt_archive",
]:
    m[key] = REL + "/live-http-r78-reread.json"
m["public_release_receipt_tmp"] = None
for key in ["public_release_receipt_round", "vm_routes_latest_reread_receipt_round"]:
    m[key] = "R78"
m["vm_routes_latest_reread_receipt_archive"] = REL + "/"
m["vm_route_sha256"] = {route["key"]: route["sha256"] for route in http["routes"]}
classroom = next(route for route in http["routes"] if route["key"] == "classroom")
m["public_classroom_sha256"] = classroom["sha256"]
m["public_classroom_bytes"] = classroom["bytes"]
for key in ["service_routes_latest_receipt", "service_routes_latest_reread_receipt"]:
    m[key] = REL + "/service-http-r78-reread.json"
m["service_routes_latest_reread_at"] = services["verified_at"]
m["service_routes_sha256"] = {
    route["key"]: route["sha256"] for route in services["routes"]
}

(C / "current-materials-manifest.json").write_text(
    json.dumps(m, ensure_ascii=False, indent=2) + "\n"
)
print(vm["release_id"])
