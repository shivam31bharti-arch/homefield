"""Keep the computer awake while Homefield works: a long video or a big download must not die because the PC went to sleep.

No system setting is changed. The request ends with the job, the screen may still turn off, and closing a laptop's lid
still puts it to sleep.
"""
from __future__ import annotations

import contextlib
import os
import shutil
import subprocess
import sys
from collections.abc import Iterator


@contextlib.contextmanager
def awake() -> Iterator[None]:
    if sys.platform == "win32":
        import ctypes
        kernel = ctypes.windll.kernel32
        kernel.SetThreadExecutionState(0x80000000 | 0x00000001)      # ES_CONTINUOUS | ES_SYSTEM_REQUIRED, for this thread
        try:
            yield
        finally:
            kernel.SetThreadExecutionState(0x80000000)
        return
    me = str(os.getpid())          # both helpers stop by themselves when Homefield is gone
    cmd = (["caffeinate", "-i", "-w", me] if sys.platform == "darwin" else
           ["systemd-inhibit", "--what=idle", "--who=Homefield", "--why=Making something", "tail", f"--pid={me}", "-f", "/dev/null"])
    helper = None
    if shutil.which(cmd[0]):
        with contextlib.suppress(OSError):
            helper = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        yield
    finally:
        if helper:
            helper.terminate()
