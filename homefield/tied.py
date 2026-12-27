"""Programs that must not outlive Homefield: the engine (ComfyUI) and the voice workers.

Closing the black window with X, a crash or the Task Manager all end Homefield without any clean-up, and the engine then
kept the graphics card full. Windows can end them for us: every program we start goes into one "job object", and Windows
closes everything in it the moment Homefield is gone, however that happened. The browser is never put in it.
On a Mac and on Linux the studio stops its engine itself, also when the terminal window is closed (server/app.py)."""
from __future__ import annotations

import subprocess
import sys

_job = None


def _windows_job():
    """(kernel32, handle of our job object), made once and never closed: Windows does that when Homefield ends."""
    global _job
    import ctypes
    from ctypes import wintypes as w

    if _job is None:
        class Basic(ctypes.Structure):
            _fields_ = [("PerProcessUserTimeLimit", w.LARGE_INTEGER), ("PerJobUserTimeLimit", w.LARGE_INTEGER), ("LimitFlags", w.DWORD),
                        ("MinimumWorkingSetSize", ctypes.c_size_t), ("MaximumWorkingSetSize", ctypes.c_size_t),
                        ("ActiveProcessLimit", w.DWORD), ("Affinity", ctypes.c_size_t), ("PriorityClass", w.DWORD), ("SchedulingClass", w.DWORD)]

        class Extended(ctypes.Structure):
            _fields_ = [("Basic", Basic), ("Io", ctypes.c_ulonglong * 6), ("ProcessMemoryLimit", ctypes.c_size_t),
                        ("JobMemoryLimit", ctypes.c_size_t), ("PeakProcessMemoryUsed", ctypes.c_size_t), ("PeakJobMemoryUsed", ctypes.c_size_t)]

        k = ctypes.WinDLL("kernel32", use_last_error=True)
        k.CreateJobObjectW.restype = k.OpenProcess.restype = w.HANDLE
        k.CreateJobObjectW.argtypes = [ctypes.c_void_p, w.LPCWSTR]
        k.SetInformationJobObject.argtypes = [w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD]
        k.AssignProcessToJobObject.argtypes = [w.HANDLE, w.HANDLE]
        k.OpenProcess.argtypes = [w.DWORD, w.BOOL, w.DWORD]
        k.CloseHandle.argtypes = [w.HANDLE]
        k.QueryFullProcessImageNameW.argtypes = [w.HANDLE, w.DWORD, w.LPWSTR, ctypes.POINTER(w.DWORD)]
        handle = k.CreateJobObjectW(None, None)
        limits = Extended()
        limits.Basic.LimitFlags = 0x2000                       # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if not handle or not k.SetInformationJobObject(handle, 9, ctypes.byref(limits), ctypes.sizeof(limits)):
            raise OSError(ctypes.get_last_error(), "no job object")
        _job = (k, handle)
    return _job


def tie(pid: int, program: str | None = None) -> bool:
    """End this process together with Homefield. With `program`, only when the pid really is that program: a pid that was
    written down earlier can belong to something else by now."""
    if sys.platform != "win32":
        return False
    try:
        import ctypes
        from ctypes import wintypes as w
        k, job = _windows_job()
        h = k.OpenProcess(0x0100 | 0x0001 | 0x1000, False, pid)      # set quota, terminate, read its name
        if not h:
            return False
        try:
            if program:
                name, size = ctypes.create_unicode_buffer(1024), w.DWORD(1024)
                if not k.QueryFullProcessImageNameW(h, 0, name, ctypes.byref(size)) or name.value.lower() != program.lower():
                    return False
            return bool(k.AssignProcessToJobObject(job, h))
        finally:
            k.CloseHandle(h)
    except OSError:
        return False


def popen(cmd: list[str], **kw) -> subprocess.Popen:
    """subprocess.Popen for a program that must end with Homefield."""
    proc = subprocess.Popen(cmd, **kw)
    tie(proc.pid)
    return proc
