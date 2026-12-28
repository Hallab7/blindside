"""Exercise the verification APK through an Android emulator's accessibility tree."""
import json
import os
from pathlib import Path
import re
import subprocess
import time
import urllib.request
from uuid import uuid4
import xml.etree.ElementTree as ET


PACKAGE = "football.blindside.android.verification"
SERIAL = os.environ.get("BLINDSIDE_EMULATOR", "emulator-5554")
if not re.fullmatch(r"emulator-[0-9]+", SERIAL):
    raise SystemExit("Choose a test emulator.")
ROOT = Path(__file__).resolve().parents[2]
MAIL = ROOT / ".local/objects/verification/development-mail"
ADB = str(Path(os.environ["ANDROID_HOME"]) / "platform-tools" / ("adb.exe" if os.name == "nt" else "adb"))


def adb(*args):
    return subprocess.check_output([ADB, "-s", SERIAL, *args], encoding="utf-8", errors="replace").strip()


def tree():
    for _ in range(4):
        result = adb("shell", "uiautomator", "dump", "/sdcard/blindside-test-tree.xml")
        if "dumped to:" in result:
            return ET.fromstring(adb("shell", "cat", "/sdcard/blindside-test-tree.xml"))
        time.sleep(.5)
    raise AssertionError("The emulator did not produce a fresh accessibility tree")


def control(label=None, kind=None, wait=40):
    end = time.monotonic() + wait
    while time.monotonic() < end:
        nodes = list(tree().iter("node"))
        system_wait = next((node for node in nodes if node.get("resource-id") == "android:id/aerr_wait"), None)
        if system_wait is not None:
            if not any("System UI" in node.get("text", "") for node in nodes):
                raise AssertionError("An application stopped responding during the Android journey")
            tap(system_wait)
            continue
        if any(item.get("resource-id") == "android:id/mediacontroller_progress" for item in nodes):
            adb("shell", "input", "keyevent", "KEYCODE_BACK")
            continue
        for item in nodes:
            if kind and item.get("class") != kind:
                continue
            if label and label not in (item.get("text"), item.get("content-desc")):
                continue
            if item.get("enabled") == "true":
                return item
        time.sleep(.4)
    raise AssertionError("Control unavailable: " + str(label or kind))


def tap(item):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", item.get("bounds")))
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))


def fill(value):
    tap(control(kind="android.widget.EditText"))
    for attempt in range(3):
        time.sleep(.5)
        adb("shell", "input", "keycombination", "KEYCODE_CTRL_LEFT", "KEYCODE_A")
        adb("shell", "input", "keyevent", "KEYCODE_DEL")
        # Wait between key events so a busy software keyboard can reconcile each Compose update.
        for character in value:
            adb("shell", "input", "text", character)
            time.sleep(.08 * (attempt + 1))
        if control(kind="android.widget.EditText").get("text") == value:
            adb("shell", "input", "keyevent", "KEYCODE_BACK")
            return
    raise AssertionError("Android input did not reach its expected value")


def message_for(email):
    end = time.monotonic()+25
    while time.monotonic() < end:
        for path in sorted(MAIL.glob("*.json"), key=lambda p:p.stat().st_mtime, reverse=True):
            item = json.loads(path.read_text())
            if item["email"] == email:
                return item
        time.sleep(.3)
    raise AssertionError("Verification delivery missing")


def api(path, body=None, token=None, method=None):
    headers = {"Content-Type":"application/json"}
    if token:
        headers["Authorization"]="Bearer "+token
    request = urllib.request.Request("http://127.0.0.1:4311/v1/"+path,
        data=json.dumps(body).encode() if body is not None else None,headers=headers,method=method)
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def launch():
    adb("shell","am","start","-W","-n",PACKAGE+"/football.blindside.android.MainActivity")

def check_workspace_switch(team, pending):
    tap(control("Personal notebook"))
    tap(control("New team workspace"))
    fill(team)
    tap(control("Create team"))
    control("Your role: manager")
    assert not any(node.get("text") == pending for node in tree().iter("node"))
    tap(control(team))
    tap(control("Personal notebook"))
    control(pending,kind="android.widget.EditText")


def main():
    suffix = uuid4().hex[:10]
    email = "android-"+suffix+"@example.test"
    title = "Training"+suffix
    filename = "Blindside-"+suffix+".mp4"
    adb("reverse","tcp:4311","tcp:4311")
    # This package is the isolated, disposable verification flavor.
    adb("shell","pm","clear",PACKAGE)
    adb("push",str(ROOT/"clients/web/public/training-pass.mp4"),"/sdcard/Download/"+filename)
    adb("shell","am","broadcast","-a","android.intent.action.MEDIA_SCANNER_SCAN_FILE","-d","file:///sdcard/Download/"+filename)
    launch()
    fill(email)
    tap(control("Get sign-in code"))
    message = message_for(email)
    fill(message["code"])
    tap(control("Open my sessions"))
    control("Your sessions")
    print("Android account verified",flush=True)
    fill(title)
    tap(control("Create session"))
    control(title)
    print("Android session created",flush=True)
    tap(control(kind="android.widget.CheckBox"))
    tap(control("Choose a video"))
    tap(control("Show roots"))
    tap(control("Downloads"))
    tap(control("Search"))
    control(kind="android.widget.AutoCompleteTextView")
    adb("shell", "input", "text", suffix)
    adb("shell", "input", "keyevent", "KEYCODE_ENTER")
    tap(control(filename))
    control("Recording 1")
    tap(control("Mark this moment"))
    control("Review this moment · 0.0 s")
    adb("shell","am","force-stop",PACKAGE)
    launch()
    tap(control(title))
    control("Recording 1")
    control("Review this moment · 0.0 s")
    issued = api("auth/challenges",{"email":email})
    code = json.loads((MAIL / (issued["challengeId"]+".json")).read_text())["code"]
    grant = api("auth/confirm",{**issued,"code":code,"client":"native","deviceLabel":"Verification reader"})
    sessions = api("sessions",token=grant["token"])
    session = next(item for item in sessions if item["draft"]["title"] == title)
    detail = api("sessions/"+session["id"],token=grant["token"])
    assert detail["revision"] == 2 and len(detail["sources"]) == 1 and len(detail["draft"]["playbackNotes"]) == 1
    renamed = "Return"+suffix
    subprocess.check_call(["node","--env-file=.local/verification/service.env","tests/browser/android-handoff.mjs",email,session["id"],renamed],cwd=ROOT)
    tap(control("Back to sessions"))
    tap(control("Refresh library"))
    tap(control(renamed))
    control("Review this moment · 2.0 s")
    tap(control("Back to sessions"))
    pending = "Unsent"+suffix
    fill(pending)
    registrations = api("devices",token=grant["token"])
    handset = next(device for device in registrations if device["label"]=="Android")
    subprocess.check_call([
        "node", "--env-file=.local/verification/service.env", "tests/native/expire-verification-device.mjs",
        handset["id"], email,
    ], cwd=ROOT)
    tap(control("Refresh library"))
    control("Get sign-in code")
    fill(email)
    tap(control("Get sign-in code"))
    control("Sign-in code")
    fill(message_for(email)["code"])
    tap(control("Open my sessions"))
    control(pending,kind="android.widget.EditText")
    check_workspace_switch("Squad"+suffix,pending)
    print("Passed Android sign-in, picker upload, restart, web handoff, expired-session recovery and workspace switching.")


if __name__ == "__main__":
    main()
