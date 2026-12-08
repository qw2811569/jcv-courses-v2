"""Linux test harness: deny networking syscalls, then exec the offline fixture."""
import ctypes
import errno
import os
import platform
import sys

# Explicit supported ABIs; never silently run without the negative gate.
abis = {'x86_64': (0xC000003E, [41, 42, 43, 44, 45, 49, 50, 53, 288]),
        'aarch64': (0xC00000B7, [198, 199, 200, 201, 202, 203, 206, 207, 242])}
arch, denied = abis[platform.machine()]
class Filter(ctypes.Structure):
    _fields_ = [('code', ctypes.c_ushort), ('jt', ctypes.c_ubyte), ('jf', ctypes.c_ubyte), ('k', ctypes.c_uint)]
class Program(ctypes.Structure):
    _fields_ = [('length', ctypes.c_ushort), ('filters', ctypes.POINTER(Filter))]
rows = [(0x20, 0, 0, 4), (0x15, 1, 0, arch), (0x06, 0, 0, 0x80000000), (0x20, 0, 0, 0)]
for call in denied:
    rows.extend([(0x15, 0, 1, call), (0x06, 0, 0, 0x00050000 | errno.EPERM)])
rows.append((0x06, 0, 0, 0x7fff0000))
filters = (Filter * len(rows))(*(Filter(*row) for row in rows))
program = Program(len(rows), filters)
libc = ctypes.CDLL(None, use_errno=True)
if libc.prctl(38, 1, 0, 0, 0) or libc.prctl(22, 2, ctypes.byref(program), 0, 0):
    raise OSError(ctypes.get_errno(), 'seccomp installation failed')
os.execv(sys.argv[1], sys.argv[1:])
