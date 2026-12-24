"""Prepares copies of two Windows App SDK 2.7.2 DLLs so they load under Wine.

dlls.py <FrameworkUdk.dll> <shim dir> <work dir>
"""
import re, sys, pathlib
import pefile

udk, shim, work = map(pathlib.Path, sys.argv[1:])

# FrameworkUdk: ours answers the exports the shim implements and forwards the rest to udkreal.dll.
pe = pefile.PE(str(udk))
data = bytearray(udk.read_bytes())
for e in pe.DIRECTORY_ENTRY_EXPORT.symbols:  # nothing to register with: return S_OK
    if e.name in (b"VisualDiagnosticsPort_Register", b"VisualDiagnosticsPort_Unregister"):
        o = pe.get_offset_from_rva(e.address)
        data[o:o + 3] = b"\x31\xc0\xc3"
(work / "app/udkreal.dll").write_bytes(data)
source = "".join((shim / f).read_text() for f in ("comp.cpp", "fake.cpp"))
ours = set(re.findall(r"^EX (\w+)\(", source, re.M))
lines = ["LIBRARY Microsoft.Internal.FrameworkUdk.dll", "EXPORTS"]
for e in pe.DIRECTORY_ENTRY_EXPORT.symbols:
    n = e.name.decode()
    lines.append(f"{n}={'wuicomp' if n in ours else 'udkreal'}.{n} @{e.ordinal}")
(work / "shim/udk.def").write_text("\n".join(lines) + "\n")

# Microsoft.UI.Input: skip two start-up checks that only pass on real Windows.
path = work / "app/Microsoft.UI.Input.dll"
pe = pefile.PE(str(path), fast_load=True)
data = bytearray(path.read_bytes())
for rva, old, new in ((0x2B049, "7519", "9090"), (0x2B09B, "0f855b010000", "90" * 6)):
    o, old, new = pe.get_offset_from_rva(rva), bytes.fromhex(old), bytes.fromhex(new)
    if data[o:o + len(new)] == new:
        continue
    if data[o:o + len(old)] != old:
        sys.exit(f"{path.name} isn't the 2.7.2 build this was made for")
    data[o:o + len(new)] = new
path.write_bytes(data)
