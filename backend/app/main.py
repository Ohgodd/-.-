from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.applications import router as applications_router
from app.config import get_settings
from app.mentors import router as mentors_router
from app.routes import router
from app.volunteers import router as volunteers_router
from app.work import router as work_router

app = FastAPI(title="ИМЮ.РФ API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # FastAPI's default errors include raw input, which could contain passwords.
    errors = [
        {"loc": error["loc"], "msg": error["msg"], "type": error["type"]} for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})


app.include_router(router)
app.include_router(applications_router)
app.include_router(volunteers_router)
app.include_router(work_router)
app.include_router(mentors_router)
