from pathlib import Path
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile

from app.dependencies import CurrentUser, Db
from app.schemas import AuthResponse
from app.storage import get_storage_root
from app.volunteers import register_participant

router = APIRouter(prefix="/api/v1", tags=["mentor registration"])


@router.post("/auth/register-mentor", response_model=AuthResponse, status_code=201)
def register_mentor(
    db: Db,
    response: Response,
    storage_root: Annotated[Path, Depends(get_storage_root)],
    payload: Annotated[str, Form(max_length=80000)],
    proof: Annotated[UploadFile | None, File()] = None,
):
    return register_participant(payload, proof, "mentor", db, response, storage_root)


@router.get("/mentors/me/proof")
def download_proof(user: CurrentUser):
    profile = user.mentor_profile
    if user.role != "mentor" or profile is None or profile.proof_content is None:
        raise HTTPException(404, "Подтверждение образования не найдено")
    return Response(
        profile.proof_content,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(profile.proof_filename, safe='')}",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
