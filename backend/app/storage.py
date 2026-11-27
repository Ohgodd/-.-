import os
import stat
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import StorageQuota

BASELINE_PROJECT_BYTES = 289_751_218
GROWTH_LIMIT_BYTES = 1_073_741_824


def get_storage_root() -> Path:
    return get_settings().storage_project_root


def project_size(root: Path) -> int:
    """Sum file lengths inside the project; never follow symlinks or junctions."""
    root = root.resolve(strict=True)
    if root == Path(root.anchor) or not root.is_dir():
        raise OSError("A project directory is required")
    total = 0
    pending = [root]
    while pending:
        with os.scandir(pending.pop()) as entries:
            for entry in entries:
                # pytest's private OS-owned cache is not application storage.
                # It was also inaccessible (and absent from the measured baseline).
                if Path(entry.path) == root / "backend" / ".pytest_cache":
                    continue
                try:
                    info = entry.stat(follow_symlinks=False)
                    if stat.S_ISLNK(info.st_mode) or getattr(
                        info, "st_file_attributes", 0
                    ) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0):
                        continue
                    if stat.S_ISDIR(info.st_mode):
                        pending.append(Path(entry.path))
                    elif stat.S_ISREG(info.st_mode):
                        total += info.st_size
                except FileNotFoundError:
                    # Logs/build artifacts may disappear while scanning.
                    continue
    return total


def read_quota(db: Session, root: Path, *, lock: bool = False) -> tuple[StorageQuota, dict]:
    query = (
        select(StorageQuota).where(StorageQuota.id == 1).execution_options(populate_existing=True)
    )
    if lock:
        query = query.with_for_update()
    quota = db.scalar(query)
    if quota is None:
        raise HTTPException(503, "Загрузка файлов недоступна: лимит хранения ещё не настроен")
    try:
        current_size = project_size(root)
    except OSError:
        raise HTTPException(
            503, "Не удалось проверить свободное место. Повторите загрузку позже"
        ) from None
    growth = max(0, current_size - quota.baseline_project_bytes) + quota.uploaded_bytes
    remaining = max(0, quota.growth_limit_bytes - growth)
    return quota, {
        "uploads_allowed": remaining > 0,
        "remaining_bytes": remaining,
        "growth_limit_bytes": quota.growth_limit_bytes,
    }


def reserve_upload(db: Session, root: Path, incoming_bytes: int) -> None:
    # The MySQL row lock serializes uploads across users and API processes.
    # Counter + attachments commit together; failures roll back the reservation.
    quota, usage = read_quota(db, root, lock=True)
    if incoming_bytes > usage["remaining_bytes"]:
        raise HTTPException(
            507, "Лимит хранения файлов исчерпан. Удалите вложения из формы или повторите позже"
        )
    quota.uploaded_bytes += incoming_bytes
