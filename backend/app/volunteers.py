from pathlib import Path, PurePosixPath
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import ValidationError

from app.applications import read_attachment
from app.dependencies import CurrentUser, Db
from app.routes import register_account
from app.schemas import AuthResponse, RegisterRequest
from app.storage import get_storage_root, reserve_upload

router = APIRouter(prefix="/api/v1", tags=["volunteers"])


@router.post("/auth/register-volunteer", response_model=AuthResponse, status_code=201)
def register_volunteer(
    db: Db,
    response: Response,
    storage_root: Annotated[Path, Depends(get_storage_root)],
    payload: Annotated[str, Form(max_length=30000)],
    proof: Annotated[UploadFile | None, File()] = None,
):
    return register_participant(payload, proof, "volunteer", db, response, storage_root)


def register_participant(payload, proof, role, db, response, storage_root):
    try:
        data = RegisterRequest.model_validate_json(payload)
    except ValidationError as exc:
        raise HTTPException(
            422, [{"loc": error["loc"], "msg": error["msg"]} for error in exc.errors()]
        ) from None
    if data.role != role:
        raise HTTPException(422, "Выберите соответствующий тип регистрации")
    attachment = None
    if proof:
        if PurePosixPath(proof.filename or "").suffix.lower() not in {
            ".pdf",
            ".png",
            ".jpg",
            ".jpeg",
        }:
            raise HTTPException(422, "Подтверждение обучения: PDF, JPG или PNG до 10 МБ")
        attachment = read_attachment(proof)
        reserve_upload(db, storage_root, attachment.size)
    return register_account(data, db, response, attachment)


@router.get("/volunteers/me/proof")
def download_proof(user: CurrentUser):
    profile = user.volunteer_profile
    if user.role != "volunteer" or profile is None or profile.proof_content is None:
        raise HTTPException(404, "Подтверждение обучения не найдено")
    return Response(
        profile.proof_content,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(profile.proof_filename, safe='')}",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
