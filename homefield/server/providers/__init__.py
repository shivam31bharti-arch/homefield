"""Backends that turn a job into output files.

Each provider exposes `run(job, files, job_dir, report) -> list[Path]` where `report(progress, message)`
updates the dashboard. Providers run in worker threads.
"""
