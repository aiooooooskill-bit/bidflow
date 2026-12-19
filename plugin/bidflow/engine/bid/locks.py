"""在独立锁文件上协调跨进程读写，数据文件可以原子替换。"""
from contextlib import contextmanager
from pathlib import Path

import portalocker


@contextmanager
def locked(path: Path, read_only: bool):
    try:
        handle = path.open('rb' if read_only else 'ab')
    except FileNotFoundError:
        if not read_only:
            raise
        # 从未写过的目录允许直接读取，读操作不创建锁文件。
        yield
        return

    with handle:
        flags = portalocker.LockFlags.SHARED if read_only else portalocker.LockFlags.EXCLUSIVE
        portalocker.lock(handle, flags)
        try:
            yield
        finally:
            portalocker.unlock(handle)
